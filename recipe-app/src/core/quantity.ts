import { fold } from './text.ts';

export interface Quantity {
  /** Midpoint when the recipe gives a range. */
  value: number;
  isRange: boolean;
  /** Upper end of a range, otherwise the same as value. */
  max: number;
  unit: 'g' | 'ml' | 'count';
  /** For counts: "clove", "stick", "can", "large" ... or null. */
  measure: string | null;
  /** True for weights, false for volumes and counts, which need a conversion. */
  exact: boolean;
}

const FRAC: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅕': '1/5', '⅖': '2/5', '⅙': '1/6' };
const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, half: 0.5 };
const GRAMS: [RegExp, number][] = [
  [/^(kg|kilos?|kilograms?)$/, 1000], [/^(g|gr|gms?|gram+e?s?)$/, 1], [/^mg$/, 0.001],
  [/^(lbs?|pounds?)$/, 453.592], [/^(oz|ounces?)$/, 28.3495],
];
const ML: [RegExp, number][] = [
  [/^(ml|millilit(er|re)s?)$/, 1], [/^cl$/, 10], [/^dl$/, 100], [/^(l|lt|lit(er|re)s?)$/, 1000],
  [/^(cups?|c)$/, 236.588], [/^(tbsps?|tbs|tb|tblsp|tablespoons?)$/, 14.787], [/^(tsps?|ts|teaspoons?|teapsoon)$/, 4.929],
  [/^(pints?|pt)$/, 473.176], [/^(quarts?|qts?)$/, 946.353], [/^(gallons?|gal)$/, 3785.41],
];
const MEASURES = /^(cloves?|sticks?|cans?|tins?|slices?|stalks?|ribs?|heads?|bunch(?:es)?|sprigs?|leaf|leaves|cubes?|pinch(?:es)?|dash(?:es)?|small|medium|large|big|whole|ears?|packages?|packets?|jars?|bottles?|handfuls?|pieces?|fillets?|breasts?|thighs?|strips?|drops?|knobs?)$/;

const NUM = String.raw`(?:\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+(?:[.,]\d+)?)`;

function num(s: string): number {
  const m = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(s.trim());
  if (m) return +(m[1] ?? 0) + +m[2]! / +m[3]!;
  // "1,5" is a decimal comma; "1,500" is a thousands separator.
  return parseFloat(/,\d{3}$/.test(s) ? s.replace(',', '') : s.replace(',', '.'));
}

function normalize(line: string): string {
  let s = line.replace(/[½⅓⅔¼¾⅛⅜⅝⅞⅕⅖⅙]/g, (c) => ` ${FRAC[c]} `);
  s = fold(s).replace(/[–—~]/g, '-').replace(/⁄/g, '/').replace(/(\d)\s*and\s+(\d+\s*\/)/g, '$1 $2');
  // ".25 tsp" would otherwise be read as 25.
  s = s.replace(/(^|[^\d.])\.(\d)/g, '$10.$2');
  return s.replace(/\s+/g, ' ').replace(/^\W*?(?=[a-z\d])/, '').replace(/^(about|approx\w*|around|ca\.?|circa)\s+/, '').trim();
}

/** All quantities in a line, in order. */
export function quantities(line: string): Quantity[] {
  const s = normalize(line);
  const out: Quantity[] = [];
  const re = new RegExp(String.raw`(?<![\d./,a-z])(${NUM})(?:\s*(?:-|to|or)\s*(${NUM}))?\s*-?\s*(fl(?:uid|\.)?\s*)?([a-z]+)?\.?`, 'g');
  for (const m of s.matchAll(re)) {
    const after = s.slice(m.index! + m[0].length);
    if (/^\s*%|^\s*°/.test(after)) continue;
    const a = num(m[1]!), b = m[2] ? num(m[2]) : a;
    if (!(a > 0) || !(b > 0)) continue;
    // "2 1/2" can be read as a range typo such as "3-2": take it only if it goes up.
    if (b < a) continue;
    const had = out.length;
    push(out, (a + b) / 2, a !== b, m[4] ?? '', !!m[3], after);
    if (out.length > had) out[had]!.max *= (2 * b) / (a + b);
  }
  if (!out.length) {
    const m = /^(half an?|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|half)\s+([a-z]+)/.exec(s);
    if (m) push(out, m[1]!.startsWith('half') ? 0.5 : WORDS[m[1]!]!, false, m[2]!, false, s.slice(m[0].length));
  }
  return out;
}

function push(out: Quantity[], value: number, isRange: boolean, unit: string, fluid: boolean, after: string) {
  // "2 x 400g" is two of them; "2 x 2 cm" is a size.
  if (unit === 'x' && /^\s*\d+(?:[.,]\d+)?\s*(?:g|kg|ml|oz|lbs?)\b/.test(after)) { out.push({ value, max: value, isRange, unit: 'count', measure: null, exact: false }); return; }
  if (/^(cm|mm|inch|inches|in|min|minutes?|hours?|h|hrs?|days?|people|servings?|x|%|f|degrees?)$/.test(unit)) return;
  if (fluid && /^(oz|ounces?)$/.test(unit)) { out.push({ value: value * 29.5735, max: value * 29.5735, isRange, unit: 'ml', measure: null, exact: false }); return; }
  for (const [re, k] of GRAMS) if (re.test(unit)) { out.push({ value: value * k, max: value * k, isRange, unit: 'g', measure: null, exact: true }); return; }
  for (const [re, k] of ML) if (re.test(unit)) { out.push({ value: value * k, max: value * k, isRange, unit: 'ml', measure: null, exact: false }); return; }
  let measure: string | null = null;
  if (MEASURES.test(unit)) measure = unit;
  else { const n = /^\s*([a-z]+)/.exec(after)?.[1]; if (n && MEASURES.test(n)) measure = n; }
  out.push({ value, max: value, isRange, unit: 'count', measure, exact: false });
}

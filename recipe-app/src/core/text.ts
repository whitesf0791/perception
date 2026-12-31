export interface Token { stem: string; raw: string; start: number; end: number; glued: boolean }

const IRREGULAR: Record<string, string> = { leaves: 'leaf', loaves: 'loaf', halves: 'half', calves: 'calf', knives: 'knife' };

/** Cyrillic and Greek letters that look Latin. The source data contains "\u0421rab" with a Cyrillic first letter. */
const LOOKALIKE: Record<string, string> = {
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', і: 'i', ј: 'j', к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x',
  α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u',
};

/** Lowercase and strip accents, one output character per input character, so offsets still map to the source. */
export function fold(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    const f = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    out += LOOKALIKE[f] ?? (f.length === 1 ? f : f[0] ?? ' ');
  }
  return out.replace(/[’‘`]/g, "'");
}

/** Crude plural stemmer. It only has to be consistent between lexicon and text. */
export function stem(w: string): string {
  w = w.replace(/'s$|'$|^'/g, '');
  const irregular = IRREGULAR[w];
  if (irregular) return irregular;
  if (w.length > 4 && w.endsWith('ies')) w = w.slice(0, -3) + 'y';
  else if (w.length > 4 && w.endsWith('ie')) w = w.slice(0, -2) + 'y';
  else if (w.length > 5 && w.endsWith('is')) w = w.slice(0, -1);
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  // Drop the e that plurals add ("dishe", "tomatoe"); singular "quiche" and "brioche" lose it too, so both sides agree.
  return w.length > 4 ? w.replace(/(ch|sh|ss|x|o)e$/, '$1') : w;
}

/** `glued` is true when only spaces or a hyphen separate a token from the previous one. "coconut, milk" is not glued. */
export function tokenize(s: string): Token[] {
  const f = fold(s.normalize('NFC'));
  const out: Token[] = [];
  const re = /[a-zß]+(?:'[a-z]+)*/g;
  let m: RegExpExecArray | null;
  let prevEnd = -1;
  while ((m = re.exec(f))) {
    const gap = prevEnd < 0 ? null : f.slice(prevEnd, m.index);
    out.push({
      stem: stem(m[0]), raw: m[0], start: m.index, end: m.index + m[0].length,
      glued: gap !== null && /^[ \t\u00a0]*-?[ \t\u00a0]*$/.test(gap),
    });
    prevEnd = m.index + m[0].length;
  }
  return out;
}

export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  // Optimal string alignment: a swapped pair of letters counts as one edit.
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

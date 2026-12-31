/**
 * Turns planned recipes into a shopping list. Lines for the same food are grouped, and the recipe's own wording always stays.
 * A combined amount is given only when every line states one clear quantity in the same kind of unit.
 */
import { strip, type Trigger } from './allergens.ts';
import { allowed, type Judged, type Settings } from './filter.ts';
import { phrasesIn, type Foods } from './nutrition.ts';
import { quantities } from './quantity.ts';
import { adviseSwaps } from './substitutions.ts';
import { fold, stem, tokenize } from './text.ts';
import type { PlanEntry } from './types.ts';

export interface Mark { status: Trigger['status']; text: string; swaps: string[] }
/** The id carries the wording, so a tick never moves to another ingredient when a recipe is edited. */
export interface ShoppingLine { id: string; text: string; times: number; added?: boolean; recipeId: string; recipe: string; date: string; marks: Mark[] }
export interface ShoppingItem { key: string; name: string; lines: ShoppingLine[] }
export interface ShoppingList {
  foods: ShoppingItem[];
  /** Spices, salt, vinegar and similar. */
  basics: ShoppingItem[];
  /** Foods the ingredient list leaves out. */
  directions: ShoppingItem[];
  /** Recipes that call for another recipe, whose own ingredients are not on this list. */
  links: { recipe: string; id: string; title: string }[];
  /** Remarks that a recipe keeps among its ingredients. Shown, but not something to buy. */
  notes: { recipe: string; text: string }[];
  /** Typical amounts this app gives where the recipe states none. */
  amounts: { recipe: string; text: string }[];
  hidden: number;
}

const SAME: Record<string, string> = { 'garlic clove': 'garlic', 'celery stalk': 'celery', 'celery rib': 'celery', 'celery stick': 'celery', 'rib of celery': 'celery' };
/** "I've found that pre-shredded cheese...", "If you don't have...": a whole line that talks to the reader. */
const REMARK = /^(\(optional\)\s*)?(I|I['’]ve|If you|The following|Instead of)\s/i;
const WATER = new Set(['water', 'ice', 'ice cube', 'pasta water']);
/** Counted as negligible for nutrition, but not something to look for on the spice shelf. */
const NOT_BASIC = new Set(['meat', 'green', 'bone', 'loaf', 'nori', 'seed', 'creamy', 'juice']);

export function buildList(plan: PlanEntry[], byId: Map<string, Judged>, s: Settings, foods: Foods): ShoppingList {
  const main = new Map<string, ShoppingItem>(), basics = new Map<string, ShoppingItem>(), extra = new Map<string, ShoppingItem>();
  const links: ShoppingList['links'] = [], notes: ShoppingList['notes'] = [], amounts: ShoppingList['amounts'] = [];
  let hidden = 0;
  const put = (m: Map<string, ShoppingItem>, key: string, name: string, l: ShoppingLine) => {
    const it = m.get(key);
    if (it) it.lines.push(l); else m.set(key, { key, name, lines: [l] });
  };
  for (const e of [...plan].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const j = byId.get(e.recipeId);
    if (!j) continue;
    // The allergy filter decides here too: a recipe that no longer passes adds nothing to the list.
    if (!allowed(j, s)) { hidden++; continue; }
    const r = j.recipe;
    const swaps = j.status === 'CONTAINS' ? adviseSwaps(r, j.triggers, s) : [];
    const marks = (ts: Trigger[]): Mark[] => {
      const out = new Map<string, Mark>();
      for (const t of ts) if (t.status !== 'INFO') out.set(`${t.status}|${t.text.toLowerCase()}`, { status: t.status, text: t.text, swaps: [...new Set(swaps.filter((a) => a.trigger === t).flatMap((a) => a.swaps.map((x) => x.use)))] });
      return [...out.values()];
    };
    const base = { times: e.times, recipeId: r.id, recipe: r.title, date: e.date };
    const items = r.ingredients.flatMap((g) => g.items);
    const addedItems = r.added?.ingredients ?? [];
    [...items, ...addedItems].forEach((text, n) => {
      const own = n < items.length, i = own ? n : `a${n - items.length}`;
      if (REMARK.test(text)) { if (!notes.some((n) => n.text === text && n.recipe === r.title)) notes.push({ recipe: r.title, text }); return; }
      const ps = phrasesIn(text);
      const line: ShoppingLine = { ...base, id: `${e.id}:${e.times}:${i}:${text}`, text, added: !own, marks: marks(j.triggers.filter((t) => t.field === (own ? 'ingredients' : 'added') && !t.via && (t.line === text || t.line === strip(text)))) };
      const kinds = new Map(ps.map((p) => { const k = SAME[p.key] ?? p.key; return [k, SAME[p.key] ?? p.phrase]; }));
      // In "4 cloves garlic" the clove is not the spice.
      if (kinds.has('garlic')) kinds.delete('clove');
      // An unmarked line of plain water needs no shopping.
      if (kinds.size && !line.marks.length && [...kinds.keys()].every((k) => WATER.has(k))) return;
      const target = kinds.size && [...kinds.keys()].every((k) => foods.negligible.has(k) && !NOT_BASIC.has(k)) ? basics : main;
      const [only] = kinds;
      if (kinds.size === 1) put(target, only![0], only![1], line);
      else put(target, `text:${fold(text).trim()}`, text, line);
    });

    const listed = new Set([...items, ...addedItems].flatMap((l) => tokenize(l).map((t) => t.stem)));
    const has = new Set([...items, ...addedItems].flatMap((l) => phrasesIn(l).map((p) => foods.byPhrase.get(p.key)?.fdc.d)));
    const seen = new Set<string>(['toast']);
    for (const d of r.directions) for (const p of phrasesIn(d)) {
      const food = foods.byPhrase.get(p.key);
      if (!food || seen.has(p.key) || has.has(food.fdc.d) || (p.key.includes('yolk') && listed.has('egg')) || p.key.split(' ').some((w) => listed.has(w))) continue;
      seen.add(p.key);
      put(extra, p.key, p.phrase, { ...base, id: `${e.id}:${e.times}:d:${p.key}`, text: p.phrase, marks: marks(j.triggers.filter((t) => t.field === 'directions' && !t.via && tokenize(t.text).map((x) => x.stem).join(' ') === p.key)) });
    }
    for (const text of r.added?.amounts ?? []) if (!amounts.some((n) => n.text === text && n.recipe === r.title)) amounts.push({ recipe: r.title, text });
    for (const id of r.links) if (id !== 'pasta' && id !== 'rice' && byId.has(id) && allowed(byId.get(id)!, s) && !links.some((l) => l.id === id && l.recipe === r.title)) links.push({ recipe: r.title, id, title: byId.get(id)!.recipe.title });
  }
  const sorted = (m: Map<string, ShoppingItem>) => [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  return { foods: sorted(main), basics: sorted(basics), directions: sorted(extra), links, notes, amounts, hidden };
}

const SIZE = /^(small|medium|large|big|whole)$/;
/** Words that may stand between a number and the food without changing what is being counted. */
const PLAIN_WORDS = new Set('small medium large big whole sized size fresh ripe raw yellow white red green brown firm free range boneless skinless skin on bone in peeled dried of about around extra'.split(' ').map(stem));

interface Amount { unit: string; max: number }

/** The one clear quantity in a line, or null when it is missing or open to more than one reading. */
export function amount(text: string, name: string): Amount | null {
  const line = fold(text);
  if (/\bplus\b|\+|\beach\b|\bper\b|\bapiece\b|\d\s*x\s*\d|\bextra\b|\bmore\b|\bto taste\b/.test(line)) return null;
  const qs = quantities(text);
  const q = qs[0];
  if (!q) return null;
  // "450 g (1 lb)" says the same thing twice; "2 cans (400 g)" does not.
  if (qs.length > 1 && !qs.every((x) => x.unit === q.unit && x.unit !== 'count' && Math.abs(x.max / q.max - 1) < 0.15)) return null;
  // "Two 14 oz cans": the word is a count that the digits hide.
  if (/\d/.test(line) && /\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|half|dozen)\b/.test(line)) return null;
  if (/\bor\b/.test(line.replace(/\([^)]*\)/g, ''))) return null;
  if (q.unit !== 'count') return { unit: q.unit, max: q.max };
  if (/\bdozen\b/.test(line)) return null;
  if (q.measure && !SIZE.test(q.measure)) return { unit: stem(q.measure), max: q.max };
  const food = tokenize(name).map((t) => t.stem), toks = tokenize(line).map((t) => t.stem);
  const at = toks.findIndex((_, i) => food.every((f, k) => toks[i + k] === f));
  const number = /[\d½¼¾⅓⅔⅛]|\b(an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|half)\b/.exec(line);
  if (at < 0 || !number || tokenize(line.slice(0, number.index)).length) return null;
  const between = toks.slice(0, at).filter((w) => !/^(an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|half)$/.test(w));
  return between.every((w) => PLAIN_WORDS.has(w)) ? { unit: 'each', max: q.max } : null;
}

const tidy = (n: number) => String(n >= 10 ? Math.ceil(n - 1e-6) : Math.ceil(n * 4 - 0.05) / 4).replace(/^0?\.25$|\.25$/, (m) => (m.startsWith('0') ? '¼' : '¼')).replace(/^0?\.5$|\.5$/, '½').replace(/^0?\.75$|\.75$/, '¾');

function show(a: Amount): string {
  if (a.unit === 'g') {
    const lb = a.max / 453.592;
    return `${a.max >= 1000 ? `${Math.ceil(a.max / 10) / 100} kg` : `${Math.ceil(a.max)} g`} (${lb >= 1 ? `${Math.ceil(lb * 100) / 100} lb` : `${Math.ceil(a.max / 2.83495) / 10} oz`})`;
  }
  if (a.unit === 'ml') {
    const half = (a.max / 14.787) * 2;
    if (a.max < 14 || (a.max < 59 && Math.abs(half - Math.round(half)) > 0.05)) return `${tidy(a.max / 4.929)} tsp`;
    if (a.max < 59) return `${tidy(a.max / 14.787)} tbsp`;
    return `${tidy(a.max / 236.588)} ${a.max < 240 ? 'cup' : 'cups'} (${Math.ceil(a.max)} ml)`;
  }
  const n = tidy(a.max), many = a.max > 1;
  if (a.unit === 'each') return n;
  const word = a.unit === 'bunche' || a.unit === 'bunch' ? (many ? 'bunches' : 'bunch') : a.unit === 'leaf' ? (many ? 'leaves' : 'leaf') : /(ch|sh)$/.test(a.unit) ? `${a.unit}${many ? 'es' : ''}` : `${a.unit}${many ? 's' : ''}`;
  return `${n} ${word}`;
}

/** Combined amount, rounded up, for the lines given. Null unless all of them can be added without guessing. */
export function total(item: Pick<ShoppingItem, 'name' | 'lines'>, lines = item.lines): string | null {
  let sum = null as Amount | null;
  for (const l of lines) {
    const a = amount(l.text, item.name);
    if (!a || (sum && sum.unit !== a.unit)) return null;
    sum = { unit: a.unit, max: (sum?.max ?? 0) + a.max * l.times };
  }
  return sum && show(sum);
}

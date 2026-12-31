/** Turns the hand-written food table into USDA-backed data for src/core/nutrition.ts. */
import fs from 'node:fs';
import path from 'node:path';
import type { Food, FoodsJson } from '../src/core/nutrition.ts';
import { stem, tokenize } from '../src/core/text.ts';
import { CACHE } from './sources.ts';
import { BEANS, COOKED, FOOD_TABLE, NEGLIGIBLE } from './foods.ts';
import type { FdcFood } from './slim-fdc.ts';

const key = (p: string) => tokenize(p).map((t) => t.stem).join(' ');

function density(f: FdcFood): number | null {
  // Prefer the plain measure; "cup, whipped" or "cup, mashed" would mislead, so shorter labels win.
  const ps = [...f.portions].sort((a, b) => a[1].length - b[1].length);
  for (const [re, ml] of [[/^cup\b/i, 236.588], [/^(tbsp|tablespoon)\b/i, 14.787], [/^(tsp|teaspoon)\b/i, 4.929], [/^fl oz\b/i, 29.574]] as const)
    for (const [amount, label, grams] of ps) if (re.test(label) && amount > 0) return grams / amount / ml;
  return null;
}

export function loadFoods(): FoodsJson {
  const all: FdcFood[] = JSON.parse(fs.readFileSync(path.join(CACHE, 'fdc-slim.json'), 'utf8'));
  const byDesc = new Map<string, FdcFood>();
  const plain = (d: string) => d.replace(/ \(Includes foods for USDA's Food Distribution Program\)/, '');
  for (const f of all) if (!byDesc.has(plain(f.d))) byDesc.set(plain(f.d), f);
  const missing: string[] = [];
  const mk = (phrase: string, desc: string, spec = ''): Food => {
    const assumed = desc.startsWith('~');
    const d = plain(desc.replace(/^~/, ''));
    const fdc = byDesc.get(d);
    if (!fdc) { missing.push(d); return null as never; }
    const each: Record<string, number> = {};
    if (/fiber=0/.test(spec)) fdc.fiber ??= 0;
    for (const [, k, v] of spec.matchAll(/([a-z]+)=([\d.]+)/g)) each[k === 'cup' ? k : stem(k!)] = +v!;
    const lite = { id: fdc.id, d: fdc.d, kcal: fdc.kcal, carbs: fdc.carbs, fiber: fdc.fiber, protein: fdc.protein };
    return { phrase, fdc: lite, assumed, gPerMl: each.cup ? each.cup / 236.588 : density(fdc), each };
  };
  const byPhrase = new Map<string, Food>();
  for (const line of FOOD_TABLE.trim().split('\n')) {
    const [phrases, desc, spec] = line.split('|').map((s) => s.trim());
    for (const p of phrases!.split(';').map((s) => s.trim())) {
      const f = mk(p, desc!, spec);
      const c = COOKED[desc!];
      if (c && f) f.cooked = mk(p, c);
      byPhrase.set(key(p), f);
    }
  }
  for (const [p, b] of Object.entries(BEANS)) {
    const dry = mk(p, b.dry), cooked = mk(p, b.cooked);
    byPhrase.set(key(p), { ...dry, bean: { dry, cooked } });
  }
  if (missing.length) throw new Error(`USDA descriptions not found:\n${[...new Set(missing)].map((m) => `${m}\n   try: ${all.filter((f) => f.d.toLowerCase().startsWith(m.toLowerCase().split(/[ ,]/)[0]!) && m.toLowerCase().split(/[ ,]+/).slice(1, 3).every((w) => f.d.toLowerCase().includes(w))).slice(0, 6).map((f) => f.d).join(' ## ')}`).join('\n')}`);
  return { foods: [...byPhrase], negligible: NEGLIGIBLE.split(';').map((s) => key(s)) };
}

/** Every USDA food a person might pick by hand, as compact rows: [id, name, kcal, carbs, fiber, protein]. */
export function pickerFoods(): [number, string, number, number, number | null, number][] {
  const all: FdcFood[] = JSON.parse(fs.readFileSync(path.join(CACHE, 'fdc-slim.json'), 'utf8'));
  const skip = /^(Babyfood|Infant formula|Fast foods|School Lunch|McDONALD|BURGER KING|WENDY|PIZZA HUT|KFC|SUBWAY|TACO BELL|DOMINO|Restaurant|APPLEBEE|DENNY|CRACKER BARREL|OLIVE GARDEN|T\.G\.I|ON THE BORDER|CARRABBA|LITTLE CAESARS|PAPA JOHN|POPEYES|CHICK-FIL-A|DIGIORNO)/i;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return all.filter((f) => !skip.test(f.d)).map((f) => [f.id, f.d.replace(/ \(Includes foods for USDA's Food Distribution Program\)/, ''), Math.round(f.kcal), r1(f.carbs), f.fiber === null ? null : r1(f.fiber), r1(f.protein)]);
}

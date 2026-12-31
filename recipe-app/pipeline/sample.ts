/** Prints a seeded random sample of recipes with the scanner's verdicts, for manual review. Usage: tsx pipeline/sample.ts [count] [seed] */
import fs from 'node:fs';
import path from 'node:path';
import { ALLERGENS, scanWithLinks } from '../src/core/allergens.ts';
import type { Recipe } from '../src/core/types.ts';
import { ROOT } from './sources.ts';

const [n = 40, seed = 20261231] = process.argv.slice(2).map(Number);
const all: Recipe[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/recipes.json'), 'utf8'));
const byId = new Map(all.map((r) => [r.id, r]));
let x = seed;
const rnd = () => { x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) | 0; return ((x ^ (x >>> 13)) >>> 0) / 2 ** 32; };
const picked = all.map((r) => [rnd(), r] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((p) => p[1]);
for (const r of picked) {
  const t = scanWithLinks(r, byId);
  const of = (s: string) => ALLERGENS.filter((a) => t.some((y) => y.status === s && y.allergens.includes(a)));
  const c = of('CONTAINS'), k = of('CHECK LABEL').filter((a) => !c.includes(a));
  console.log(`\n## ${r.id} | ${r.description.replace(/\n/g, ' ').slice(0, 300)}\nING ${r.ingredients.map((g) => (g.name ? `[${g.name}] ` : '') + g.items.join('; ')).join(' ')}\nDIR ${r.directions.join(' ')}${r.notes.length ? `\nNOTE ${r.notes.join(' ')}` : ''}\n=> CONTAINS ${c.join(',') || '-'} | CHECK ${k.join(',') || '-'} | UNVERIFIED ${[...new Set(t.filter((y) => y.status === 'UNVERIFIED').map((y) => y.allergens.join('/') || `all(${y.text})`))].join(',') || '-'}${r.links.length ? ` | links ${r.links}` : ''}`);
}

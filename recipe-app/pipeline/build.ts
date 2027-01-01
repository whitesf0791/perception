import fs from 'node:fs';
import path from 'node:path';
import type { Recipe } from '../src/core/types.ts';
import { ORIGINAL } from '../src/core/types.ts';
import { CACHE, REPOS, ROOT } from './sources.ts';
import { parseRecipe, setKindOverrides } from './parse.ts';
import { similarPairs, type Pair } from './dedupe.ts';
import { scanWithLinks, type Trigger } from '../src/core/allergens.ts';
import { ADAPTED, EXCLUDED, KIND_OVERRIDES } from './overrides.ts';
import { loadFoods, pickerFoods } from './nutrition.ts';
import { estimate, reviveFoods } from '../src/core/nutrition.ts';
import { attach, loadAdditions } from './additions.ts';
import { writeReport } from './report.ts';

setKindOverrides(KIND_OVERRIDES);

const AUTO_MERGE = 0.8;
const recipes = new Map<string, Recipe>();
const warnings = new Map<string, string[]>();
const failed: { file: string; error: string }[] = [];
const excluded: { id: string; title: string; reason: string; url: string }[] = [];
let files = 0, sameNameIdentical = 0, sameNameDifferent = 0;
const bodies = new Map<string, string>();

for (const src of REPOS) {
  const base = path.join(CACHE, src.key);
  const authors = new Map<string, string>();
  const adir = path.join(base, 'data/authors');
  for (const f of fs.existsSync(adir) ? fs.readdirSync(adir) : []) {
    if (!f.endsWith('.json')) continue;
    try { const a = JSON.parse(fs.readFileSync(path.join(adir, f), 'utf8')); if (a.name) authors.set(f.slice(0, -5), a.name); }
    catch { /* The bare author key is used instead. */ }
  }
  for (const f of fs.readdirSync(path.join(base, 'content')).sort()) {
    if (!f.endsWith('.md') || f === '_index.md') continue;
    files++;
    const id = f.slice(0, -3);
    const md = fs.readFileSync(path.join(base, 'content', f), 'utf8');
    // The first repo is the maintained continuation, so its copy wins.
    if (bodies.has(id)) { bodies.get(id) === md ? sameNameIdentical++ : sameNameDifferent++; continue; }
    bodies.set(id, md);
    const url = `https://github.com/${src.repo}/blob/${src.commit}/content/${f}`;
    try {
      const p = parseRecipe(id, md, { repo: src.repo, url, license: src.license, commit: src.commit }, authors);
      if (EXCLUDED[id]) { excluded.push({ id, title: p.recipe.title, reason: EXCLUDED[id], url }); continue; }
      recipes.set(id, p.recipe);
      if (p.warnings.length) warnings.set(id, p.warnings);
    } catch (e) { failed.push({ file: `${src.repo}/content/${f}`, error: (e as Error).message }); }
  }
}

// Recipes written for this app. Kept in the same format as the sources.
for (const part of fs.readFileSync(path.join(ROOT, 'data/originals.md'), 'utf8').split(/^=== /m).slice(1)) {
  const id = part.slice(0, part.indexOf('\n')).trim();
  if (recipes.has(id) || bodies.has(id)) throw new Error(`originals.md: ${id} already exists`);
  const p = parseRecipe(id, part.slice(part.indexOf('\n') + 1), { repo: ORIGINAL.repo, url: '', license: ORIGINAL.license, commit: '' }, new Map());
  if (p.warnings.length) throw new Error(`originals.md: ${id}: ${p.warnings.join(', ')}`);
  p.recipe.source.author = ORIGINAL.author;
  recipes.set(id, p.recipe);
  files++;
}

const pairs = similarPairs([...recipes.values()], 0.45);
const merged: Pair[] = [];
for (const p of pairs) {
  if (p.body < AUTO_MERGE || !recipes.has(p.a) || !recipes.has(p.b)) continue;
  const dropB = recipes.get(p.a)!.source.repo === REPOS[0].repo;
  const [keep, drop] = dropB ? [p.a, p.b] : [p.b, p.a];
  recipes.delete(drop);
  for (const r of recipes.values()) r.links = r.links.map((l) => (l === drop ? keep : l));
  merged.push({ ...p, a: keep, b: drop });
}

const additions = loadAdditions();
const authorOnly = new Map([...recipes].map(([id, r]) => [id, scanWithLinks(r, recipes)]));
const dropped: [string, string][] = [];
for (const [id, a] of additions) {
  const r = recipes.get(id);
  if (!r) throw new Error(`additions name an unknown recipe: ${id}`);
  for (const d of attach(r, a)) dropped.push([id, d]);
}
const triggers = new Map<string, Trigger[]>();
const foodsJson = loadFoods();
const foods = reviveFoods(JSON.parse(JSON.stringify(foodsJson)));
for (const r of recipes.values()) {
  triggers.set(r.id, scanWithLinks(r, recipes));
  const { lines: _, ...result } = estimate(r, foods);
  r.nutrition = result;
}

const list = [...recipes.values()].sort((a, b) => a.title.localeCompare(b.title));
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/recipes.json'), JSON.stringify(list, null, 1) + '\n');
fs.writeFileSync(path.join(ROOT, 'data/foods.json'), JSON.stringify(foodsJson));
fs.writeFileSync(path.join(ROOT, 'data/usda.json'), JSON.stringify(pickerFoods()));
writeReport(path.join(ROOT, 'data/REPORT.md'), {
  list, triggers, authorOnly, dropped, warnings, failed, excluded, merged, adapted: ADAPTED.filter((id) => recipes.has(id)),
  near: pairs.filter((p) => p.body < AUTO_MERGE), files, sameNameIdentical, sameNameDifferent,
});
console.log(`${list.length} recipes from ${files} files; report in data/REPORT.md`);

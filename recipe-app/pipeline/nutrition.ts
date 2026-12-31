import fs from 'node:fs';
import path from 'node:path';
import type { NutritionResult, Recipe } from '../src/core/types.ts';
import { ENTRIES, MAX_PHRASE } from '../src/core/lexicon.ts';
import { quantities, type Quantity } from '../src/core/quantity.ts';
import { stem, tokenize } from '../src/core/text.ts';
import { CACHE } from './sources.ts';
import { BEANS, COOKED, DRAINED_CAN_G, FOOD_TABLE, NEGLIGIBLE } from './foods.ts';
import type { FdcFood } from './slim-fdc.ts';

interface Food { phrase: string; fdc: FdcFood; assumed: boolean; gPerMl: number | null; each: Record<string, number>; bean?: { dry: Food; cooked: Food }; cooked?: Food }
export interface Foods { byPhrase: Map<string, Food>; negligible: Set<string> }

const key = (p: string) => tokenize(p).map((t) => t.stem).join(' ');

function density(f: FdcFood): number | null {
  // Prefer the plain measure; "cup, whipped" or "cup, mashed" would mislead, so shorter labels win.
  const ps = [...f.portions].sort((a, b) => a[1].length - b[1].length);
  for (const [re, ml] of [[/^cup\b/i, 236.588], [/^(tbsp|tablespoon)\b/i, 14.787], [/^(tsp|teaspoon)\b/i, 4.929], [/^fl oz\b/i, 29.574]] as const)
    for (const [amount, label, grams] of ps) if (re.test(label) && amount > 0) return grams / amount / ml;
  return null;
}

export function loadFoods(): Foods {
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
    return { phrase, fdc, assumed, gPerMl: each.cup ? each.cup / 236.588 : density(fdc), each };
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
  return { byPhrase, negligible: new Set(NEGLIGIBLE.split(';').map((s) => key(s))) };
}

function phrasesIn(line: string): { key: string; phrase: string }[] {
  const toks = tokenize(line);
  const out: { key: string; phrase: string }[] = [];
  for (let i = 0; i < toks.length; ) {
    let n = Math.min(MAX_PHRASE, toks.length - i);
    for (; n > 0; n--) {
      const span = toks.slice(i, i + n);
      if (span.some((t, k) => k > 0 && !t.glued)) continue;
      const k = span.map((t) => t.stem).join(' ');
      const e = ENTRIES.get(k);
      if (e) { out.push({ key: k, phrase: e.phrase }); break; }
    }
    i += Math.max(n, 1);
  }
  return out;
}

const PACK = /^(can|tin|package|packet|jar|bottle)$/;

function grams(line: string, food: Food): { g: number; exact: boolean; range: boolean } | string {
  const qs = quantities(line);
  if (!qs.length) return 'no quantity';
  if (qs.length > 1 && /\bplus\b|\+/.test(line)) return 'split quantity';
  const weight = qs.find((q) => q.unit === 'g');
  const count = qs.find((q) => q.unit === 'count');
  if (weight) {
    const before = count && count.value > 1 && qs.indexOf(count) < qs.indexOf(weight) ? count.value : 1;
    let packs = 1;
    if (before > 1) {
      // "2 (14 oz) cans", "2 x 400g" and "5 breasts, 6 oz each" give the weight of one.
      if (/\b(cans?|tins?|tinned|packages?|packets?|jars?|bottles?|bags?|box(es)?)\b|\d\s*x\s*\d|\beach\b|\bper\b|\bapiece\b/i.test(line)) packs = before;
      else {
        // "3 aubergines (900g)" could be either reading. Accept one only if it matches the food's usual weight.
        const usual = food.each.each;
        const near = (g: number) => usual !== undefined && g / usual > 0.5 && g / usual < 2;
        if (near(weight.value / before) && !near(weight.value)) packs = 1;
        else if (near(weight.value) && !near(weight.value / before)) packs = before;
        else return 'unclear whether the weight is per piece or total';
      }
    }
    return { g: weight.value * packs, exact: true, range: weight.isRange };
  }
  const q: Quantity = qs.find((x) => x.unit === 'ml') ?? qs[0]!;
  if (q.unit === 'ml') return food.gPerMl === null ? 'no density for this food' : { g: q.value * food.gPerMl, exact: false, range: q.isRange };
  const m = q.measure ? stem(q.measure) : 'each';
  if (/^(pinch|dash|drop|sprig)$/.test(m)) return { g: q.value * 0.5, exact: false, range: false };
  const per = food.each[m] ?? (PACK.test(m) || /^(handful|bunch|head|slice|cube|package|big|whole|piece|bunche|leaf|strip|stalk|stick)$/.test(m) ? undefined : food.each.each);
  if (per === undefined) return `no weight known for "${q.measure ?? 'one'}"`;
  return { g: q.value * per, exact: false, range: q.isRange };
}

/** Energy-dense things that, if they show up only in the directions, make an ingredient-based total wrong. */
const HIDDEN = ['oil', 'butter', 'lard', 'milk', 'cream', 'flour', 'sugar', 'egg', 'cheese', 'honey', 'bread', 'rice', 'mayonnaise', 'bacon', 'pasta', 'breadcrumb'];

export function estimate(r: Recipe, foods: Foods): NutritionResult {
  const none = (...reasons: string[]): NutritionResult => ({ perServing: null, confidence: null, reasons });
  const reasons: string[] = [];
  if (!r.servings) reasons.push(r.servingsRaw ? `servings not usable: "${r.servingsRaw}"` : 'servings not stated');
  const sum = { kcal: 0, carbs: 0, fiber: 0, protein: 0 };
  const notes: string[] = [];
  let level = 2; // 2 high, 1 medium, 0 low
  const cap = (n: number) => { level = Math.min(level, n); };
  let oilG = 0, counted = 0;

  for (const item of r.ingredients.flatMap((g) => g.items)) {
    const line = item.replace(/\b(no|without) (added )?(sugar|salt)( added)?\b/gi, '');
    const optional = /\boptional/i.test(line) || (/\bto serve\b|\bfor garnish/i.test(line) && !quantities(line).length);
    const ps = phrasesIn(line);
    const caloric = ps.filter((p) => !foods.negligible.has(p.key));
    if (!caloric.length) { if (!ps.length) reasons.push(`not recognized: "${line}"`); continue; }
    if (optional) { notes.push(`optional, not counted: ${caloric[0]!.phrase}`); cap(1); continue; }
    const first = caloric[0]!;
    let food = foods.byPhrase.get(first.key);
    if (!food) { reasons.push(`no reliable nutrition match for "${first.phrase}"`); continue; }
    if (new Set(caloric.map((c) => c.key)).size > 1) {
      if (/\bor\b|\/|\(|e\.g|such as|substitut|preferabl/i.test(line)) { cap(0); notes.push(`alternatives listed, used ${first.phrase}`); }
      else { reasons.push(`several foods in one line: "${line}"`); continue; }
    }
    const q0 = quantities(line)[0];
    if (food.bean) {
      if (/\bdr(y|ied)\b/i.test(line)) food = food.bean.dry;
      else if (/\bcans?\b|canned|tins?\b|tinned|cooked|drained/i.test(line)) {
        food = { ...food.bean.cooked, each: { can: DRAINED_CAN_G, tin: DRAINED_CAN_G }, assumed: true };
      } else { reasons.push(`"${first.phrase}": dry or cooked not stated`); continue; }
    } else if (food.cooked && /\b(pre)?cooked\b/i.test(line) && !/uncooked/i.test(line)) food = food.cooked;
    if (/\bfry(ing)?\b/i.test(line) && /oil|lard|butter|tallow/i.test(line) && (!q0 || q0.unit === 'count')) { reasons.push('frying fat: absorbed amount unknown'); continue; }
    if (/bone.in|skin.on|with (the )?(bone|skin)/i.test(line)) { reasons.push(`${first.phrase}: edible share unknown (bone-in or skin-on)`); continue; }
    const g = grams(line, food);
    if (g === 'no quantity' && /^(garlic|garlic clove|ginger|ginger root|gingerroot)$/.test(first.phrase)) continue;
    if (typeof g === 'string') { reasons.push(`${first.phrase}: ${g}`); continue; }
    if (food.fdc.fiber === null && food.fdc.carbs > 1) { reasons.push(`${first.phrase}: fiber missing in USDA data`); continue; }
    if (!g.exact) cap(1);
    if (g.range) cap(1);
    if (food.assumed) { cap(0); notes.push(`assumes ${food.fdc.d}`); }
    if (/\boil\b/.test(first.phrase)) oilG += g.g;
    sum.kcal += (food.fdc.kcal * g.g) / 100;
    sum.carbs += (food.fdc.carbs * g.g) / 100;
    sum.fiber += ((food.fdc.fiber ?? 0) * g.g) / 100;
    sum.protein += (food.fdc.protein * g.g) / 100;
    counted++;
  }
  if (oilG > 150) reasons.push('frying fat: absorbed amount unknown');
  // The "pasta" and "rice" pages only explain how to boil them.
  if (r.links.some((l) => l !== 'pasta' && l !== 'rice')) reasons.push('uses another recipe as an ingredient');

  const inList = new Set(r.ingredients.flatMap((g) => g.items).flatMap((l) => tokenize(l).map((t) => t.stem)));
  const pastaListed = r.ingredients.some((g) => g.items.some((i) => phrasesIn(i).some((p) => foods.byPhrase.get(p.key)?.fdc.d === 'Pasta, dry, enriched' || /noodle|pasta/.test(p.phrase))));
  for (const l of r.directions) for (const p of phrasesIn(l)) {
    const last = p.key.split(' ').at(-1)!;
    if (!HIDDEN.includes(last) || inList.has(last) || foods.negligible.has(p.key) || !foods.byPhrase.has(p.key)) continue;
    if (last === 'pasta' && pastaListed) continue;
    if (last === 'cheese' || last === 'egg' && (inList.has('yolk') || inList.has('white'))) continue;
    const why = `"${p.phrase}" appears only in the directions`;
    if (!reasons.includes(why)) reasons.push(why);
  }

  if (!counted) reasons.push('nothing measurable');
  if (reasons.length) return none(...new Set(reasons));
  const s = r.servings!;
  const n = (s.min + s.max) / 2;
  if (s.min !== s.max) { cap(0); notes.push(`servings given as ${s.min}-${s.max}, used ${n}`); }
  if (n > 12) { cap(0); notes.push(`${n} servings may count pieces, not portions`); }
  const per = { kcal: Math.round(sum.kcal / n), carbs: Math.round(sum.carbs / n), fiber: Math.round(sum.fiber / n), protein: Math.round(sum.protein / n) };
  if (per.kcal > 1800 || per.kcal < 20) return none(`result not plausible (${per.kcal} kcal per serving): check servings or quantities`);
  if (per.kcal > 1200) { cap(0); notes.push('unusually large serving: check the serving count'); }
  return { perServing: per, confidence: (['low', 'medium', 'high'] as const)[level]!, reasons: [...new Set(notes)] };
}

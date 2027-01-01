import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Recipe } from '../src/core/types.ts';
import { ALLERGENS, scanWithLinks } from '../src/core/allergens.ts';
import { DIETS, judgeDiet, STRAY, type Diet } from '../src/core/diets.ts';
import { allowed, DEFAULT_SETTINGS, dietFit, judgeAll, type Settings } from '../src/core/filter.ts';
import { make } from './helpers.ts';

const recipes: Recipe[] = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8'));
const all = new Map(recipes.map((r) => [r.id, r]));
const judged = judgeAll(recipes, DEFAULT_SETTINGS);
const verdict = (d: Diet, r: Recipe, s: Partial<Settings> = {}, more: Recipe[] = []) => {
  const m = new Map([r, ...more].map((x) => [x.id, x]));
  return judgeDiet(d, r, scanWithLinks(r, m), (id) => m.get(id), { ...DEFAULT_SETTINGS, ...s });
};
const fit = (d: Diet, items: string[], title = 'Plate', s: Partial<Settings> = {}) => verdict(d, make({ title, items }), s).fit;

it('every phrase in the style lists is known to the lexicon', () => expect(STRAY).toEqual([]));

describe('styles', () => {
  const cases: [Diet, string[], string, string?][] = [
    ['vegetarian', ['2 eggs', '50 g butter'], 'FITS'],
    ['vegetarian', ['200 g chicken breast'], 'NO'],
    ['vegetarian', ['1 tbsp fish sauce', '1 onion'], 'NO'],
    ['vegetarian', ['10 g gelatin'], 'NO'],
    ['vegetarian', ['1 cup vegetable stock'], 'FITS'],
    ['vegetarian', ['1 cup stock'], 'CHECK'],
    ['vegetarian', ['50 g bacon (optional)', '2 eggs'], 'CHECK'],
    ['vegetarian', ['200 g chicken or tofu'], 'CHECK'],
    ['vegetarian', ['200 g beef or turkey'], 'NO'],
    ['vegetarian', ['200 g beef or tofu'], 'NO', 'Beef Stew'],
    ['vegetarian', ['1 Tbsp Hemp Hearts'], 'FITS'],
    ['vegan', ['1 tbsp honey', '1 banana'], 'NO'],
    ['vegan', ['1 cup coconut milk', '200 g rice'], 'FITS'],
    ['vegan', ['2 eggs'], 'NO'],
    ['vegan', ['200 g spaghetti', '2 tomatoes'], 'FITS'],
    ['pescatarian', ['200 g salmon'], 'FITS'],
    ['pescatarian', ['200 g salmon', '2 slices bacon'], 'NO'],
    ['mediterranean', ['2 tomatoes', '2 tbsp olive oil'], 'FITS'],
    ['mediterranean', ['2 tomatoes', '2 tbsp oil'], 'CHECK'],
    ['mediterranean', ['2 tomatoes'], 'NO'],
    ['mediterranean', ['2 tomatoes', '2 tbsp olive oil', '50 g butter'], 'NO'],
    ['lowcarb', ['200 g chicken', '1 tsp sugar'], 'FITS'],
    ['keto', ['200 g chicken', '1 tsp sugar'], 'CHECK'],
    ['lowcarb', ['200 g chicken', '200 g rice'], 'NO'],
    ['lowcarb', ['200 g chicken', 'rice'], 'CHECK'],
    ['keto', ['2 eggs', '30 g butter'], 'FITS'],
    ['histamine', ['200 g rice', '1 zucchini'], 'FITS'],
    ['histamine', ['200 g rice', '2 tomatoes'], 'NO'],
    ['histamine', ['200 g flour', '1 tsp dry yeast'], 'CHECK'],
    ['nogluten', ['200 g rice'], 'FITS'],
    ['nogluten', ['200 g flour'], 'NO'],
    ['nogluten', ['200 g oats'], 'CHECK'],
    ['nodairy', ['50 g butter'], 'NO'],
  ];
  for (const [d, items, want, title] of cases) it(`${d}: ${title ?? ''} ${items.join(', ')}`, () => expect(fit(d, items, title)).toBe(want));
  it('an unknown ingredient never fits', () => { for (const d of ['vegetarian', 'vegan', 'histamine', 'keto'] as const) expect(fit(d, ['200 g blorptang'])).not.toBe('FITS'); });
  it('a recipe without ingredients never fits', () => expect(verdict('vegan', make({ items: [] })).fit).not.toBe('FITS'));
  it('meat named only in the directions needs a check', () => expect(verdict('vegan', make({ items: ['200 g rice'], directions: ['Serve with chicken.'] })).fit).toBe('CHECK'));
  it('"grease the tin" and "mince the garlic" are not meat', () => expect(verdict('vegan', make({ items: ['200 g flour', '1 clove garlic'], directions: ['Grease the tin. Mince the garlic.'] })).fit).toBe('FITS'));
  it('a linked recipe counts', () => {
    const stock = { ...make({ title: 'Stock', items: ['1 kg chicken'] }), id: 'x-stock' }, soup = { ...make({ title: 'Soup', items: ['2 carrots'] }), id: 'x-soup', links: ['x-stock'] };
    expect(verdict('vegetarian', soup, {}, [stock]).fit).toBe('NO');
  });
});

describe('number styles', () => {
  const n = (kcal: number, carbs: number, protein: number) => ({ ...make({ items: ['200 g rice'] }), nutrition: { perServing: { kcal, carbs, protein, fiber: 1 }, confidence: 'low', reasons: [] } }) as unknown as Recipe;
  it('have no default', () => { expect(verdict('lowcal', n(100, 5, 90)).fit).toBe('NO'); expect(verdict('protein', n(100, 5, 90)).fit).toBe('NO'); });
  it('use the limit', () => {
    expect(verdict('lowcal', n(500, 5, 5), { maxKcal: 500 }).fit).toBe('FITS');
    expect(verdict('lowcal', n(501, 5, 5), { maxKcal: 500 }).fit).toBe('NO');
    expect(verdict('protein', n(501, 5, 30), { minProtein: 30 }).fit).toBe('FITS');
  });
  it('never pass without an estimate', () => expect(fit('lowcal', ['1 apple'], 'Apple', { maxKcal: 9999 })).toBe('NO'));
  it('a carb limit decides low carb, and can only rule out keto', () => {
    expect(verdict('lowcarb', n(1, 20, 1), { maxCarbs: 30 }).fit).toBe('FITS');
    expect(verdict('keto', n(1, 20, 1), { maxCarbs: 30 }).fit).toBe('NO');
  });
});

describe('bundled recipes', () => {
  const fits = (d: Diet) => judged.filter((j) => dietFit(j, [d], DEFAULT_SETTINGS, (i) => all.get(i)) === 'FITS').map((j) => j.recipe);
  const text = (r: Recipe) => [r.title, ...r.ingredients.flatMap((g) => g.items), ...(r.added?.ingredients ?? [])].join('\n');
  // A plain word search, independent of the lexicon.
  const meat = /\b(beef|pork|chicken|bacon|ham|turkey|lamb|veal|duck|sausages?|chorizo|salami|lard|gelatine?|pancetta|prosciutto|salmon|tuna|shrimps?|prawns?|anchov\w+|cod|fish|crab|clams?)\b/i;
  it('no meat or fish word in vegetarian and vegan', () => { for (const d of ['vegetarian', 'vegan'] as const) expect(fits(d).filter((r) => meat.test(text(r))).map((r) => r.title)).toEqual([]); });
  it('no dairy, egg or honey word in vegan', () => expect(fits('vegan').filter((r) => /\b(eggs?|honey|cheese|parmesan|yogh?urt|cream|milk)\b/i.test(text(r).replace(/(coconut|oat|soy|soya) (milk|cream|yogurt)|cream of tartar|cheese ?cloth/gi, ''))).map((r) => r.title)).toEqual([]));
  it('vegan is part of vegetarian, vegetarian of pescatarian, keto of low carb', () => {
    for (const [a, b] of [['vegan', 'vegetarian'], ['vegetarian', 'pescatarian'], ['keto', 'lowcarb']] as const) { const big = new Set(fits(b)); expect(fits(a).filter((r) => !big.has(r)).map((r) => r.title)).toEqual([]); }
  });
  it('every style that needs no number has results', () => { for (const d of DIETS) if (d !== 'lowcal' && d !== 'protein') expect(fits(d).length, d).toBeGreaterThan(10); });
  it('a style never brings back a recipe the allergy filter hides', () => {
    const s = { ...DEFAULT_SETTINGS, allergens: [...ALLERGENS] };
    const js = judgeAll(recipes, s), visible = js.filter((j) => allowed(j, s));
    for (const d of DIETS) for (const j of visible.filter((x) => dietFit(x, [d], s, (i) => all.get(i)) !== 'NO')) expect(j.status).toBe('NO MATCH FOUND');
  });
});

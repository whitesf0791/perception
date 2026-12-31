import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { estimate, reviveFoods } from '../src/core/nutrition.ts';
import { quantities } from '../src/core/quantity.ts';
import { make } from './helpers.ts';

const foods = reviveFoods(JSON.parse(fs.readFileSync(new URL('../data/foods.json', import.meta.url), 'utf8')));
const S = { min: 2, max: 2 };
const est = (items: string[], extra = {}) => estimate(make({ items, servings: S, directions: [], ...extra }), foods);
const q = (s: string) => { const x = quantities(s)[0]; return x && [Math.round(x.value * 100) / 100, x.unit]; };

describe('quantities', () => {
  it.each([['1 1/2 cups milk', [354.88, 'ml']], ['½ lb beef', [226.8, 'g']], ['200g flour', [200, 'g']], ['1,5 kg potatoes', [1500, 'g']], ['1,500 g flour', [1500, 'g']], ['2-3 onions', [2.5, 'count']], ['two eggs', [2, 'count']]] as const)('%s', (s, want) => expect(q(s)).toEqual(want));
});

describe('estimate', () => {
  it('adds up', () => { const n = est(['200 g flour', '2 eggs']).perServing!; expect(n.protein).toBe(17); expect(n.carbs).toBe(77); });
  it('multiplies weight per piece', () => expect(est(['5 chicken breasts, about 6 ounces each']).perServing!.protein).toBeGreaterThan(90));
  it('multiplies cans', () => expect(est(['2 x 400g tinned chopped tomatoes', '100 g rice']).lines[0]!.grams).toBe(800));
  it('refuses an unclear piece weight', () => expect(est(['4 veal cutlets (150g)']).perServing).toBeNull());
  it.each([[['200 g flour', 'butter']], [['200 g cheese']], [['1 cup zorblax']], [['6 chicken thighs, bone-in']], [['400 g potatoes', 'oil for frying']]])('gives nothing for %j', (items) => expect(est(items).perServing).toBeNull());
  it('gives nothing without servings', () => expect(est(['200 g flour'], { servings: null }).perServing).toBeNull());
  it('gives nothing when butter is only in the directions', () => expect(est(['200 g flour'], { directions: ['Add the butter.'] }).perServing).toBeNull());
});

describe('user entries', () => {
  const butter = { id: 1, d: 'Butter', kcal: 717, carbs: 0, fiber: 0, protein: 1 };
  const r = make({ items: ['200 g flour', 'butter'], servings: null, directions: ['Add milk.'] });
  it('complete a recipe the parser could not', () => {
    const e = { recipeId: 'x', servings: 4, lines: { 1: { food: butter, grams: 100 } }, extra: [{ food: butter, grams: 100 }], complete: true };
    const n = estimate(r, foods, e);
    expect(n.perServing!.kcal).toBe(Math.round((364 * 2 + 717 * 2) / 4));
    expect(n.confidence).toBe('medium');
  });
  it('still need the unlisted milk confirmed', () => expect(estimate(r, foods, { recipeId: 'x', servings: 4, lines: { 1: 'skip' }, extra: [], complete: false }).perServing).toBeNull());
});

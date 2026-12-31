import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addDays, iso, weekDays, weekStart } from '../src/core/dates.ts';
import { DEFAULT_SETTINGS, judgeAll, type Settings } from '../src/core/filter.ts';
import { reviveFoods } from '../src/core/nutrition.ts';
import { quantities } from '../src/core/quantity.ts';
import { buildList, total } from '../src/core/shopping.ts';
import type { Allergen, PlanEntry, Recipe } from '../src/core/types.ts';
import { emptyAdded } from '../pipeline/additions.ts';
import { make } from './helpers.ts';

const read = (f: string) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const foods = reviveFoods(read('foods.json'));
const plan = (rs: Recipe[], times: number[] = []): PlanEntry[] => rs.map((r, i) => ({ id: `e${i}`, date: '2027-01-04', slot: 'dinner', recipeId: r.id, times: times[i] ?? 1 }));
const list = (rs: Recipe[], s: Partial<Settings> = {}, times?: number[], others: Recipe[] = []) => {
  const set = { ...DEFAULT_SETTINGS, ...s };
  return buildList(plan(rs, times), new Map(judgeAll([...rs, ...others], set).map((j) => [j.recipe.id, j])), set, foods);
};
const sum = (lines: string[], times?: number[]) => {
  const l = list(lines.map((x, i) => make({ id: `r${i}`, items: [x] })), {}, times), items = [...l.foods, ...l.basics];
  expect(items).toHaveLength(1);
  expect(items[0]!.lines).toHaveLength(lines.length);
  return total(items[0]!);
};

describe('amounts', () => {
  it.each([
    [['2 onions', '1 large Onion, diced'], '3'],
    [['200g flour', '1 kg flour'], '1.2 kg (2.65 lb)'],
    [['1 cup milk', '1/2 cup milk'], '1½ cups (355 ml)'],
    [['4 tbsp butter'], '¼ cup (60 ml)'],
    [['2 cloves of garlic', '3 garlic cloves, minced', '4 cloves Garlic'], '9 cloves'],
    [['2 tsp honey', '2 tsp honey'], '4 tsp'],
    [['3 tsp honey'], '1 tbsp'],
    [['2-3 carrots', '1 carrot'], '4'],
    [['450 g (1 lb) ground beef'], '450 g (15.9 oz)'],
  ] as const)('%j add up to %s', (l, want) => expect(sum([...l])).toBe(want));
  it('scales by batches', () => expect(sum(['2 onions', '1 onion'], [3, 0.5])).toBe('6½'));
  it.each([
    [['2 onions', '1 cup chopped onion']], [['200 g butter', 'butter']], [['5 chicken breasts, about 6 ounces each']], [['2 (14 oz) cans chickpeas']],
    [['Two 14 oz cans chickpeas']], [['3 bags spinach']], [['2 x 400g chickpeas']], [['1 onion plus 2 for later']], [['2 or 3 boxes pasta']],
  ])('%j are not added up', (l) => expect(sum([...l])).toBeNull());
  it('.25 is a quarter', () => expect(quantities('.25 tsp salt')[0]!.value).toBeCloseTo(0.25 * 4.929));
});

describe('list', () => {
  it('drops water, separates spices, keeps mixed lines whole', () => {
    const l = list([make({ items: ['1 cup water', '1 tsp cumin', 'carrots and potatoes', '1 cup rice'] })]);
    expect(l.basics.map((i) => i.name)).toEqual(['cumin']);
    expect(l.foods.map((i) => i.name)).toEqual(['carrots and potatoes', 'rice']);
  });
  it('lists foods named only in the directions', () => expect(list([make({ items: ['1 cup rice'], directions: ['Fry the rice in butter.'] })]).directions.map((i) => i.name)).toEqual(['butter']));
  it('names linked recipes', () => expect(list([make({ id: 'a', links: ['b'] })], {}, undefined, [make({ id: 'b', title: 'Sauce' })]).links).toEqual([{ recipe: 'Dinner', id: 'b', title: 'Sauce' }]));
  it('a recipe that stops passing the filter adds nothing', () => {
    const rs = [make({ id: 'a', items: ['1 cup milk'] }), make({ id: 'b', items: ['1 cup rice'] })];
    const l = list(rs, { allergens: ['milk'] });
    expect(l.hidden).toBe(1);
    expect(l.foods.map((i) => i.name)).toEqual(['rice']);
  });
  it('marks lines when a recipe is shown by choice', () => {
    const l = list([make({ items: ['1 cup milk', '1 cup rice'] })], { allergens: ['milk'], showContains: true });
    expect(l.foods.find((i) => i.name === 'milk')!.lines[0]!.marks[0]!.status).toBe('CONTAINS');
    expect(l.foods.find((i) => i.name === 'rice')!.lines[0]!.marks).toEqual([]);
  });
});

it('added ingredients are listed and marked, and never move the author\'s ticks', () => {
  const r = make({ items: ['2 onions', '1 cup rice'] }), a = make({ items: ['2 onions', '1 cup rice'], added: { ...emptyAdded(), ingredients: ['butter'], amounts: ['For 4: 200 g of rice.'] } });
  const ids = (x: Recipe) => list([x]).foods.flatMap((i) => i.lines).filter((l) => !l.added).map((l) => l.id);
  expect(ids(a)).toEqual(ids(r));
  const l = list([a], { allergens: ['milk'], showContains: true });
  expect(l.foods.find((i) => i.name === 'butter')!.lines).toMatchObject([{ added: true, marks: [{ status: 'CONTAINS', text: 'butter' }] }]);
  expect(l.amounts).toEqual([{ recipe: 'Dinner', text: 'For 4: 200 g of rice.' }]);
});

describe('all bundled recipes', () => {
  const all: Recipe[] = read('recipes.json');
  it('moves only whole-line remarks to the notes', () => expect(list(all).notes.map((n) => `${n.recipe}: ${n.text.slice(0, 26)}`)).toMatchInlineSnapshot(`
    [
      "Baked Mostaccioli: I've found that pre-shredd",
      "Glühwein - mulled wine: if you don't have the spic",
      "Okonomiyaki: The following options are ",
      "Quesadilla: If you don't have pre-grat",
      "Shrimp and Sausage Gumbo: (Optional) Instead of chic",
    ]
  `));
  it('lose no ingredient line except plain water', () => {
    const l = list(all), kept = new Set([...all.flatMap((r) => l.notes.filter((n) => n.recipe === r.title).map((n) => `${r.id}|${n.text}`)), ...[...l.foods, ...l.basics].flatMap((i) => i.lines.map((x) => `${x.recipeId}|${x.text}`))]);
    const lost = all.flatMap((r) => r.ingredients.flatMap((g) => g.items).filter((x) => !kept.has(`${r.id}|${x}`)));
    expect(lost.filter((x) => !/water|\bice\b/i.test(x))).toEqual([]);
    expect(lost.filter((x) => /\b(coconut|sparkling|mineral|rose)\b|, (and|or) (?!as needed)/i.test(x))).toEqual([]);
  });
  it.each(['milk', 'egg', 'treenut', 'peanut', 'spinach', 'rawonion'] as Allergen[])('filtered by %s, nothing that failed the filter is listed', (a) => {
    const s = { ...DEFAULT_SETTINGS, allergens: [a] }, js = judgeAll(all, s);
    const bad = new Set(js.filter((j) => j.status !== 'NO MATCH FOUND').map((j) => j.recipe.id));
    const l = buildList(plan(all), new Map(js.map((j) => [j.recipe.id, j])), s, foods);
    expect(l.hidden).toBe(bad.size);
    expect([...l.foods, ...l.basics, ...l.directions].flatMap((i) => i.lines).filter((x) => bad.has(x.recipeId) || x.marks.length)).toEqual([]);
  });
});

describe('dates', () => {
  it('weeks start on the chosen day', () => { expect(weekStart('2027-01-06', 0)).toBe('2027-01-03'); expect(weekStart('2027-01-03', 1)).toBe('2026-12-28'); expect(weekStart('2027-01-03', 0)).toBe('2027-01-03'); });
  it('crosses years and clock changes', () => { expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(new Set(weekDays('2027-03-12')).size).toBe(7); expect(weekDays('2027-03-12')[6]).toBe('2027-03-18'); });
  it('late evening stays on the same day', () => expect(iso(new Date(2027, 0, 1, 23, 59))).toBe('2027-01-01'));
});

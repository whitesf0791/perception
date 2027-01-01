import fs from 'node:fs';
import { expect, it } from 'vitest';
import type { Recipe } from '../src/core/types.ts';
import { CUISINE_GROUPS, cuisineFits } from '../src/core/cuisines.ts';
import { cuisinesOf, DEFAULT_SETTINGS, EMPTY_QUERY, matches } from '../src/core/filter.ts';
import { make } from './helpers.ts';

const recipes: Recipe[] = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8'));

it('every button has recipes', () => { for (const [k] of CUISINE_GROUPS) expect(recipes.filter((r) => cuisineFits(cuisinesOf(r), [k])).length, k).toBeGreaterThan(1); });
it('every country in the data is behind a button', () => {
  const left = new Set(recipes.flatMap(cuisinesOf).filter((c) => !CUISINE_GROUPS.some(([k]) => cuisineFits([c], [k]))));
  // A region across three continents, and a period.
  expect([...left].sort()).toEqual(['medieval', 'mediterranean']);
});
it('small cuisines count under the larger one', () => {
  expect(cuisineFits(['yucatecan'], ['mexican'])).toBe(true);
  expect(cuisineFits(['thai'], ['asian'])).toBe(true);
  expect(cuisineFits(['asian'], ['thai'])).toBe(false);
  expect(cuisineFits(['yucatecan'], ['=mexican'])).toBe(false);
});
it('several cuisines: any one is enough; unknown never passes', () => {
  const q = { ...EMPTY_QUERY, cuisines: ['chinese', 'mexican'] };
  expect(matches(make({ cuisines: ['mexican'] }), q, DEFAULT_SETTINGS)).toBe(true);
  expect(matches(make({ cuisines: ['greek'] }), q, DEFAULT_SETTINGS)).toBe(false);
  expect(matches(make({}), q, DEFAULT_SETTINGS)).toBe(false);
});

import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Recipe } from '../src/core/types.ts';
import { ALLERGENS, type Trigger } from '../src/core/allergens.ts';
import { allowed, DEFAULT_SETTINGS, EMPTY_QUERY, judgeAll, matches, type Settings } from '../src/core/filter.ts';
import { adviseSwaps, RULES, swapClears } from '../src/core/substitutions.ts';
import { judge, make } from './helpers.ts';

const recipes: Recipe[] = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8'));
const cache = new Map<string, Trigger[]>();
const shown = (s: Settings) => judgeAll(recipes, s, cache).filter((j) => allowed(j, s));

describe('default filtered results', () => {
  const sets = [...ALLERGENS.map((a) => [a]), ['treenut', 'peanut'], ['milk', 'egg', 'wheat'], [...ALLERGENS]] as Settings['allergens'][];
  for (const allergens of sets) it(allergens.join('+'), () => {
    const s = { ...DEFAULT_SETTINGS, allergens };
    expect(shown(s).filter((j) => j.status !== 'NO MATCH FOUND')).toEqual([]);
    for (const j of shown(s)) expect(j.triggers.filter((t) => t.status !== 'INFO')).toEqual([]);
  });
  it('holds for a custom term', () => {
    const s = { ...DEFAULT_SETTINGS, custom: [{ name: 'chicken', synonyms: [] }] };
    expect(shown(s).some((j) => /chicken/i.test(j.recipe.title))).toBe(false);
  });
  it('each toggle reveals only its own status', () => {
    const base = { ...DEFAULT_SETTINGS, allergens: ['egg' as const] };
    for (const [k, st] of [['showContains', 'CONTAINS'], ['showCheckLabel', 'CHECK LABEL'], ['showUnverified', 'UNVERIFIED']] as const)
      expect(new Set(shown({ ...base, [k]: true }).map((j) => j.status))).toEqual(new Set(['NO MATCH FOUND', st]));
  });
});

describe('substitutions', () => {
  it('no rule offers a swap that contains its own allergen', () => {
    for (const r of RULES) for (const s of r.swaps) expect(swapClears(s.use, { allergens: [r.allergen], custom: [] }), `${r.id}: ${s.use}`).toBe(true);
  });
  it('checks swaps against all selected allergens', () => {
    const r = make({ items: ['1 cup milk'] });
    const uses = (a: Settings['allergens']) => adviseSwaps(r, judge(r, a).triggers, { allergens: a, custom: [] }).flatMap((x) => x.swaps.map((s) => s.use));
    expect(uses(['milk'])).toEqual(['rice milk', 'oat milk', 'soy milk']);
    expect(uses(['milk', 'soy', 'gluten'])).toEqual(['rice milk']);
  });
  it('checks swaps against custom terms', () => {
    const r = make({ items: ['50 g butter'], directions: ['Bake the cake.'] });
    const sel = { allergens: ['milk' as const], custom: [{ name: 'coconut', synonyms: [] }] };
    expect(adviseSwaps(r, judge(r, ['milk'], sel.custom).triggers, sel)[0]).toMatchObject({ swaps: [], message: expect.stringMatching(/conflicts/) });
  });
  it('egg depends on its role', () => {
    const role = (title: string, d: string) => { const r = make({ title, items: ['2 eggs'], directions: [d] }); return adviseSwaps(r, judge(r, ['egg']).triggers, { allergens: ['egg'], custom: [] })[0]!; };
    expect(role('Meatballs', 'Mix and fry.').role).toBe('binder');
    expect(role('Banana cake', 'Bake.').role).toMatch(/leavening/);
    expect(role('Frittata', 'Cook.')).toMatchObject({ swaps: [], message: expect.stringMatching(/No swap/) });
  });
  it('swap recipes stay hidden until the toggle is on', () => {
    const s = { ...DEFAULT_SETTINGS, allergens: ['milk' as const] };
    expect(shown(s).some((j) => j.swap)).toBe(false);
    const on = shown({ ...s, showSwaps: true }).filter((j) => j.status === 'CONTAINS');
    expect(on.length).toBeGreaterThan(0);
    expect(on.every((j) => j.swap)).toBe(true);
  });
});

describe('search', () => {
  const s = DEFAULT_SETTINGS;
  const drink = recipes.find((r) => r.id === 'limoncello')!;
  it('non-meals are hidden by default but searchable', () => {
    expect(matches(drink, EMPTY_QUERY, s)).toBe(false);
    expect(matches(drink, { ...EMPTY_QUERY, text: 'limoncello' }, s)).toBe(true);
  });
  it('unknown time or nutrition never passes a limit', () => {
    const r = make({});
    expect(matches(r, { ...EMPTY_QUERY, maxMinutes: 30 }, s)).toBe(false);
    expect(matches(r, { ...EMPTY_QUERY, carbs: true }, { ...s, maxCarbs: 40 })).toBe(false);
    expect(matches(r, { ...EMPTY_QUERY, protein: true }, { ...s, minProtein: 20 })).toBe(false);
  });
});

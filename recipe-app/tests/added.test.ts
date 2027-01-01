import { describe, expect, it } from 'vitest';
import type { Added, Allergen, Recipe } from '../src/core/types.ts';
import { ALLERGENS, ORIGINAL } from '../src/core/types.ts';
import { attach, emptyAdded, loadAdditions, parseAdditions } from '../pipeline/additions.ts';
import { evaluate, scanWithLinks } from '../src/core/allergens.ts';
import { totalTime } from '../src/core/filter.ts';
import { estimate, reviveFoods } from '../src/core/nutrition.ts';
import recipesJson from '../data/recipes.json';
import foodsJson from '../data/foods.json';
import photosJson from '../data/photos.json';
import { judge, make } from './helpers.ts';

/** Recipes from the two collections. The app's own have nothing to add to. */
const recipes = (recipesJson as unknown as Recipe[]).filter((r) => r.source.repo !== ORIGINAL.repo);
const add = (p: Partial<Added>): Added => ({ ...emptyAdded(), ...p });
const RANK = { 'NO MATCH FOUND': 0, UNVERIFIED: 1, 'CHECK LABEL': 2, CONTAINS: 3 };

describe('additions file', () => {
  it('reads every kind of line', () => {
    const a = parseAdditions('# x\nd Soup.\nv 4\nt 5/20\ni salt\na For 4: 1 onion.\ns Boil.\nn Stir.\n! Wrong.\n', 'f').get('x')!;
    expect(a).toEqual({ description: 'Soup.', servings: 4, prepMinutes: 5, cookMinutes: 20, cuisines: [], ingredients: ['salt'], amounts: ['For 4: 1 onion.'], steps: ['Boil.'], tips: ['Stir.'], corrections: ['Wrong.'] });
  });
  it.each(['# x\nn This is safe.', '# x\nv some', '# x\nt 5', '# x\nq hm', 'n no recipe', '# x\n# x'])('refuses %j', (t) => expect(() => parseAdditions(t, 'f')).toThrow());
  it('covers every bundled recipe and no other', () => {
    expect([...loadAdditions().keys()].sort()).toEqual(recipes.map((r) => r.id).sort());
    expect(recipes.every((r) => r.added)).toBe(true);
  });
  it('never replaces a value from the source', () => {
    const r = make({ servings: { min: 2, max: 2 }, prepMinutes: 5, cookMinutes: 5, cuisines: ['thai'] });
    expect(attach(r, add({ servings: 9, prepMinutes: 90, cookMinutes: 90, cuisines: ['greek'] }))).toEqual(['servings', 'time', 'cuisines']);
    expect(r.added).toMatchObject({ servings: null, prepMinutes: null, cuisines: [] });
    expect(totalTime(r)).toEqual({ minutes: 10, estimated: false });
  });
});

describe('allergens in additions', () => {
  it('an added ingredient or tip counts', () => {
    expect(judge(make({ added: add({ ingredients: ['butter'] }) }), ['milk'])).toMatchObject({ status: 'CONTAINS', triggers: [{ text: 'butter', field: 'added' }] });
    expect(judge(make({ added: add({ tips: ['Often served with walnuts.'] }) }), ['treenut']).status).toBe('CONTAINS');
    expect(judge(make({ added: add({ ingredients: ['blorptwix'] }) }), ['egg']).status).toBe('UNVERIFIED');
  });
  it('custom terms look there too', () => expect(judge(make({ added: add({ tips: ['Add mango.'] }) }), [], [{ name: 'mango', synonyms: [] }]).status).toBe('CONTAINS'));
  it.each([['rawonion', 'onion'], ['rawgarlic', 'garlic']] as [Allergen, string][])('added text never proves that %s is cooked', (a, w) => {
    const raw = make({ items: [`1 ${w}, chopped`, '1 cup rice'], directions: ['Cook the rice.', `Top with raw ${w}.`] });
    expect(judge(raw, [a]).status).toBe('CONTAINS');
    expect(judge({ ...raw, added: add({ steps: [`Fry the ${w} until soft.`] }) }, [a]).status).toBe('CONTAINS');
    expect(judge(make({ added: add({ steps: [`Fry the ${w} until soft.`] }) }), [a]).status).toBe('UNVERIFIED');
    const cooked = make({ items: [`1 ${w}`], directions: [`Fry the ${w} until soft.`] });
    expect(judge({ ...cooked, added: add({ amounts: [`For 4: 1 ${w}.`] }) }, [a]).status).toBe('NO MATCH FOUND');
    expect(judge({ ...cooked, added: add({ ingredients: [`1 ${w}`] }) }, [a]).status).toBe('UNVERIFIED');
  });
  it('no bundled recipe gets a milder result for any allergen', () => {
    const bare = new Map(recipes.map((r) => { const { added: _, ...rest } = r; return [r.id, rest as Recipe]; }));
    const full = new Map(recipes.map((r) => [r.id, r]));
    for (const r of recipes) {
      const x = scanWithLinks(bare.get(r.id)!, bare), y = scanWithLinks(r, full);
      for (const a of ALLERGENS) expect(RANK[evaluate(y, { allergens: [a], custom: [] }, [r]).status], `${r.id} ${a}`).toBeGreaterThanOrEqual(RANK[evaluate(x, { allergens: [a], custom: [] }, [r]).status]);
    }
  });
});

it('estimated servings are never used for nutrition', () => {
  const foods = reviveFoods(foodsJson as never), r = make({ items: ['200 g rice'], added: add({ servings: 4 }) });
  expect(estimate(r, foods).perServing).toBeNull();
  for (const x of recipes) if (x.added!.servings) expect(x.nutrition!.perServing, x.id).toBeNull();
});

it('every Commons photo has an author, a free license and a page', () => {
  for (const [id, p] of Object.entries(photosJson as Record<string, Record<string, string>>)) {
    expect(p.author, id).toBeTruthy();
    expect(p.license, id).toMatch(/^(CC0|Public domain|CC BY(-SA)? \d(\.\d)?( \w+)?)$/i);
    expect(p.page, id).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(p.sha256, id).toMatch(/^[0-9a-f]{64}$/);
  }
});

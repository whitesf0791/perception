import type { Allergen, Recipe } from '../src/core/types.ts';
import { evaluate, scanWithLinks, type CustomTerm } from '../src/core/allergens.ts';

export function make(p: Partial<Recipe> & { items?: string[] }): Recipe {
  const { items, ...rest } = p;
  return {
    id: 'test', title: 'Dinner', description: '', tags: [], kind: 'meal', cuisines: [], meals: [], prepMinutes: null, cookMinutes: null,
    servings: null, servingsRaw: null, ingredients: [{ name: null, items: items ?? ['1 cup rice'] }], directions: ['Cook it.'], notes: [], links: [], image: null,
    source: { repo: '', url: '', license: '', author: '', commit: '' }, ...rest,
  };
}
export const judge = (r: Recipe, allergens: Allergen[], custom: CustomTerm[] = [], others: Recipe[] = []) =>
  evaluate(scanWithLinks(r, new Map([r, ...others].map((x) => [x.id, x]))), { allergens, custom }, [r]);
export const item = (line: string, a: Allergen) => judge(make({ items: [line] }), [a]).status;

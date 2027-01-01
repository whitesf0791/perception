import { describe, expect, it } from 'vitest';
import { ORIGINAL, type Recipe } from '../src/core/types.ts';
import { scanRecipe } from '../src/core/allergens.ts';
import recipesJson from '../data/recipes.json';

const own = (recipesJson as unknown as Recipe[]).filter((r) => r.source.repo === ORIGINAL.repo);

describe('recipes written for the app', () => {
  it('has at least ten for each cuisine, and 30 budget meals', () => {
    for (const c of ['mexican', 'thai', 'japanese']) expect(own.filter((r) => r.cuisines.includes(c)).length, c).toBeGreaterThanOrEqual(10);
    expect(own.filter((r) => r.tags.includes('budget')).length).toBe(30);
  });
  it.each(own.map((r) => [r.id, r] as const))('%s is complete', (_, r) => {
    expect(r.source).toMatchObject({ license: ORIGINAL.license, author: ORIGINAL.author });
    expect(r.description && r.servings && r.prepMinutes && r.cookMinutes).toBeTruthy();
    expect(r.directions.length).toBeGreaterThan(2);
    const all = JSON.stringify(r);
    expect(all).not.toMatch(/\bsafe/i);
    // Meat, fish and poultry always come with a temperature or a visible sign of being cooked.
    if (/chicken|pork|salmon|cod|shrimp|beef/i.test(JSON.stringify(r.ingredients))) expect(JSON.stringify(r.directions)).toMatch(/°F|no pink|pink and firm|fork|brown/i);
  });
  it('leaves no word the allergy check does not know', () => {
    const odd = own.flatMap((r) => scanRecipe(r).filter((t) => t.status === 'UNVERIFIED').map((t) => `${r.id}: ${t.text}`));
    expect(odd).toEqual([]);
  });
});

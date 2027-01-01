import { describe, expect, it } from 'vitest';
import { scanRecipe } from '../src/core/allergens.ts';
import { fromJsonLd, isoMinutes, plain, unpack } from '../src/core/page.ts';
import recipes from '../data/recipes.json';
import type { Recipe } from '../src/core/types.ts';

const ld = (x: unknown) => `<html><script type="application/ld+json" class="a">${JSON.stringify(x)}</script></html>`;
const R = {
  '@type': ['Recipe'], name: 'Mac &amp;amp; Cheese', author: { '@type': 'Person', name: 'Test Author' }, url: 'https://example.com/mac', prepTime: 'PT10M', cookTime: 'PT1H5M', recipeYield: ['4', '4 servings'],
  recipeIngredient: ['1/2 cup milk ($0.10)', '8 oz. pasta&nbsp;shells'], recipeInstructions: [{ '@type': 'HowToSection', name: 'Sauce', itemListElement: [{ '@type': 'HowToStep', text: '<p>Warm the milk.</p>' }] }, { '@type': 'HowToStep', text: 'Boil &#8211; then drain.' }],
  recipeCuisine: 'American', recipeCategory: ['Dinner'], nutrition: { calories: '350 kcal', carbohydrateContent: '40 g', proteinContent: '20 g', servingSize: '1 cup' },
};

describe('saved pages', () => {
  it('reads the structured copy, also inside a graph', () => {
    for (const x of [R, [{ '@type': 'WebPage' }, R], { '@graph': [{ '@type': 'Article' }, R] }]) expect(fromJsonLd(ld(x))).toEqual({
      title: 'Mac & Cheese', description: '', prep: 10, cook: 65, servings: 4, ingredients: ['1/2 cup milk ($0.10)', '8 oz. pasta shells'], directions: ['Sauce:', 'Warm the milk.', 'Boil – then drain.'],
      notes: ['Nutrition per serving according to the website (1 cup): calories 350, carbs 40 g, protein 20 g.'], url: 'https://example.com/mac', author: 'Test Author', cuisine: 'American', category: 'Dinner', skipped: [],
    });
  });
  it('skips broken or unrelated data', () => {
    expect(fromJsonLd('<script type="application/ld+json">{oops</script>')).toBeNull();
    expect(fromJsonLd(ld({ '@type': 'Recipe', name: 'No ingredients' }))).toBeNull();
    expect(fromJsonLd(`<script type="application/ld+json">{oops</script>${ld(R)}`)?.title).toBe('Mac & Cheese');
  });
  it('never turns a count of things into servings', () => {
    expect(fromJsonLd(ld({ ...R, recipeYield: '24 cookies' }))!.servings).toBeNull();
    expect(fromJsonLd(ld({ ...R, recipeYield: 'Serves 4-6' }))!.servings).toBe(4);
  });
  it('unpacks mhtml', () => {
    const f = (enc: string, body: string) => `From: <Saved by Blink>\r\nSnapshot-Content-Location: https://example.com/x\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related;\r\n\ttype="text/html";\r\n\tboundary="--B--x"\r\n\r\n\r\n----B--x\r\nContent-Type: text/css\r\n\r\nbody{}\r\n----B--x\r\nContent-Type: text/html\r\nContent-Transfer-Encoding: ${enc}\r\n\r\n${body}\r\n----B--x--\r\n`;
    expect(unpack(f('quoted-printable', '<h1 class=3D"a">Cr=C3=A8me =C2=BD c=\r\nup</h1>'))).toEqual({ html: '<h1 class="a">Crème ½ cup</h1>\r\n', url: 'https://example.com/x' });
    expect(unpack(f('base64', btoa('<p>hi</p>'))).html).toBe('<p>hi</p>');
    expect(unpack('<html><p>From: me</p></html>')).toEqual({ html: '<html><p>From: me</p></html>', url: '' });
  });
  it('reads durations and text', () => {
    expect([isoMinutes('P0DT0H45M'), isoMinutes('P1DT1H'), isoMinutes('PT0M'), isoMinutes('45 min')]).toEqual([45, 1500, null, null]);
    expect(plain('a<br>b &lt;3 &unknown;')).toBe('a\nb <3 &unknown;');
  });
  it('the nutrition note sets off no allergy mark', () => {
    const r = structuredClone((recipes as unknown as Recipe[]).find((x) => x.id === 'pollo-asado')!), n = scanRecipe(r).length;
    r.notes.push('Nutrition per serving according to the website (1 cup): calories 350, carbs 40 g, fiber 2 g, protein 20 g, fat 9 g, sodium 400 mg.');
    expect(scanRecipe(r).length).toBe(n);
  });
});

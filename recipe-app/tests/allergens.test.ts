import fs from 'node:fs';
import { describe, expect, it, test } from 'vitest';
import type { Allergen, Recipe } from '../src/core/types.ts';
import { ALLERGENS, scanLine } from '../src/core/allergens.ts';
import { item, judge, make } from './helpers.ts';

const recipes: Recipe[] = JSON.parse(fs.readFileSync(new URL('../data/recipes.json', import.meta.url), 'utf8'));
const byId = new Map(recipes.map((r) => [r.id, r]));

describe('CONTAINS: every allergen and its synonyms', () => {
  const cases: Record<Exclude<Allergen, 'rawonion' | 'rawgarlic'>, string[]> = {
    milk: ['200 ml milk', '50 g butter', 'casein', 'whey powder', 'ghee', 'Parmesan', 'crème fraîche', '1 cup Greek yoghurt', 'paneer', 'buttermilk', 'mozarella', 'dulce de leche', 'kefir', 'half-and-half', '1 cup basil pesto', 'cacio'],
    egg: ['2 eggs', '1 yolk', 'mayonnaise', 'aioli', 'meringue', 'egg noodles', 'albumen', 'eggwash', '3 Egg Whites'],
    fish: ['anchovies', 'tuna', 'fish sauce', 'dashi', 'cod fillets', 'bonito flakes', 'salmon', 'surimi', 'mullet'],
    shellfish: ['shrimp', 'prawns', 'crab', 'lobster tails', 'crayfish', 'shrimp paste', 'Сrab meat (300 grams)'],
    peanut: ['peanuts', 'peanut butter', 'groundnut oil', 'satay'],
    treenut: ['almonds', 'walnuts', 'cashews', 'pecans', 'hazelnuts', 'pistachios', 'pine nuts', 'macadamia nuts', 'Nutella', 'marzipan', 'chopped nuts', 'candlenuts', 'almond flour', 'almond milk'],
    wheat: ['flour', 'spaghetti', 'bread', 'panko', 'couscous', 'bulgur', 'semolina', 'seitan', 'soy sauce', 'puff pastry', 'udon', 'flour tortillas', 'breadcrumbs', "mac'n'cheese"],
    soy: ['soy sauce', 'tofu', 'miso paste', 'tamari', 'edamame', 'tempeh', 'soya milk', 'hoisin sauce', 'soy lecithin'],
    sesame: ['sesame oil', 'tahini', 'sesame seeds', 'hummus', "za'atar", 'halva'],
    gluten: ['barley', 'rye bread', 'malt vinegar', 'beer', 'flour', 'spelt', 'soy sauce'],
    spinach: ['spinach', 'baby spinach', 'palak'],
  };
  for (const [a, lines] of Object.entries(cases)) for (const l of lines) it(`${a}: ${l}`, () => expect(item(l, a as Allergen)).toBe('CONTAINS'));
  test('no allergen is left untested', () => expect([...Object.keys(cases), 'rawonion', 'rawgarlic'].sort()).toEqual([...ALLERGENS].sort()));
});

describe('CHECK LABEL: packaged and compound products', () => {
  const cases: [string, Allergen][] = [
    ['Worcestershire sauce', 'fish'], ['pesto', 'treenut'], ['chicken stock', 'milk'], ['1 stock cube', 'wheat'], ['sausages', 'milk'], ['dark chocolate', 'treenut'], ['dark chocolate', 'milk'],
    ['chocolate chips', 'peanut'], ['bread', 'sesame'], ['vegetable oil', 'soy'], ['margarine', 'milk'], ['rolled oats', 'gluten'], ['gluten-free flour', 'wheat'], ['kimchi', 'shellfish'], ['curry powder', 'wheat'],
    ['pesto', 'spinach'], ['mixed greens', 'spinach'], ['salsa', 'rawonion'], ['taco seasoning', 'rawgarlic'], ['pasta', 'egg'], ['nuts', 'peanut'],
  ];
  for (const [l, a] of cases) it(`${l} > ${a}`, () => expect(item(l, a)).toBe('CHECK LABEL'));
});

describe('false matches', () => {
  const cases: [string, Allergen][] = [
    ['coconut milk', 'milk'], ['coconut cream', 'milk'], ['peanut butter', 'milk'], ['cocoa butter', 'milk'], ['butter beans', 'milk'], ['butternut squash', 'milk'], ['cream of tartar', 'milk'], ['almond milk', 'milk'], ['oat milk', 'milk'],
    ['butternut squash', 'treenut'], ['nutmeg', 'treenut'], ['coconut', 'treenut'], ['water chestnuts', 'treenut'], ['nutritional yeast', 'treenut'], ['peanuts', 'treenut'],
    ['buckwheat flour', 'wheat'], ['buckwheat', 'wheat'], ['rice flour', 'wheat'], ['cornflour', 'wheat'], ['rice noodles', 'wheat'], ['corn tortillas', 'wheat'], ['almond flour', 'wheat'], ['buckwheat', 'gluten'],
    ['eggplant', 'egg'], ['oyster mushrooms', 'shellfish'], ['pumpkin', 'spinach'], ['kale', 'spinach'],
    // Crustaceans only, by the user's choice.
    ['clams', 'shellfish'], ['mussels', 'shellfish'], ['squid', 'shellfish'], ['snails', 'shellfish'],
  ];
  for (const [l, a] of cases) it(`${l} is not ${a}`, () => expect(item(l, a)).toBe('NO MATCH FOUND'));
  it('a mask does not reach across a comma', () => expect(item('coconut, milk', 'milk')).toBe('CONTAINS'));
  it('a mask does not hide a second mention', () => expect(item('coconut milk or whole milk', 'milk')).toBe('CONTAINS'));
  it('peanut butter with real butter is still dairy', () => expect(item('peanut butter and butter', 'milk')).toBe('CONTAINS'));
  it('kitchen tools are not food', () => { for (const t of ['Use a butter knife.', 'Strain through a cheesecloth.', 'Line a muffin tin.', 'Grease the bread pan.']) expect(scanLine(t, 'directions').filter((x) => x.status === 'CONTAINS')).toEqual([]); });
  it('"the size of a walnut" is not a nut', () => expect(judge(make({ directions: ['Roll into balls the size of a walnut.'] }), ['treenut']).status).toBe('NO MATCH FOUND'));
});

describe('UNVERIFIED', () => {
  it('unknown ingredient', () => expect(item('2 tbsp zorblax', 'milk')).toBe('UNVERIFIED'));
  it('vague ingredient', () => expect(item('your favorite toppings', 'egg')).toBe('UNVERIFIED'));
  it('misspelling in directions', () => expect(judge(make({ directions: ['Add the buttter and cook.'] }), ['milk']).status).toBe('UNVERIFIED'));
  it('no ingredient list', () => expect(judge(make({ ingredients: [] }), ['fish']).status).toBe('UNVERIFIED'));
  it('missing linked recipe', () => expect(judge(make({ links: ['gone'] }), ['fish']).status).toBe('UNVERIFIED'));
});

describe('every field is scanned', () => {
  for (const f of ['title', 'description'] as const) it(f, () => expect(judge(make({ [f]: 'Shrimp dinner' }), ['shellfish']).status).toBe('CONTAINS'));
  it('directions', () => expect(judge(make({ directions: ['Finish with sesame oil.'] }), ['sesame']).triggers[0]).toMatchObject({ status: 'CONTAINS', field: 'directions', text: 'sesame oil' }));
  it('notes', () => expect(judge(make({ notes: ['Good with walnuts.'] }), ['treenut']).status).toBe('CONTAINS'));
  it('linked recipes, two levels down', () => {
    const c = make({ id: 'c', title: 'C', items: ['shrimp'] }), b = make({ id: 'b', title: 'B', links: ['c'] });
    const r = judge(make({ id: 'a', links: ['b'] }), ['shellfish'], [], [b, c]);
    expect(r.status).toBe('CONTAINS');
    expect(r.triggers[0]!.via).toBe('C');
  });
  it('link loops end', () => expect(judge(make({ id: 'a', links: ['b'] }), ['egg'], [], [make({ id: 'b', links: ['a'] })]).status).toBe('NO MATCH FOUND'));
});

describe('known cases in the source data', () => {
  const j = (id: string, a: Allergen[]) => judge(byId.get(id)!, a, [], recipes);
  it('apple-chicken: butter and milk appear only in the directions', () => {
    const t = j('apple-chicken', ['milk']).triggers.filter((x) => x.field === 'directions').map((x) => x.text);
    expect(t).toContain('butter'); expect(t).toContain('milk');
  });
  it('arroz-chaufa: optional sesame oil appears only in the directions', () => {
    const r = j('arroz-chaufa', ['sesame']);
    expect(r.status).toBe('CONTAINS');
    expect(r.triggers.filter((t) => t.status === 'CONTAINS').every((t) => t.field === 'directions')).toBe(true);
  });
  it('mee-soto: candlenuts appear only in the directions', () => expect(j('mee-soto', ['treenut']).status).toBe('CONTAINS'));
  it('crab-salad is spelled with a Cyrillic letter', () => expect(j('crab-salad', ['shellfish']).triggers.some((t) => t.field === 'ingredients' && t.status === 'CONTAINS')).toBe(true));
  it('lasagna inherits milk from its linked sauce', () => expect(j('lasagna', ['milk']).triggers.some((t) => t.via)).toBe(true));
});

describe('raw onion and garlic', () => {
  const j = (items: string[], directions: string[], a: Allergen) => judge(make({ items, directions }), [a]).status;
  it('fried onion passes', () => expect(j(['1 onion'], ['Chop the onion.', 'Fry the onion in oil until golden.'], 'rawonion')).toBe('NO MATCH FOUND'));
  it('sauteed garlic passes', () => expect(j(['2 cloves garlic'], ['Sauté the garlic for a minute.'], 'rawgarlic')).toBe('NO MATCH FOUND'));
  it('garlic added to a hot pan passes', () => expect(j(['garlic'], ['Add the garlic to the pan and cook for 1 minute.'], 'rawgarlic')).toBe('NO MATCH FOUND'));
  it('raw garnish is caught even if other onion is cooked', () => expect(j(['1 onion'], ['Fry the onion.', 'Garnish with raw onion.'], 'rawonion')).toBe('CONTAINS'));
  it('cooked onion does not vouch for spring onion', () => expect(j(['1 onion', '2 spring onions'], ['Fry the onion.', 'Add the spring onions.'], 'rawonion')).not.toBe('NO MATCH FOUND'));
  it('no cooking at all', () => expect(j(['1 red onion', '2 tomatoes'], ['Mix everything.'], 'rawonion')).toBe('CONTAINS'));
  it('cooking something else is not evidence', () => expect(j(['garlic', 'chicken'], ['Fry the chicken.', 'Mix the garlic with lemon juice.'], 'rawgarlic')).toBe('UNVERIFIED'));
  it('never mentioned in the directions', () => expect(j(['1 onion', 'rice'], ['Boil the rice.'], 'rawonion')).toBe('UNVERIFIED'));
  it('part of it held back', () => expect(j(['4 cloves garlic'], ['Fry half the garlic.', 'Stir in the remaining garlic.'], 'rawgarlic')).toBe('UNVERIFIED'));
  it('plated while something else cooks', () => expect(j(['green onions', 'eggs'], ['As the eggs start cooking, prepare a plate with chopped green onion.'], 'rawonion')).not.toBe('NO MATCH FOUND'));
  it('explicitly left out of the pot', () => expect(j(['garlic', 'eggs'], ['Put all spices (but not the garlic) in the pot and cook for five minutes.'], 'rawgarlic')).not.toBe('NO MATCH FOUND'));
  it('garlic powder follows the same rule', () => expect(j(['1 tsp garlic powder'], ['Mix the garlic powder with yogurt.'], 'rawgarlic')).toBe('CONTAINS'));
  it('shows the cooking step', () => expect(judge(make({ items: ['1 onion'], directions: ['Fry the onion.'] }), ['rawonion']).triggers).toMatchObject([{ status: 'INFO', line: 'Fry the onion.' }]));
});

describe('several allergens and custom terms', () => {
  it('worst status wins', () => expect(judge(make({ items: ['Worcestershire sauce', '2 eggs'] }), ['fish', 'egg']).status).toBe('CONTAINS'));
  it('one line can trigger several', () => {
    const { triggers } = judge(make({ items: ['soy sauce'] }), ['soy', 'wheat', 'gluten', 'milk']);
    expect(triggers[0]!.allergens).toEqual(expect.arrayContaining(['soy', 'wheat', 'gluten']));
  });
  it('unselected allergens do not matter', () => expect(judge(make({ items: ['2 eggs'] }), ['milk', 'fish']).status).toBe('NO MATCH FOUND'));
  it('nothing selected', () => expect(judge(make({ items: ['2 eggs'] }), []).status).toBe('NO MATCH FOUND'));
  const coconut = [{ name: 'coconut', synonyms: ['copra', 'nariyal'] }];
  it('custom term ignores masks', () => expect(judge(make({ items: ['coconut milk'] }), [], coconut).status).toBe('CONTAINS'));
  it('custom synonym', () => expect(judge(make({ items: ['1 cup nariyal'] }), [], coconut).status).toBe('CONTAINS'));
  it('custom plural', () => expect(judge(make({ items: ['3 tomatoes'] }), [], [{ name: 'tomato', synonyms: [] }]).status).toBe('CONTAINS'));
  it('custom term checks compound products', () => expect(judge(make({ items: ['curry paste'] }), [], coconut).status).toBe('CHECK LABEL'));
  it('custom term leaves plain food alone', () => expect(judge(make({ items: ['1 cup rice'] }), [], coconut).status).toBe('NO MATCH FOUND'));
});

import { describe, expect, it } from 'vitest';
import { parsePaste } from '../src/core/paste.ts';

describe('pasted recipes', () => {
  it('reads a recipe page with headings, buttons and facts', () => {
    const p = parsePaste(`Lemon Chicken Recipe
4.8 from 120 votes
A quick weeknight dinner.
Print
Prep Time
10 mins
Cook Time
1 hr 15 mins
Total Time
1 hr 25 mins
Servings: 4 people
Ingredients
1x 2x 3x
US Customary - Metric
For the sauce:
▢ 1 ½ cups cream
▢ 600 g chicken thighs
Equipment
Large pan
Instructions
Step 1
Heat the oil.
2. Add the cream and cook for 5 minutes.
Notes
Keeps for 3 days.
Nutrition
Calories: 400
Comments
I added walnuts!`);
    expect(p).toEqual({
      title: 'Lemon Chicken', description: 'A quick weeknight dinner.', prep: 10, cook: 75, servings: 4, url: '',
      ingredients: ['For the sauce:', '1 ½ cups cream', '600 g chicken thighs'],
      directions: ['Heat the oil.', 'Add the cream and cook for 5 minutes.'], notes: ['Keeps for 3 days.'],
      skipped: ['4.8 from 120 votes', 'Print', '1x 2x 3x', 'US Customary - Metric', 'Large pan', 'Calories: 400', 'I added walnuts!'],
    });
  });
  it('reads facts on one line and markdown headings', () => {
    const p = parsePaste('# Stew\nPrep: 15 min | Cook: 2 hours | Serves: 6\n\n## Ingredients\n- 1 kg beef\n- 1.5 l water\n\n## Method\n1) Brown the beef.');
    expect(p).toMatchObject({ title: 'Stew', prep: 15, cook: 120, servings: 6, ingredients: ['1 kg beef', '1.5 l water'], directions: ['Brown the beef.'] });
  });
  it('sorts text without headings', () => {
    const p = parsePaste('Rice bowl\n\n200 g rice\n2 eggs\nsalt\n\nBoil the rice. Fry the eggs.\nServe the eggs on the rice.');
    expect(p).toMatchObject({ title: 'Rice bowl', ingredients: ['200 g rice', '2 eggs', 'salt'] });
    expect(p.directions).toEqual(['Boil the rice. Fry the eggs.', 'Serve the eggs on the rice.']);
  });
  it('reads headings with the text on the same line', () => {
    expect(parsePaste('Toast\nIngredients: 2 slices bread, 1 tbsp butter\nMethod: Toast the bread.')).toMatchObject({ ingredients: ['2 slices bread', '1 tbsp butter'], directions: ['Toast the bread.'] });
  });
  it('does not take a batch size for a number of people', () => {
    expect(parsePaste('Cookies\nMakes 24 cookies\nIngredients\n1 egg').servings).toBeNull();
    expect(parsePaste('Cookies\nMakes 4 servings\nIngredients\n1 egg').servings).toBe(4);
  });
  it('keeps amounts that look like list numbers', () => {
    expect(parsePaste('X\nIngredients\n2 eggs\n1.5 cups milk\n10 walnuts').ingredients).toEqual(['2 eggs', '1.5 cups milk', '10 walnuts']);
  });
  it('never drops an ingredient line', () => {
    const lines = ['1 cup walnuts', 'chopped peanuts, to serve', 'Salt', 'serves as garnish: almonds', 'preparation of cashews', 'makes 2 cups pesto', 'cook time varies with the shrimp'];
    const p = parsePaste(`X\nIngredients\n${lines.join('\n')}\nDirections\nMix.`);
    expect(p.ingredients).toEqual(lines);
  });
  it('keeps a warning that shares a line with the times', () => {
    const p = parsePaste('X\nPrep time: 10 min. Contains walnuts.\nServes 4 with peanut sauce\nIngredients\n1 egg');
    expect([p.description, ...p.notes].join(' ')).toMatch(/walnuts.*peanut|peanut.*walnuts/);
    expect(p.prep).toBe(10);
  });
  it('keeps a long first paragraph whole', () => {
    const p = parsePaste(`${'Mix flour and eggs, then bake. '.repeat(8)}Top with walnuts.`);
    expect(p.title).toBe('');
    expect(JSON.stringify(p)).toContain('walnuts');
  });
  it('handles nothing useful without failing', () => {
    expect(parsePaste('   \n')).toMatchObject({ title: '', ingredients: [], directions: [] });
    expect(parsePaste('hello').title).toBe('hello');
  });
});

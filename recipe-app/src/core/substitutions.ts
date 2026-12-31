/**
 * Curated swaps by allergen and by what the ingredient DOES in the dish.
 * Every suggestion is run through the same scanner against everything the user has selected before it is shown.
 */
import type { Allergen, Recipe } from './types.ts';
import { evaluate, scanLine, type CustomTerm, type Selection, type Trigger } from './allergens.ts';
import { fold } from './text.ts';

export interface Swap { use: string; how: string }
export interface Rule {
  id: string; allergen: Allergen; role: string;
  /** Matched against the words that triggered the allergen. */
  match: RegExp;
  /** Matched against the recipe's full text to detect the role. Omit when the role is the same everywhere. */
  when?: RegExp;
  swaps: Swap[];
  /** Set when nothing works reliably. */
  none?: string;
}

const BAKED = /\b(cake|muffin|cookie|biscuit|pancake|waffle|bread|brownie|dough|batter|bake|pudding|scone|loaf)\b/;
const NUTS = /almond|walnut|pecan|hazelnut|cashew|pistachio|macadamia|pine ?nut|chestnut|candlenut|\bnuts?\b/;

/** Order matters: the first matching rule per allergen and ingredient wins, so specific roles come first. */
export const RULES: Rule[] = [
  // egg
  { id: 'egg-foam', allergen: 'egg', role: 'whipped whites (structure)', match: /egg|white|meringue|meringe/, when: /meringue|meringe|stiff peaks|pavlova|whites? until (?:stiff|foam)|beat the (?:egg )?whites/, swaps: [{ use: 'aquafaba (liquid from canned chickpeas)', how: '3 tbsp per egg white, whipped with 1/4 tsp cream of tartar. Results vary with brand.' }] },
  { id: 'egg-custard', allergen: 'egg', role: 'custard, quiche or main ingredient', match: /egg|yolk|omelet|frittata|custard|quiche/, when: /custard|quiche|omelet|frittata|scrambl|poach|fried eggs?|creme brulee|carbonara|hard.?boiled/, swaps: [], none: 'Egg is the dish here. No swap gives a reliable result.' },
  { id: 'egg-mayo', allergen: 'egg', role: 'emulsifier (mayonnaise, aioli)', match: /mayo|aioli/, swaps: [{ use: 'egg-free mayonnaise', how: 'Same amount. Many brands contain soy: read the label.' }, { use: 'mashed avocado', how: 'Same amount, for spreads and salads.' }] },
  { id: 'egg-leaven', allergen: 'egg', role: 'leavening in baking', match: /egg/, when: /\b(cake|muffin|pancake|waffle|brownie|cupcake|loaves)\b/, swaps: [{ use: 'baking soda and white vinegar', how: 'Per egg: 1 tsp baking soda with 1 tbsp vinegar, mixed in last. For up to 2 eggs.' }, { use: 'unsweetened applesauce', how: '1/4 cup per egg, plus 1/2 tsp extra baking soda. Denser crumb.' }] },
  { id: 'egg-coat', allergen: 'egg', role: 'glue for breading, or glaze', match: /egg/, when: /egg ?wash|brush|dip .*egg|coat|bread(?:ed|ing|crumbs)/, swaps: [{ use: 'cornstarch and water', how: '1 tbsp cornstarch in 2 tbsp water per egg, for dipping. No use as a glaze.' }, { use: 'olive oil', how: 'Brush on for color instead of an egg glaze.' }] },
  { id: 'egg-bind', allergen: 'egg', role: 'binder', match: /egg/, swaps: [{ use: 'ground flaxseed and water', how: '1 tbsp flaxseed in 3 tbsp water per egg, rested 10 minutes. For up to 2 eggs.' }, { use: 'mashed potato', how: '1/4 cup per egg, in meatballs and patties.' }] },
  // milk
  { id: 'milk-cheese-main', allergen: 'milk', role: 'cheese as the main ingredient', match: /chees|ricotta|mozzarella|paneer|mascarpone|halloumi|curd/, when: /cheesecake|fondue|paneer|tiramisu|lasagna|pizza|quesadilla|grilled cheese|cheese sauce/, swaps: [], none: 'Cheese carries this dish. Dairy-free cheeses melt and set differently, so there is no reliable swap.' },
  { id: 'milk-hardcheese', allergen: 'milk', role: 'cheese as seasoning or topping', match: /parmesan|parmigiano|pecorino|romano|chees|cheddar|feta|gruyere|mozzarella/, swaps: [{ use: 'nutritional yeast', how: '1 to 2 tbsp per 1/4 cup of grated cheese, plus salt. For flavor only: it does not melt.' }] },
  { id: 'milk-butter-bake', allergen: 'milk', role: 'butter in baking', match: /butter|ghee/, when: BAKED, swaps: [{ use: 'coconut oil', how: '3/4 of the butter weight. Use it solid where the recipe creams or cuts in the butter.' }] },
  { id: 'milk-butter', allergen: 'milk', role: 'butter as cooking fat', match: /butter|ghee/, swaps: [{ use: 'olive oil', how: '3/4 of the butter amount.' }] },
  { id: 'milk-cream', allergen: 'milk', role: 'cream for body', match: /cream|creme/, swaps: [{ use: 'full-fat coconut milk', how: 'Same amount. Adds coconut flavor and does not whip like cream.' }] },
  { id: 'milk-yogurt', allergen: 'milk', role: 'yogurt or buttermilk (acid)', match: /yog|yoghurt|buttermilk|kefir/, swaps: [{ use: 'coconut milk with lemon juice', how: '1 cup coconut milk with 1 tbsp lemon juice, rested 5 minutes. Thinner than yogurt.' }] },
  { id: 'milk-liquid', allergen: 'milk', role: 'milk as liquid', match: /\bmilk\b/, swaps: [{ use: 'rice milk', how: 'Same amount. Thinner and sweeter.' }, { use: 'oat milk', how: 'Same amount. Closest to milk in sauces and baking.' }, { use: 'soy milk', how: 'Same amount.' }] },
  // wheat / gluten
  ...(['wheat', 'gluten'] as const).flatMap((a): Rule[] => [
    { id: `${a}-yeast`, allergen: a, role: 'structure in yeast dough', match: /flour|wheat|bread|dough|starter/, when: /\byeast\b|sourdough|knead/, swaps: [], none: 'Yeast dough depends on gluten. Use a recipe written for gluten-free flour instead.' },
    { id: `${a}-soysauce`, allergen: a, role: 'seasoning', match: /soy sauce|soya sauce|shoyu/, swaps: [{ use: 'coconut aminos', how: 'Same amount. Sweeter and less salty.' }] },
    { id: `${a}-thicken`, allergen: a, role: 'thickener', match: /flour|roux/, when: /thicken|roux|gravy|bechamel|sauce|stew|soup/, swaps: [{ use: 'cornstarch', how: 'Half the flour amount, mixed with cold water and added at the end.' }] },
    { id: `${a}-coat`, allergen: a, role: 'coating', match: /flour|breadcrumb|bread crumb|panko|breaded/, when: /coat|dredge|dip|dust|bread/, swaps: [{ use: 'cornmeal', how: 'Same amount. Crunchier.' }, { use: 'rice flour', how: 'Same amount, for a thin crisp coat.' }] },
    { id: `${a}-pasta`, allergen: a, role: 'pasta or noodles', match: /pasta|spaghetti|penne|fusilli|macaroni|linguine|fettuccine|noodle|vermicelli|ramen|udon/, swaps: [{ use: 'rice noodles', how: 'Same weight. Shorter cooking time.' }] },
    { id: `${a}-bread`, allergen: a, role: 'served alongside', match: /bread|toast|naan|pita|baguette|bun|wrap|tortilla/, swaps: [{ use: 'corn tortillas', how: 'Serve in place of the bread. Read the label.' }, { use: 'rice', how: 'Serve in place of the bread.' }] },
    { id: `${a}-bake`, allergen: a, role: 'flour in baking', match: /flour|wheat|cake|cookie|biscuit|pastry|pancake|crepe/, swaps: [], none: 'No single flour replaces wheat one for one in baking. A labeled gluten-free blend may work, but it can still contain wheat starch.' },
  ]),
  // soy
  { id: 'soy-sauce', allergen: 'soy', role: 'seasoning', match: /soy sauce|soya sauce|shoyu|tamari|teriyaki/, swaps: [{ use: 'coconut aminos', how: 'Same amount. Sweeter and less salty.' }] },
  { id: 'soy-tofu', allergen: 'soy', role: 'protein', match: /tofu|tempeh|edamame/, swaps: [{ use: 'chicken breast', how: 'Same weight, cooked through.' }, { use: 'chickpeas', how: 'Same weight, cooked.' }] },
  { id: 'soy-oil', allergen: 'soy', role: 'cooking oil', match: /oil|shortening/, swaps: [{ use: 'olive oil', how: 'Same amount.' }, { use: 'sunflower oil', how: 'Same amount, for high heat.' }] },
  // nuts and peanut
  { id: 'nut-structure', allergen: 'treenut', role: 'main ingredient or flour', match: /almond|nut|hazelnut/, when: /almond (?:flour|meal)|ground almonds|marzipan|frangipane|tarta de santiago/, swaps: [], none: 'Ground nuts make up the structure here. No reliable swap.' },
  { id: 'nut-pesto', allergen: 'treenut', role: 'pesto', match: /pesto/, swaps: [{ use: 'sunflower seeds blended with basil and olive oil', how: 'Same amount as the pesto. Read the seed label for shared lines.' }] },
  { id: 'nut-crunch', allergen: 'treenut', role: 'crunch or topping', match: NUTS, swaps: [{ use: 'toasted pumpkin seeds', how: 'Same amount. Seeds are often packed on lines shared with nuts: read the label.' }, { use: 'toasted sunflower seeds', how: 'Same amount. Same label warning.' }] },
  { id: 'peanut-butter', allergen: 'peanut', role: 'spread or sauce base', match: /peanut butter|peanut sauce|satay/, swaps: [{ use: 'sunflower seed butter', how: 'Same amount. Can turn green in baking with baking soda, which is harmless. Read the label.' }, { use: 'tahini', how: 'Same amount, plus a little honey. More bitter.' }] },
  { id: 'peanut-oil', allergen: 'peanut', role: 'cooking oil', match: /peanut oil|groundnut oil/, swaps: [{ use: 'sunflower oil', how: 'Same amount.' }] },
  { id: 'peanut-crunch', allergen: 'peanut', role: 'crunch or topping', match: /peanut|\bnuts?\b/, swaps: [{ use: 'toasted pumpkin seeds', how: 'Same amount. Read the label for shared lines.' }] },
  // sesame, fish, shellfish
  { id: 'sesame-oil', allergen: 'sesame', role: 'finishing oil', match: /sesame.*oil/, swaps: [{ use: 'olive oil', how: 'Same amount. The toasted flavor is lost.' }] },
  { id: 'tahini', allergen: 'sesame', role: 'paste', match: /tahin|tehina|hummus/, swaps: [{ use: 'sunflower seed butter', how: 'Same amount. Read the label.' }] },
  { id: 'sesame-seed', allergen: 'sesame', role: 'topping', match: /sesame/, swaps: [{ use: 'poppy seeds', how: 'Same amount.' }] },
  { id: 'fish-sauce', allergen: 'fish', role: 'salty seasoning', match: /fish sauce|worcester|worchester|anchov/, swaps: [{ use: 'coconut aminos', how: 'Same amount, plus a pinch of salt.' }, { use: 'soy sauce', how: 'Same amount.' }] },
  { id: 'fish-main', allergen: 'fish', role: 'main ingredient', match: /./, swaps: [], none: 'Fish is the main ingredient. Choose another recipe.' },
  { id: 'shell-main', allergen: 'shellfish', role: 'main ingredient', match: /./, swaps: [{ use: 'chicken breast', how: 'Same weight, in bite-size pieces, cooked through. Changes the dish.' }] },
  // spinach (chard and beet greens are close relatives, so they are not offered)
  { id: 'spinach-cooked', allergen: 'spinach', role: 'leafy green', match: /spinach/, swaps: [{ use: 'kale', how: 'Same amount, stems removed. Cook 5 minutes longer.' }] },
  // raw onion / garlic
  { id: 'onion-powder', allergen: 'rawonion', role: 'dried onion', match: /powder|salt/, swaps: [], none: 'Dried onion has no direct replacement. Leave it out and season with cumin or paprika.' },
  { id: 'onion-garnish', allergen: 'rawonion', role: 'raw garnish', match: /chive|scallion|green|spring|welsh/, swaps: [{ use: 'chopped parsley', how: 'Same amount, for color and freshness.' }] },
  { id: 'onion-raw', allergen: 'rawonion', role: 'raw onion', match: /./, swaps: [{ use: 'finely sliced fennel', how: 'Same amount, for crunch.' }, { use: 'diced celery', how: 'Same amount, for crunch.' }] },
  { id: 'garlic-raw', allergen: 'rawgarlic', role: 'garlic', match: /./, swaps: [{ use: 'lemon zest and black pepper', how: 'To taste. Adds sharpness, not garlic flavor.' }, { use: 'grated ginger', how: 'Half the garlic amount, in Asian-style dishes.' }] },
];

/** True only if the substitute comes back NO MATCH FOUND for everything selected. */
export function swapClears(use: string, sel: Selection): boolean {
  const line = scanLine(use, 'ingredients');
  const recipe = { title: '', description: '', ingredients: [{ name: null, items: [use] }], directions: [], notes: [] };
  // Unknown words in our own curated text would be a bug, not a pass.
  return evaluate(line, sel, [recipe]).status === 'NO MATCH FOUND';
}

export interface SwapAdvice { trigger: Trigger; allergen: Allergen; role: string; swaps: Swap[]; message: string | null }

export function adviseSwaps(r: Recipe, triggers: Trigger[], sel: Selection): SwapAdvice[] {
  const body = fold([r.title, ...r.tags, ...r.ingredients.flatMap((g) => g.items), ...r.directions].join('\n'));
  const out: SwapAdvice[] = [];
  const seen = new Set<string>();
  for (const t of triggers) {
    if (t.status !== 'CONTAINS') continue;
    for (const a of t.allergens) {
      if (!sel.allergens.includes(a)) continue;
      const text = fold(t.text);
      const k = `${a}:${text}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const rule = RULES.find((x) => x.allergen === a && x.match.test(text) && (!x.when || x.when.test(body)));
      if (!rule) { out.push({ trigger: t, allergen: a, role: 'unknown', swaps: [], message: 'No reliable swap on file for this ingredient.' }); continue; }
      const swaps = rule.swaps.filter((s) => swapClears(s.use, sel));
      out.push({ trigger: t, allergen: a, role: rule.role, swaps, message: swaps.length ? null : rule.none ?? 'Every known swap conflicts with something else you selected.' });
    }
  }
  return out;
}

/** A recipe qualifies for "show recipes with swaps" only if every CONTAINS has a swap and nothing else is in the way. */
export function swappable(r: Recipe, triggers: Trigger[], sel: Selection): boolean {
  if (triggers.some((t) => t.status === 'UNVERIFIED' || t.status === 'CHECK LABEL')) return false;
  const custom = triggers.some((t) => t.status === 'CONTAINS' && !t.allergens.some((a) => sel.allergens.includes(a)));
  if (custom) return false;
  const inherited = triggers.some((t) => t.status === 'CONTAINS' && t.via);
  if (inherited) return false;
  const advice = adviseSwaps(r, triggers, sel);
  return advice.length > 0 && advice.every((x) => x.swaps.length > 0);
}

export type { CustomTerm };

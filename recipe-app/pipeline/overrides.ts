import type { Kind } from '../src/core/types.ts';

/** Tags in the source data misfile these. Reviewed by hand. */
const byKind: Partial<Record<Kind, string>> = {
  meal: 'guobaorou hoisin-pork-belly bolognese-sauce ragu-napoletano okroshka spatchcock-chicken aussie-snags',
  breakfast: 'oats oatmeal-pancakes banana-pancakes basic-waffles cinnamon-waffles danish-pancake french-crepes oaty-pancakes pancake torrijas two-ingredient-pancakes hangover-eggs kaiserschmarrn omelet eggs risengroed',
  side: 'garlic-toast refried-beans peat-carrot-salad lemon-juice-salad',
  snack: 'kettlecorn chicharrones spiced-cantaloupe',
  dessert: 'crostata butter-biscuits grostoli',
  condiment: 'salsa cream-cheese lemon-juice-salad-dressing dulce-de-leche liverpate fajita-seasoning',
  component: 'cheese ricotta ricotta-lasagna-filling greek-yogurt yogurt croutons pasta southern-biscuits pumpkin-flatbread cooked-chickpeas shortcrust-pastry taco-meat',
};
export const KIND_OVERRIDES: Record<string, Kind> = Object.fromEntries(
  Object.entries(byKind).flatMap(([k, ids]) => ids.split(' ').map((id) => [id, k as Kind])),
);

/** Text credited to a commercial publisher. The uploader's license claim does not cover someone else's writing. */
export const EXCLUDED: Record<string, string> = {
  'yorkshire-puddings': 'source says "Originally published on Good Food" (BBC)',
  couscous: 'source says original recipe is from 196flavors.com',
  'kettle-chips': 'source says original recipe is from ethanchlebowski.com',
};
/** Credited as adapted from a video or show. Kept, but listed in the report for a decision. */
export const ADAPTED = ['tuscan-style-pork-roast', 'beef-tips', 'gumbo-shrimp-and-sausage', 'shrimp-and-grits'];

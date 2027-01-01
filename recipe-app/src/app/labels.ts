import type { Diet } from '../core/diets.ts';
import type { Allergen, Status } from '../core/types.ts';

export const ALLERGEN_LABEL: Record<Allergen, string> = {
  milk: 'Milk', egg: 'Egg', fish: 'Fish', shellfish: 'Shellfish', peanut: 'Peanut', treenut: 'Tree nuts', wheat: 'Wheat', soy: 'Soy', sesame: 'Sesame', gluten: 'Gluten',
  spinach: 'Spinach', rawonion: 'Uncooked onion', rawgarlic: 'Uncooked garlic',
};
export const ALLERGEN_HINT: Partial<Record<Allergen, string>> = {
  shellfish: 'Shrimp, crab, lobster. Not clams, mussels or squid: add those as custom terms.',
  peanut: 'Includes peanut butter and peanut oil.',
  treenut: 'Does not include coconut.',
  gluten: 'Wheat, barley, rye and malt. Oats need a label check.',
  rawonion: 'Also spring onion, shallot, leek, chives and onion powder. Shown only if the directions clearly cook it.',
  rawgarlic: 'Also garlic powder. Shown only if the directions clearly cook it.',
};
export const STATUS_STYLE: Record<Status, string> = {
  CONTAINS: 'bg-stopbg text-stop', 'CHECK LABEL': 'bg-warnbg text-warn', UNVERIFIED: 'bg-askbg text-ask', 'NO MATCH FOUND': 'bg-panel text-ink',
};
export const STATUS_HELP: Record<Status, string> = {
  CONTAINS: 'The recipe text names something you selected.',
  'CHECK LABEL': 'It uses a packaged or mixed product that may contain something you selected.',
  UNVERIFIED: 'Something in the text could not be identified, so this recipe could not be checked fully.',
  'NO MATCH FOUND': 'Nothing you selected was found in the text. That is not a guarantee.',
};
export const LABEL_WARNING = 'Read every product label. This app only reads recipe text. It cannot detect cross-contamination.';
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ');
export const time = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${Math.round(m / 144) / 10} days`);

export const DIET_LABEL: Record<Diet, string> = {
  vegetarian: 'Vegetarian', vegan: 'Vegan', lowcal: 'Low calorie', lowcarb: 'Low carb', keto: 'Keto', protein: 'High protein', mediterranean: 'Mediterranean',
  histamine: 'Low histamine', pescatarian: 'Pescatarian', nogluten: 'No gluten found', nodairy: 'No dairy found',
};
export const DIET_NOTE: Record<Diet, string> = {
  vegetarian: 'No meat, fish or gelatin listed. Some cheeses are made with animal rennet, so read the label.',
  vegan: 'No meat, fish, dairy, egg, honey or gelatin listed. Fresh pasta can contain egg, so read the label.',
  pescatarian: 'No meat, poultry or gelatin listed. Fish and seafood are allowed.',
  mediterranean: 'Olive oil with vegetables, beans, whole grains, nuts or fish. No red or processed meat, butter, cream or sweets. There is no single official definition.',
  lowcarb: 'No grains, potatoes, beans or sugar beyond about a tablespoon per recipe. This goes by ingredients, not by grams. If you set a carb limit and the recipe has an estimate, your limit decides.',
  keto: 'No grains, potatoes, beans, sugar or sweet fruit. This goes by ingredients, not by grams, so count your own carbs.',
  lowcal: 'Only recipes with a calorie estimate can appear. Most have none.',
  protein: 'Only recipes with a protein estimate can appear. Most have none.',
  histamine: 'Leaves out aged, cured, smoked and fermented foods, fish, alcohol, vinegar, citrus, tomato, spinach, beans, chocolate and others often listed. Published lists disagree and tolerance is personal. Freshness also matters, and the app cannot check it.',
  nogluten: 'No wheat, barley or rye found, and nothing that needs a label check, such as oats. Cross-contamination cannot be detected.',
  nodairy: 'No milk product found, and nothing that needs a label check. Cross-contamination cannot be detected.',
};

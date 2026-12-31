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

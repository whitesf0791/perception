export const ALLERGENS = [
  'milk', 'egg', 'fish', 'shellfish', 'peanut', 'treenut', 'wheat', 'soy', 'sesame', 'gluten',
  'spinach', 'rawonion', 'rawgarlic',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export type Status = 'CONTAINS' | 'CHECK LABEL' | 'UNVERIFIED' | 'NO MATCH FOUND';

export type Field = 'title' | 'description' | 'ingredients' | 'directions' | 'notes' | 'added';

export interface IngredientGroup { name: string | null; items: string[] }

export type Kind = 'meal' | 'breakfast' | 'side' | 'snack' | 'dessert' | 'drink' | 'condiment' | 'component';

export interface Nutrition { kcal: number; carbs: number; fiber: number; protein: number }

export interface NutritionResult {
  perServing: Nutrition | null;
  confidence: 'high' | 'medium' | 'low' | null;
  /** Why no estimate is given, or what weakens it. */
  reasons: string[];
}

export interface FoodLite { id: number; d: string; kcal: number; carbs: number; fiber: number | null; protein: number }

/** What the user filled in for one recipe. Keys of `lines` are positions in the flattened ingredient list. */
export interface NutritionEntry {
  recipeId: string;
  servings: number | null;
  lines: Record<number, 'skip' | { food: FoodLite; grams: number }>;
  extra: { food: FoodLite; grams: number }[];
  /** The user confirms that nothing else in the directions or linked recipes needs counting. */
  complete: boolean;
}

export interface LineResult { index: number; text: string; state: 'counted' | 'ignored' | 'problem' | 'user'; grams: number | null; food: string | null; reason: string | null }

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Slot = (typeof SLOTS)[number];
/** One recipe on one day. `date` is a local calendar date, YYYY-MM-DD. `times` scales the whole recipe. */
export interface PlanEntry { id: string; date: string; slot: Slot; recipeId: string; times: number }

export interface RecipeSource {
  repo: string; url: string; license: string; author: string; commit: string;
}

/** What this app adds to a recipe. Not the author's words, always shown as such. */
export interface Added {
  description: string | null;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  cuisines: string[];
  /** Used in the directions but missing from the author's list, or part of serving the dish. */
  ingredients: string[];
  amounts: string[];
  steps: string[];
  tips: string[];
  corrections: string[];
}

/** A photo from Wikimedia Commons, used where the source has none. `page` is the file page that states the license. */
export interface PhotoEntry { title: string; download: string; page: string; author: string; license: string; licenseUrl: string; sha256: string }

export interface Recipe {
  id: string;
  title: string;
  description: string;
  tags: string[];
  kind: Kind;
  cuisines: string[];
  meals: string[];
  prepMinutes: number | null;
  cookMinutes: number | null;
  servings: { min: number; max: number } | null;
  servingsRaw: string | null;
  ingredients: IngredientGroup[];
  directions: string[];
  notes: string[];
  /** Ids of recipes linked from ingredients or directions. Their allergens are inherited. */
  links: string[];
  image: string | null;
  source: RecipeSource;
  nutrition?: NutritionResult;
  added?: Added;
}

/** Source of the recipes in data/originals.md. */
export const ORIGINAL = { repo: 'Plain Recipes', license: 'CC0 1.0 (public domain)', author: 'AI, for this app' } as const;

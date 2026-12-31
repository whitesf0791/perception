export const ALLERGENS = [
  'milk', 'egg', 'fish', 'shellfish', 'peanut', 'treenut', 'wheat', 'soy', 'sesame', 'gluten',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export type Status = 'CONTAINS' | 'CHECK LABEL' | 'UNVERIFIED' | 'NO MATCH FOUND';

export type Field = 'title' | 'description' | 'ingredients' | 'directions' | 'notes';

export interface IngredientGroup { name: string | null; items: string[] }

export type Kind = 'meal' | 'breakfast' | 'side' | 'snack' | 'dessert' | 'drink' | 'condiment' | 'component';

export interface Nutrition { kcal: number; carbs: number; fiber: number; protein: number }

export interface NutritionResult {
  perServing: Nutrition | null;
  confidence: 'high' | 'medium' | 'low' | null;
  /** Why no estimate is given, or what weakens it. */
  reasons: string[];
}

export interface RecipeSource {
  repo: string; url: string; license: string; author: string; commit: string;
}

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
}

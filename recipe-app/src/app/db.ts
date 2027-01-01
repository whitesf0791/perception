import Dexie, { type EntityTable } from 'dexie';
import type { NutritionEntry, PlanEntry, Recipe } from '../core/types.ts';
import type { Settings } from '../core/filter.ts';

export interface SavedSettings extends Settings { key: 'main'; onboarded: boolean; lastExport: string | null; exportMark: string | null; remindAfter: string | null }
export interface Favorite { id: string; addedAt: string }

/** An item the user typed into the shopping list. */
export interface Extra { id: string; text: string; done: boolean }
/** One bought recipe line. The id is ShoppingLine.id. */
export interface Got { id: string }

export const db = new Dexie('plain-recipes') as Dexie & {
  settings: EntityTable<SavedSettings, 'key'>;
  favorites: EntityTable<Favorite, 'id'>;
  recipes: EntityTable<Recipe, 'id'>;
  nutrition: EntityTable<NutritionEntry, 'recipeId'>;
  plan: EntityTable<PlanEntry, 'id'>;
  got: EntityTable<Got, 'id'>;
  extras: EntityTable<Extra, 'id'>;
};
db.version(1).stores({ settings: 'key', favorites: 'id', recipes: 'id', nutrition: 'recipeId' });
// Adds tables only. Data saved by version 1 stays as it is.
db.version(2).stores({ plan: 'id, date, recipeId', got: 'id', extras: 'id' });

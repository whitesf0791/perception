import Dexie, { type EntityTable } from 'dexie';
import type { NutritionEntry, Recipe } from '../core/types.ts';
import type { Settings } from '../core/filter.ts';

export interface SavedSettings extends Settings { key: 'main'; onboarded: boolean; lastExport: string | null }
export interface Favorite { id: string; addedAt: string }

export const db = new Dexie('plain-recipes') as Dexie & {
  settings: EntityTable<SavedSettings, 'key'>;
  favorites: EntityTable<Favorite, 'id'>;
  recipes: EntityTable<Recipe, 'id'>;
  nutrition: EntityTable<NutritionEntry, 'recipeId'>;
};
db.version(1).stores({ settings: 'key', favorites: 'id', recipes: 'id', nutrition: 'recipeId' });

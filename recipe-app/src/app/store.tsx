import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import baseJson from '../../data/recipes.json';
import foodsJson from '../../data/foods.json';
import type { Trigger } from '../core/allergens.ts';
import { allowed, DEFAULT_SETTINGS, judgeAll, type Judged } from '../core/filter.ts';
import { estimate, reviveFoods, type FoodsJson } from '../core/nutrition.ts';
import type { NutritionEntry, Recipe } from '../core/types.ts';
import { db, type SavedSettings } from './db.ts';

const BASE = baseJson as unknown as Recipe[];
export const FOODS = reviveFoods(foodsJson as unknown as FoodsJson);
const baseTriggers = new Map<string, Trigger[]>();

export const INITIAL: SavedSettings = { ...DEFAULT_SETTINGS, key: 'main', onboarded: false, lastExport: null, exportMark: null, remindAfter: null };

interface Store {
  settings: SavedSettings;
  /** Every recipe with its verdict. Lists must use `visible` instead. */
  all: Judged[];
  /** The only list screens may show: the allergy filter has already been applied. */
  visible: Judged[];
  byId: Map<string, Judged>;
  favorites: Set<string>;
  entries: Map<string, NutritionEntry>;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export function StoreProvider({ children, loading, failed }: { children: ReactNode; loading: ReactNode; failed: (e: string) => ReactNode }) {
  const data = useLiveQuery(async () => {
    try {
      const [settings, favs, mine, nutrition] = await Promise.all([db.settings.get('main'), db.favorites.toArray(), db.recipes.toArray(), db.nutrition.toArray()]);
      return { settings: { ...INITIAL, ...settings }, favs, mine, nutrition };
    } catch (e) { return { error: String((e as Error).message ?? e) }; }
  });
  const ok = data && !('error' in data) ? data : null;

  const entries = useMemo(() => new Map((ok?.nutrition ?? []).map((n) => [n.recipeId, n])), [ok?.nutrition]);
  const recipes = useMemo(() => {
    if (!ok) return [];
    return [...BASE, ...ok.mine].map((r) => {
      const e = entries.get(r.id);
      if (!e && r.nutrition) return r;
      const { lines: _, ...nutrition } = estimate(r, FOODS, e);
      return { ...r, nutrition };
    });
  }, [ok?.mine, entries]);
  const selKey = JSON.stringify([ok?.settings.allergens, ok?.settings.custom]);
  const all = useMemo(() => {
    if (!ok) return [];
    // User recipes can change, so only the bundled ones keep their scan between renders.
    const cache = new Map(baseTriggers);
    const out = judgeAll(recipes, { allergens: ok.settings.allergens, custom: ok.settings.custom }, cache);
    for (const r of BASE) if (!baseTriggers.has(r.id)) baseTriggers.set(r.id, cache.get(r.id)!);
    return out.sort((a, b) => a.recipe.title.localeCompare(b.recipe.title));
  }, [recipes, selKey]);
  const store = useMemo<Store | null>(() => ok && {
    settings: ok.settings, all, visible: all.filter((j) => allowed(j, ok.settings)), byId: new Map(all.map((j) => [j.recipe.id, j])),
    favorites: new Set(ok.favs.map((f) => f.id)), entries,
  }, [ok, all, entries]);

  if (data && 'error' in data) return <>{failed(data.error!)}</>;
  // Nothing is listed until the saved allergy settings are known.
  if (!store) return <>{loading}</>;
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** Lists must be changed with a function, which sees the stored value. Two quick taps would otherwise overwrite each other. */
export async function saveSettings(patch: Partial<Omit<SavedSettings, 'allergens' | 'custom'>> | ((cur: SavedSettings) => Partial<SavedSettings>)) {
  await db.transaction('rw', db.settings, async () => {
    const cur = (await db.settings.get('main')) ?? INITIAL;
    await db.settings.put({ ...cur, ...(typeof patch === 'function' ? patch(cur) : patch), key: 'main' });
  });
}
export async function toggleFavorite(id: string) {
  if (await db.favorites.get(id)) await db.favorites.delete(id);
  else await db.favorites.put({ id, addedAt: new Date().toISOString() });
}

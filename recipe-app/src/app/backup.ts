import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { backupDue, fingerprint } from '../core/reminder.ts';
import { ALLERGENS, SLOTS, type NutritionEntry, type PlanEntry, type Recipe } from '../core/types.ts';
import { db, type Extra, type Favorite, type Got, type SavedSettings } from './db.ts';

export interface Backup { app: 'plain-recipes'; version: 1 | 2; exportedAt: string; settings: SavedSettings | null; favorites: Favorite[]; recipes: Recipe[]; nutrition: NutritionEntry[]; plan?: PlanEntry[]; got?: Got[]; extras?: Extra[] }

export async function readAll(): Promise<Backup> {
  const [settings, favorites, recipes, nutrition, plan, got, extras] = await Promise.all([db.settings.get('main'), db.favorites.toArray(), db.recipes.toArray(), db.nutrition.toArray(), db.plan.toArray(), db.got.toArray(), db.extras.toArray()]);
  return { app: 'plain-recipes', version: 2, exportedAt: new Date().toISOString(), settings: settings ?? null, favorites, recipes, nutrition, plan, got, extras };
}

/** Covers what would hurt to lose. Ticks and typed shopping items come and go, so they never cause a reminder. */
const markOf = ({ settings: s, favorites, recipes, nutrition, plan }: Backup) =>
  fingerprint([s && [s.allergens, s.custom, s.showContains, s.showCheckLabel, s.showUnverified, s.showSwaps, s.maxCarbs, s.minProtein, s.maxKcal ?? null], favorites.map((f) => f.id), recipes, nutrition, plan ?? []]);

/** Null while loading or when no reminder is due. */
export const useBackupDue = () => useLiveQuery(async () => {
  const b = await readAll(), s = b.settings;
  const n = { favorites: b.favorites.length, recipes: b.recipes.length, planned: b.plan!.length };
  const why = backupDue({ ...n, lastExport: s?.lastExport ?? null, exportMark: s?.exportMark ?? null, remindAfter: s?.remindAfter ?? null, mark: markOf(b) }, Date.now());
  return why && { why, ...n, lastExport: s?.lastExport ?? null };
}) ?? null;

export async function exportBackup(): Promise<void> {
  const all = await readAll(), text = JSON.stringify(all, null, 1);
  const name = `plain-recipes-${new Date().toLocaleDateString('sv')}.json`;
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri] });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }
  await db.settings.update('main', { lastExport: new Date().toISOString(), exportMark: markOf(all), remindAfter: null });
}

const obj = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x);
const strs = (x: unknown): x is string[] => Array.isArray(x) && x.every((y) => typeof y === 'string');
const numOrNull = (x: unknown) => x === null || (typeof x === 'number' && Number.isFinite(x) && x >= 0);

const settingsOk = (s: unknown) =>
  obj(s) && s.key === 'main' && strs(s.allergens) && s.allergens.every((a) => (ALLERGENS as readonly string[]).includes(a)) &&
  Array.isArray(s.custom) && s.custom.every((c: unknown) => obj(c) && typeof c.name === 'string' && strs(c.synonyms)) &&
  ['showContains', 'showCheckLabel', 'showUnverified', 'showSwaps', 'onboarded'].every((k) => typeof s[k] === 'boolean') && numOrNull(s.maxCarbs) && numOrNull(s.minProtein) &&
  // Files from before version 1.4 have no calorie limit.
  (s.maxKcal === undefined || numOrNull(s.maxKcal));
const recipeOk = (r: unknown) =>
  obj(r) && typeof r.id === 'string' && r.id.startsWith('u-') && typeof r.title === 'string' && typeof r.description === 'string' && typeof r.kind === 'string' &&
  strs(r.tags) && strs(r.cuisines) && strs(r.meals) && strs(r.directions) && strs(r.notes) && strs(r.links) && numOrNull(r.prepMinutes) && numOrNull(r.cookMinutes) &&
  (r.servings === null || (obj(r.servings) && r.servings.min > 0 && r.servings.max >= r.servings.min)) && obj(r.source) &&
  Array.isArray(r.ingredients) && r.ingredients.every((g: unknown) => obj(g) && strs(g.items) && (g.name === null || typeof g.name === 'string'));
const foodOk = (f: unknown) => obj(f) && typeof f.d === 'string' && ['kcal', 'carbs', 'protein'].every((k) => Number.isFinite(f[k])) && numOrNull(f.fiber);
const lineOk = (l: unknown) => l === 'skip' || (obj(l) && foodOk(l.food) && Number.isFinite(l.grams) && l.grams >= 0);
const nutritionOk = (n: unknown) =>
  obj(n) && typeof n.recipeId === 'string' && numOrNull(n.servings) && obj(n.lines) && Object.values(n.lines).every(lineOk) && Array.isArray(n.extra) && n.extra.every((x: unknown) => x !== 'skip' && lineOk(x)) && typeof n.complete === 'boolean';

const planOk = (e: unknown) =>
  obj(e) && typeof e.id === 'string' && typeof e.recipeId === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.date) && (SLOTS as readonly string[]).includes(e.slot) && typeof e.times === 'number' && e.times > 0 && e.times <= 20;

/** Rejects the whole file if any part is wrong: a half-read allergy list would be worse than none. */
export function parseBackup(text: string): Backup {
  let b: unknown;
  try { b = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!obj(b) || b.app !== 'plain-recipes') throw new Error('This is not a Plain Recipes backup.');
  if (b.version !== 1 && b.version !== 2) throw new Error(`Backup version ${b.version} is not supported by this app version.`);
  if (b.settings !== null && !settingsOk(b.settings)) throw new Error('The allergy settings in this file are damaged. Nothing was imported.');
  if (!Array.isArray(b.favorites) || !b.favorites.every((f: unknown) => obj(f) && typeof f.id === 'string')) throw new Error('The favorites in this file are damaged. Nothing was imported.');
  if (!Array.isArray(b.recipes) || !b.recipes.every(recipeOk)) throw new Error('A recipe in this file is damaged. Nothing was imported.');
  if (!Array.isArray(b.nutrition) || !b.nutrition.every(nutritionOk)) throw new Error('The nutrition entries in this file are damaged. Nothing was imported.');
  if (b.version === 2) {
    if (!Array.isArray(b.plan) || !b.plan.every(planOk)) throw new Error('The meal plan in this file is damaged. Nothing was imported.');
    if (!Array.isArray(b.got) || !b.got.every((g: unknown) => obj(g) && typeof g.id === 'string') || !Array.isArray(b.extras) || !b.extras.every((x: unknown) => obj(x) && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.done === 'boolean')) throw new Error('The shopping list in this file is damaged. Nothing was imported.');
  }
  return b as unknown as Backup;
}

export async function restore(b: Backup): Promise<void> {
  await db.transaction('rw', [db.settings, db.favorites, db.recipes, db.nutrition, db.plan, db.got, db.extras], async () => {
    // A backup without settings leaves the current allergy selection alone.
    await Promise.all([db.favorites.clear(), db.recipes.clear(), db.nutrition.clear()]);
    await Promise.all([db.favorites.bulkPut(b.favorites), db.recipes.bulkPut(b.recipes), db.nutrition.bulkPut(b.nutrition)]);
    // Files from app version 1.0 have no plan. They leave the current one alone.
    if (b.plan) {
      await Promise.all([db.plan.clear(), db.got.clear(), db.extras.clear()]);
      await Promise.all([db.plan.bulkPut(b.plan), db.got.bulkPut(b.got ?? []), db.extras.bulkPut(b.extras ?? [])]);
    }
    if (b.settings) await db.settings.put(b.settings);
    // The file that was just read is the newest backup.
    const exportedAt = Number.isNaN(Date.parse(b.exportedAt)) ? null : b.exportedAt;
    if (await db.settings.get('main')) await db.settings.update('main', { lastExport: exportedAt, exportMark: exportedAt && markOf(await readAll()), remindAfter: null });
  });
}

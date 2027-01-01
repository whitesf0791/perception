/** The single gate every list goes through: browse, search, favorites, planner and shopping list. */
import type { Kind, Recipe, Status } from './types.ts';
import { evaluate, scanWithLinks, type Selection, type Trigger } from './allergens.ts';
import { cuisineFits } from './cuisines.ts';
import { judgeDiet, type Diet, type Fit } from './diets.ts';
import { swappable } from './substitutions.ts';

export interface Settings extends Selection {
  showContains: boolean;
  showCheckLabel: boolean;
  showUnverified: boolean;
  showSwaps: boolean;
  /** Per meal, grams. Null means not set: there is no default target. */
  maxCarbs: number | null;
  minProtein: number | null;
  maxKcal: number | null;
}
export const DEFAULT_SETTINGS: Settings = {
  allergens: [], custom: [], showContains: false, showCheckLabel: false, showUnverified: false, showSwaps: false, maxCarbs: null, minProtein: null, maxKcal: null,
};

export interface Query {
  text: string;
  /** Any one of these is enough. See `cuisineFits`. */
  cuisines: string[]; meal: string | null; ingredient: string; maxMinutes: number | null;
  carbs: boolean; allKinds: boolean;
  /** All chosen styles must fit. */
  diets: Diet[];
  /** Also list recipes where a chosen style needs a check. */
  dietCheck: boolean;
}
export const EMPTY_QUERY: Query = { text: '', cuisines: [], meal: null, ingredient: '', maxMinutes: null, carbs: false, allKinds: false, diets: [], dietCheck: false };

export interface Judged { recipe: Recipe; status: Status; triggers: Trigger[]; swap: boolean;
  /** Everything the scan found, whatever is selected. */
  scan: Trigger[] }

export const MAIN_KINDS: ReadonlySet<Kind> = new Set<Kind>(['meal', 'breakfast', 'side']);

export function judgeAll(recipes: Recipe[], sel: Selection, cache?: Map<string, Trigger[]>): Judged[] {
  const byId = new Map(recipes.map((r) => [r.id, r]));
  return recipes.map((recipe) => {
    let all = cache?.get(recipe.id);
    if (!all) { all = scanWithLinks(recipe, byId); cache?.set(recipe.id, all); }
    // Custom terms are matched against linked recipes too.
    const chain: Recipe[] = [];
    const seen = new Set<string>();
    const queue = [recipe.id];
    while (queue.length) {
      const id = queue.shift()!;
      const r = byId.get(id);
      if (!r || seen.has(id)) continue;
      seen.add(id); chain.push(r); queue.push(...r.links);
    }
    const { status, triggers } = evaluate(all, sel, chain);
    return { recipe, status, triggers, scan: all, swap: status === 'CONTAINS' && swappable(recipe, triggers, sel) };
  });
}

export function allowed(j: Judged, s: Settings): boolean {
  if (!s.allergens.length && !s.custom.length) return true;
  switch (j.status) {
    case 'NO MATCH FOUND': return true;
    case 'CONTAINS': return s.showContains || (s.showSwaps && j.swap);
    case 'CHECK LABEL': return s.showCheckLabel;
    case 'UNVERIFIED': return s.showUnverified;
  }
}

/** Total time. The app's own estimate is used only when the source gives no time at all or only half of it. */
export function totalTime(r: Recipe): { minutes: number; estimated: boolean } | null {
  const a = r.added;
  if (a && a.prepMinutes !== null) return { minutes: (r.prepMinutes ?? a.prepMinutes) + (r.cookMinutes ?? a.cookMinutes ?? 0), estimated: true };
  if (r.prepMinutes === null && r.cookMinutes === null) return null;
  return { minutes: (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0), estimated: false };
}
export const cuisinesOf = (r: Recipe) => [...new Set([...r.cuisines, ...(r.added?.cuisines ?? [])])];

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matches(r: Recipe, q: Query, s: Settings): boolean {
  const text = norm(q.text.trim());
  if (!text && !q.allKinds && !MAIN_KINDS.has(r.kind)) return false;
  if (text) {
    const hay = norm([r.title, r.description, r.added?.description ?? '', ...r.tags, ...cuisinesOf(r), ...r.ingredients.flatMap((g) => g.items), ...(r.added?.ingredients ?? [])].join('\n'));
    if (!text.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  if (!cuisineFits(cuisinesOf(r), q.cuisines)) return false;
  if (q.meal && !(r.meals.includes(q.meal) || r.kind === q.meal)) return false;
  if (q.ingredient.trim()) {
    const ing = norm([...r.ingredients.flatMap((g) => g.items), ...(r.added?.ingredients ?? [])].join('\n'));
    if (!norm(q.ingredient).split(',').map((x) => x.trim()).filter(Boolean).every((w) => ing.includes(w))) return false;
  }
  if (q.maxMinutes !== null) { const t = totalTime(r); if (!t || t.minutes > q.maxMinutes) return false; }
  const n = r.nutrition?.perServing;
  if (q.carbs && s.maxCarbs !== null && (!n || n.carbs > s.maxCarbs)) return false;
  return true;
}

/** The weakest answer over the chosen styles. A style never overrides the allergy gate: callers pass recipes that already went through `allowed`. */
export function dietFit(j: Judged, diets: Diet[], s: Settings, byId: (id: string) => Recipe | undefined): Fit {
  let out: Fit = 'FITS';
  for (const d of diets) {
    const { fit } = judgeDiet(d, j.recipe, j.scan, byId, s);
    if (fit === 'NO') return 'NO';
    if (fit === 'CHECK') out = 'CHECK';
  }
  return out;
}

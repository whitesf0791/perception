import { useDeferredValue, useMemo, useState } from 'react';
import { EMPTY_QUERY, matches, type Query, cuisinesOf } from '../../core/filter.ts';
import { cap } from '../labels.ts';
import { useStore } from '../store.tsx';
import { RecipeList, Toggle } from '../ui.tsx';

export function Browse() {
  const { visible, all, settings } = useStore();
  const [q, setQ] = useState<Query>(EMPTY_QUERY);
  const [open, setOpen] = useState(false);
  const dq = useDeferredValue(q);
  const set = (p: Partial<Query>) => setQ((x) => ({ ...x, ...p }));
  const list = useMemo(() => visible.filter((j) => matches(j.recipe, dq, settings)), [visible, dq, settings]);
  const total = useMemo(() => all.filter((j) => matches(j.recipe, dq, settings)).length, [all, dq, settings]);
  const cuisines = useMemo(() => [...new Set(all.flatMap((j) => cuisinesOf(j.recipe)))].sort(), [all]);
  const active = [q.cuisine, q.meal, q.ingredient, q.maxMinutes, q.carbs, q.protein, q.allKinds].filter(Boolean).length;
  const hidden = total - list.length;
  const filtering = settings.allergens.length + settings.custom.length > 0;

  return (
    <>
      <div className="flex items-center justify-between gap-3"><h1 className="h1">Recipes</h1><a className="btn" href="#/add">Add recipe</a></div>
      <div className="mt-3 flex gap-2">
        <input id="search" type="search" className="field flex-1" placeholder="Search recipes" aria-label="Search recipes" value={q.text} onChange={(e) => set({ text: e.target.value })} />
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Filters{active ? ` (${active})` : ''}</button>
      </div>
      {open && (
        <div className="mt-3 grid gap-3 rounded-lg bg-panel p-4 sm:grid-cols-2">
          <label>Cuisine<select id="cuisine" className="field" value={q.cuisine ?? ''} onChange={(e) => set({ cuisine: e.target.value || null })}><option value="">Any</option>{cuisines.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></label>
          <label>Meal<select id="meal" className="field" value={q.meal ?? ''} onChange={(e) => set({ meal: e.target.value || null })}><option value="">Any</option>{['breakfast', 'lunch', 'dinner', 'side', 'meal'].map((m) => <option key={m} value={m}>{m === 'meal' ? 'Main dish' : cap(m)}</option>)}</select></label>
          <label>Uses ingredients<input id="ingredient" className="field" placeholder="chicken, rice" value={q.ingredient} onChange={(e) => set({ ingredient: e.target.value })} /></label>
          <label>Total time<select id="time" className="field" value={q.maxMinutes ?? ''} onChange={(e) => set({ maxMinutes: e.target.value ? +e.target.value : null })}><option value="">Any</option>{[15, 30, 45, 60, 120].map((m) => <option key={m} value={m}>Up to {m} min</option>)}</select></label>
          <div className="sm:col-span-2">
            {settings.maxCarbs !== null && <Toggle on={q.carbs} set={(v) => set({ carbs: v })} label={`At most ${settings.maxCarbs} g carbs per serving`} hint="Leaves out recipes without an estimate." />}
            {settings.minProtein !== null && <Toggle on={q.protein} set={(v) => set({ protein: v })} label={`At least ${settings.minProtein} g protein per serving`} hint="Leaves out recipes without an estimate." />}
            {settings.maxCarbs === null && settings.minProtein === null && <p className="text-dim">To filter by carbs or protein, set your own limits in <a className="text-beet underline" href="#/settings">Settings</a>.</p>}
            <Toggle on={q.allKinds} set={(v) => set({ allKinds: v })} label="Include desserts, drinks, sauces and breads" hint="Search always includes them." />
            {active > 0 && <button className="btn mt-2" onClick={() => setQ({ ...EMPTY_QUERY, text: q.text })}>Clear filters</button>}
          </div>
        </div>
      )}
      <p className="mt-3 text-dim" role="status">
        {list.length} {list.length === 1 ? 'recipe' : 'recipes'}
        {hidden > 0 && <>, {hidden} hidden by your <a className="text-beet underline" href="#/allergies">allergy filter</a></>}
        {!filtering && <>. <a className="text-beet underline" href="#/allergies">No allergy filter is on</a></>}
      </p>
      <RecipeList key={JSON.stringify(dq)} list={list} empty={hidden ? 'Every match is hidden by your allergy filter.' : 'No recipe matches. Try fewer filters.'} />
    </>
  );
}

export function Favorites() {
  const { visible, byId, favorites } = useStore();
  const list = visible.filter((j) => favorites.has(j.recipe.id));
  const hidden = [...favorites].filter((id) => byId.has(id)).length - list.length;
  return (
    <>
      <h1 className="h1">Favorites</h1>
      {hidden > 0 && <p className="mt-3 rounded-lg bg-warnbg p-3 text-warn">{hidden} {hidden === 1 ? 'favorite is' : 'favorites are'} hidden by your allergy filter.</p>}
      <RecipeList list={list} empty={hidden ? 'None of your favorites pass the filter.' : 'Open a recipe and choose Add to favorites.'} />
    </>
  );
}

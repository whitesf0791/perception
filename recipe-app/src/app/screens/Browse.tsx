import { useDeferredValue, useMemo, useState } from 'react';
import { DIETS, type Diet } from '../../core/diets.ts';
import { dietFit, EMPTY_QUERY, matches, type Judged, type Query, cuisinesOf } from '../../core/filter.ts';
import { cap, DIET_LABEL, DIET_NOTE } from '../labels.ts';
import { saveSettings, useStore } from '../store.tsx';
import { Limit, RecipeList, Toggle } from '../ui.tsx';

export function Browse() {
  const { visible, all, byId, settings } = useStore();
  const [q, setQ] = useState<Query>(EMPTY_QUERY);
  const [open, setOpen] = useState(false);
  const dq = useDeferredValue(q);
  const set = (p: Partial<Query>) => setQ((x) => ({ ...x, ...p }));
  const toggle = (d: Diet) => setQ((x) => ({ ...x, diets: x.diets.includes(d) ? x.diets.filter((y) => y !== d) : [...x.diets, d] }));
  const { list, total, unsure } = useMemo(() => {
    const shown = new Set(visible), list: Judged[] = [];
    let total = 0, unsure = 0;
    for (const j of all) {
      if (!matches(j.recipe, dq, settings)) continue;
      const fit = dietFit(j, dq.diets, settings, (id) => byId.get(id)?.recipe);
      if (fit === 'NO') continue;
      if (fit === 'CHECK') { if (shown.has(j)) unsure++; if (!dq.dietCheck) continue; }
      total++;
      if (shown.has(j)) list.push(j);
    }
    return { list, total, unsure };
  }, [visible, all, byId, dq, settings]);
  const needs = q.diets.filter((d) => (d === 'lowcal' && settings.maxKcal === null) || (d === 'protein' && settings.minProtein === null));
  const cuisines = useMemo(() => [...new Set(all.flatMap((j) => cuisinesOf(j.recipe)))].sort(), [all]);
  const active = [q.cuisine, q.meal, q.ingredient, q.maxMinutes, q.carbs, q.allKinds].filter(Boolean).length;
  const hidden = total - list.length;
  const filtering = settings.allergens.length + settings.custom.length > 0;

  return (
    <>
      <div className="flex items-center justify-between gap-3"><h1 className="h1">Recipes</h1><a className="btn" href="#/add">Add recipe</a></div>
      <div className="mt-3 flex gap-2">
        <input id="search" type="search" className="field flex-1" placeholder="Search recipes" aria-label="Search recipes" value={q.text} onChange={(e) => set({ text: e.target.value })} />
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Filters{active ? ` (${active})` : ''}</button>
      </div>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Dietary styles">
        {DIETS.map((d) => <button key={d} className={`btn shrink-0 whitespace-nowrap rounded-full ${q.diets.includes(d) ? 'btn-main' : ''}`} aria-pressed={q.diets.includes(d)} onClick={() => toggle(d)}>{DIET_LABEL[d]}</button>)}
      </div>
      {q.diets.length > 0 && (
        <div className="mt-2 rounded-lg bg-panel p-3">
          {(q.diets.includes('lowcal') || q.diets.includes('protein')) && (
            <div className="mb-3 grid grid-cols-2 gap-3">
              {q.diets.includes('lowcal') && <Limit id="diet-kcal" label="Most calories per serving" value={settings.maxKcal} save={(v) => void saveSettings({ maxKcal: v })} />}
              {q.diets.includes('protein') && <Limit id="diet-protein" label="Least protein per serving, g" value={settings.minProtein} save={(v) => void saveSettings({ minProtein: v })} />}
            </div>
          )}
          {needs.length > 0 && <p className="mb-2 font-medium text-warn">Enter your own number. The app has no default.</p>}
          <ul className="space-y-1 text-sm text-dim">{q.diets.map((d) => <li key={d}><strong className="text-ink">{DIET_LABEL[d]}.</strong> {DIET_NOTE[d]}</li>)}</ul>
          {(unsure > 0 || q.dietCheck) && <Toggle on={q.dietCheck} set={(v) => set({ dietCheck: v })} label={`Include ${unsure} that need checking`} hint="For example an optional ingredient, a choice, or no amount given. The recipe page says what to check." />}
          <button className="btn mt-1" onClick={() => set({ diets: [], dietCheck: false })}>Clear styles</button>
        </div>
      )}
      {open && (
        <div className="mt-3 grid gap-3 rounded-lg bg-panel p-4 sm:grid-cols-2">
          <label>Cuisine<select id="cuisine" className="field" value={q.cuisine ?? ''} onChange={(e) => set({ cuisine: e.target.value || null })}><option value="">Any</option>{cuisines.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></label>
          <label>Meal<select id="meal" className="field" value={q.meal ?? ''} onChange={(e) => set({ meal: e.target.value || null })}><option value="">Any</option>{['breakfast', 'lunch', 'dinner', 'side', 'meal'].map((m) => <option key={m} value={m}>{m === 'meal' ? 'Main dish' : cap(m)}</option>)}</select></label>
          <label>Uses ingredients<input id="ingredient" className="field" placeholder="chicken, rice" value={q.ingredient} onChange={(e) => set({ ingredient: e.target.value })} /></label>
          <label>Total time<select id="time" className="field" value={q.maxMinutes ?? ''} onChange={(e) => set({ maxMinutes: e.target.value ? +e.target.value : null })}><option value="">Any</option>{[15, 30, 45, 60, 120].map((m) => <option key={m} value={m}>Up to {m} min</option>)}</select></label>
          <div className="sm:col-span-2">
            {settings.maxCarbs !== null && <Toggle on={q.carbs} set={(v) => set({ carbs: v })} label={`At most ${settings.maxCarbs} g carbs per serving`} hint="Leaves out recipes without an estimate." />}
            {settings.maxCarbs === null && <p className="text-dim">To filter by grams of carbs, set your own limit in <a className="text-beet underline" href="#/settings">Settings</a>.</p>}
            <Toggle on={q.allKinds} set={(v) => set({ allKinds: v })} label="Include desserts, drinks, sauces and breads" hint="Search always includes them." />
            {active > 0 && <button className="btn mt-2" onClick={() => setQ({ ...EMPTY_QUERY, text: q.text, diets: q.diets, dietCheck: q.dietCheck })}>Clear filters</button>}
          </div>
        </div>
      )}
      <p className="mt-3 text-dim" role="status">
        {list.length} {list.length === 1 ? 'recipe' : 'recipes'}
        {hidden > 0 && <>, {hidden} hidden by your <a className="text-beet underline" href="#/allergies">allergy filter</a></>}
        {!filtering && <>. <a className="text-beet underline" href="#/allergies">No allergy filter is on</a></>}
      </p>
      <RecipeList key={JSON.stringify(dq)} list={list} empty={hidden ? 'Every match is hidden by your allergy filter.' : needs.length ? 'Enter a number above to see recipes.' : 'No recipe matches. Try fewer filters.'} />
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

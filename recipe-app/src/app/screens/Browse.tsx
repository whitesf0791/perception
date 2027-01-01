import { useDeferredValue, useMemo, useState } from 'react';
import { CUISINE_GROUPS } from '../../core/cuisines.ts';
import { DIETS } from '../../core/diets.ts';
import { dietFit, EMPTY_QUERY, matches, type Judged, type Query, cuisinesOf } from '../../core/filter.ts';
import { cap, DIET_LABEL, DIET_NOTE } from '../labels.ts';
import { saveSettings, useStore } from '../store.tsx';
import { Limit, RecipeList, Toggle } from '../ui.tsx';

const flip = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
const name = (c: string) => c.split('-').map(cap).join(' ');

function Chips<T extends string>({ label, items, on, toggle, clear }: { label: string; items: [T, string][]; on: T[]; toggle: (k: T) => void; clear: () => void }) {
  return (
    <div className="mt-3" role="group" aria-label={label}>
      <div className="flex min-h-8 items-center justify-between"><span className="text-sm font-semibold">{label}</span>{on.length > 0 && <button className="-my-2 min-h-11 px-2 text-sm font-medium text-beet underline" aria-label={`Clear ${label.toLowerCase()}`} onClick={clear}>Clear</button>}</div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {items.map(([k, l]) => <button key={k} className={`btn shrink-0 whitespace-nowrap rounded-full ${on.includes(k) ? 'btn-main' : ''}`} aria-pressed={on.includes(k)} onClick={() => toggle(k)}>{l}</button>)}
      </div>
    </div>
  );
}

export function Browse() {
  const { visible, all, byId, settings } = useStore();
  const [q, setQ] = useState<Query>(EMPTY_QUERY);
  const [open, setOpen] = useState(false);
  const dq = useDeferredValue(q);
  const set = (p: Partial<Query>) => setQ((x) => ({ ...x, ...p }));
  const { list, total, unsure, other } = useMemo(() => {
    const shown = new Set(visible), list: Judged[] = [];
    let total = 0, unsure = 0, other = 0;
    // Cuisines are small, so say when more sits behind the meals-only default.
    const wide = dq.cuisines.length > 0 && !dq.allKinds && { ...dq, allKinds: true };
    for (const j of all) {
      const main = matches(j.recipe, dq, settings);
      if (!main && !(wide && shown.has(j) && matches(j.recipe, wide, settings))) continue;
      const fit = dietFit(j, dq.diets, settings, (id) => byId.get(id)?.recipe);
      if (fit === 'NO') continue;
      if (!main) { if (fit === 'FITS' || dq.dietCheck) other++; continue; }
      if (fit === 'CHECK') { if (shown.has(j)) unsure++; if (!dq.dietCheck) continue; }
      total++;
      if (shown.has(j)) list.push(j);
    }
    return { list, total, unsure, other };
  }, [visible, all, byId, dq, settings]);
  const needs = q.diets.filter((d) => (d === 'lowcal' && settings.maxKcal === null) || (d === 'protein' && settings.minProtein === null));
  const cuisines = useMemo(() => [...new Set(all.flatMap((j) => cuisinesOf(j.recipe)))].sort(), [all]);
  const exact = q.cuisines.filter((c) => c.startsWith('='));
  const active = [exact.length, q.meal, q.ingredient, q.maxMinutes, q.carbs, q.allKinds].filter(Boolean).length;
  const hidden = total - list.length;
  const filtering = settings.allergens.length + settings.custom.length > 0;

  return (
    <>
      <div className="flex items-center justify-between gap-3"><h1 className="h1">Recipes</h1><a className="btn" href="#/add">Add recipe</a></div>
      <div className="mt-3 flex gap-2">
        <input id="search" type="search" className="field flex-1" placeholder="Search recipes" aria-label="Search recipes" value={q.text} onChange={(e) => set({ text: e.target.value })} />
        <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Filters{active ? ` (${active})` : ''}</button>
      </div>
      <Chips label="Cuisine" items={[...exact.map((c): [string, string] => [c, name(c.slice(1))]), ...CUISINE_GROUPS.map(([k, l]): [string, string] => [k, l])]} on={q.cuisines}
        toggle={(c) => setQ((x) => ({ ...x, cuisines: flip(x.cuisines, c) }))} clear={() => set({ cuisines: [] })} />
      <Chips label="Dietary style" items={DIETS.map((d) => [d, DIET_LABEL[d]])} on={q.diets} toggle={(d) => setQ((x) => ({ ...x, diets: flip(x.diets, d) }))} clear={() => set({ diets: [], dietCheck: false })} />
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
        </div>
      )}
      {open && (
        <div className="mt-3 grid gap-3 rounded-lg bg-panel p-4 sm:grid-cols-2">
          <label>Exact cuisine<select id="cuisine" className="field" value={exact[0]?.slice(1) ?? ''} onChange={(e) => set({ cuisines: e.target.value ? [`=${e.target.value}`] : [] })}><option value="">Any</option>{cuisines.map((c) => <option key={c} value={c}>{name(c)}</option>)}</select></label>
          <label>Meal<select id="meal" className="field" value={q.meal ?? ''} onChange={(e) => set({ meal: e.target.value || null })}><option value="">Any</option>{['breakfast', 'lunch', 'dinner', 'side', 'meal'].map((m) => <option key={m} value={m}>{m === 'meal' ? 'Main dish' : cap(m)}</option>)}</select></label>
          <label>Uses ingredients<input id="ingredient" className="field" placeholder="chicken, rice" value={q.ingredient} onChange={(e) => set({ ingredient: e.target.value })} /></label>
          <label>Total time<select id="time" className="field" value={q.maxMinutes ?? ''} onChange={(e) => set({ maxMinutes: e.target.value ? +e.target.value : null })}><option value="">Any</option>{[15, 30, 45, 60, 120].map((m) => <option key={m} value={m}>Up to {m} min</option>)}</select></label>
          <div className="sm:col-span-2">
            {settings.maxCarbs !== null && <Toggle on={q.carbs} set={(v) => set({ carbs: v })} label={`At most ${settings.maxCarbs} g carbs per serving`} hint="Leaves out recipes without an estimate." />}
            {settings.maxCarbs === null && <p className="text-dim">To filter by grams of carbs, set your own limit in <a className="text-beet underline" href="#/limits">your profile</a>.</p>}
            <Toggle on={q.allKinds} set={(v) => set({ allKinds: v })} label="Include desserts, drinks, sauces and breads" hint="Search always includes them." />
            {active > 0 && <button className="btn mt-2" onClick={() => setQ({ ...EMPTY_QUERY, text: q.text, cuisines: q.cuisines.filter((c) => !c.startsWith('=')), diets: q.diets, dietCheck: q.dietCheck })}>Clear filters</button>}
          </div>
        </div>
      )}
      <p className="mt-3 text-dim" role="status">
        {list.length} {list.length === 1 ? 'recipe' : 'recipes'}
        {hidden > 0 && <>, {hidden} hidden by your <a className="text-beet underline" href="#/allergies">allergy filter</a></>}
        {!filtering && <>. <a className="text-beet underline" href="#/allergies">No allergy filter is on</a></>}
      </p>
      {other > 0 && <button className="btn mt-2" onClick={() => set({ allKinds: true })}>Show {other} desserts, drinks and extras</button>}
      <RecipeList key={JSON.stringify(dq)} list={list} empty={hidden ? 'Every match is hidden by your allergy filter.' : needs.length ? 'Enter a number above to see recipes.' : 'No recipe matches. Try fewer filters.'} />
    </>
  );
}

export function Favorites() {
  const { visible, byId, favorites } = useStore();
  // A recipe whose star is removed here stays until the screen closes, so a wrong tap can be undone.
  const [opened] = useState(favorites);
  const list = visible.filter((j) => favorites.has(j.recipe.id) || opened.has(j.recipe.id));
  const hidden = [...favorites].filter((id) => byId.has(id)).length - visible.filter((j) => favorites.has(j.recipe.id)).length;
  return (
    <>
      <h1 className="h1">Favorites</h1>
      {hidden > 0 && <p className="mt-3 rounded-lg bg-warnbg p-3 text-warn">{hidden} {hidden === 1 ? 'favorite is' : 'favorites are'} hidden by your allergy filter.</p>}
      <RecipeList list={list} empty={hidden ? 'None of your favorites pass the filter.' : 'Tap the star on a recipe to keep it here.'} />
    </>
  );
}

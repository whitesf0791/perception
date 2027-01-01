import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CUISINE_GROUPS } from '../../core/cuisines.ts';
import { DIETS, type Diet } from '../../core/diets.ts';
import { cuisineHue, hueAt, type Hue } from '../../core/hue.ts';
import { dietFit, EMPTY_QUERY, matches, type Judged, type Query, cuisinesOf } from '../../core/filter.ts';
import { useBackupDue } from '../backup.ts';
import { snoozeUntil } from '../../core/reminder.ts';
import { cap, DIET_LABEL, DIET_NOTE } from '../labels.ts';
import { saveSettings, useStore } from '../store.tsx';
import { closeSheet, Icon, Limit, RecipeList, Sheet, Toggle } from '../ui.tsx';

const flip = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
const name = (c: string) => c.split('-').map(cap).join(' ');

const chipHue = (k: string): Hue => { const d = DIETS.indexOf(k as Diet); return d < 0 ? cuisineHue(k.replace('=', '')) : hueAt(d); };

const count = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : null);
function BackupCard() {
  const d = useBackupDue();
  if (!d) return null;
  const date = d.lastExport && new Date(d.lastExport).toLocaleDateString(), have = [count(d.favorites, 'favorite'), count(d.recipes, 'own recipe'), count(d.planned, 'planned meal')].filter(Boolean).join(', ');
  return (
    <section aria-label="Backup reminder" data-hue="blue" className="mt-3 rounded-2xl bg-pill p-4">
      <p className="text-lg font-semibold">Back up your data</p>
      <p>{d.why === 'never' ? `Only on this phone: ${have}.` : d.why === 'changed' ? `Your data has changed since the last backup on ${date}.` : `Your last backup was on ${date}.`}</p>
      <div className="mt-3 flex gap-3"><a className="btn btn-main" href="#/backup">Back up</a><button className="btn" onClick={() => void saveSettings({ remindAfter: snoozeUntil(Date.now()) })}>Not now</button></div>
    </section>
  );
}

const Chip = ({ on, label, hue, onClick }: { on: boolean; label: string; hue: Hue; onClick: () => void }) => <button className="chip" data-hue={hue} aria-pressed={on} onClick={onClick}>{on && <Icon name="check" className="size-4.5" />}{label}</button>;

function Chips<T extends string>({ label, items, on, toggle, clear }: { label: string; items: [T, string][]; on: T[]; toggle: (k: T) => void; clear: () => void }) {
  return (
    <div className="mb-5" role="group" aria-label={label}>
      <div className="mb-1 flex min-h-8 items-center justify-between"><span className="font-semibold">{label}</span>{on.length > 0 && <button className="-my-2 min-h-11 px-2 text-sm font-medium text-beet underline" aria-label={`Clear ${label.toLowerCase()}`} onClick={clear}>Clear</button>}</div>
      <div className="flex flex-wrap gap-2">{items.map(([k, l]) => <Chip key={k} hue={chipHue(k)} on={on.includes(k)} label={l} onClick={() => toggle(k)} />)}</div>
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
  // These two styles need the user's own number first.
  const noLimit = (d: Diet) => (d === 'lowcal' && settings.maxKcal === null) || (d === 'protein' && settings.minProtein === null);
  const needs = q.diets.filter(noLimit);
  const cuisines = useMemo(() => [...new Set(all.flatMap((j) => cuisinesOf(j.recipe)))].sort(), [all]);
  const exact = q.cuisines.filter((c) => c.startsWith('='));
  const active = [q.cuisines.length, q.diets.length, q.meal, q.ingredient, q.maxMinutes, q.carbs, q.allKinds].filter(Boolean).length;
  const hidden = total - list.length;
  // Opened for a style that still needs a number: go straight to that field.
  useEffect(() => { if (open && needs[0]) document.getElementById(needs[0] === 'lowcal' ? 'diet-kcal' : 'diet-protein')?.scrollIntoView({ block: 'center' }); }, [open, needs[0]]);
  const cuisineItems: [string, string][] = [...exact.map((c): [string, string] => [c, name(c.slice(1))]), ...CUISINE_GROUPS.map(([k, l]): [string, string] => [k, l])];
  const flipCuisine = (c: string) => setQ((x) => ({ ...x, cuisines: flip(x.cuisines, c) }));
  const flipDiet = (d: Diet) => setQ((x) => ({ ...x, diets: flip(x.diets, d) }));
  const filtering = settings.allergens.length + settings.custom.length > 0;

  return (
    <>
      <header className="head">
      <div className="flex items-center justify-between gap-3"><h1 className="h1">Recipes</h1><a className="btn" href="#/add">Add recipe</a></div>
      <div className="mt-3 flex gap-2">
        <input id="search" type="search" className="field flex-1" placeholder="Search recipes" aria-label="Search recipes" value={q.text} onChange={(e) => set({ text: e.target.value })} />
        <button className="btn gap-2" aria-haspopup="dialog" onClick={() => setOpen(true)}><Icon name="tune" className="size-5" />Filters{active ? ` (${active})` : ''}</button>
      </div>
      </header>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Quick filters">
        <button className="chip pr-3" aria-haspopup="dialog" onClick={() => setOpen(true)}>Cuisine<Icon name="down" className="size-5" /></button>
        {cuisineItems.filter(([c]) => q.cuisines.includes(c)).map(([c, l]) => <Chip key={c} hue={chipHue(c)} on label={l} onClick={() => flipCuisine(c)} />)}
        {DIETS.map((d) => <Chip key={d} hue={chipHue(d)} on={q.diets.includes(d)} label={DIET_LABEL[d]} onClick={() => { flipDiet(d); if (!q.diets.includes(d) && noLimit(d)) setOpen(true); }} />)}
      </div>
      <BackupCard />
      {open && (
        <Sheet title="Filters" onClose={() => setOpen(false)} footer={<><button className="btn" disabled={!active} onClick={() => setQ({ ...EMPTY_QUERY, text: q.text })}>Clear all</button><button className="btn btn-main flex-1" onClick={() => closeSheet()}>Show {list.length} {list.length === 1 ? 'recipe' : 'recipes'}</button></>}>
          <Chips label="Cuisine" items={cuisineItems} on={q.cuisines} toggle={flipCuisine} clear={() => set({ cuisines: [] })} />
          <Chips label="Dietary style" items={DIETS.map((d) => [d, DIET_LABEL[d]])} on={q.diets} toggle={flipDiet} clear={() => set({ diets: [], dietCheck: false })} />
          {q.diets.length > 0 && (
        <div className="mb-5 rounded-lg bg-panel p-3">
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
          <div className="grid gap-3 sm:grid-cols-2">
          <label>Exact cuisine<select id="cuisine" className="field" value={exact[0]?.slice(1) ?? ''} onChange={(e) => set({ cuisines: e.target.value ? [`=${e.target.value}`] : [] })}><option value="">Any</option>{cuisines.map((c) => <option key={c} value={c}>{name(c)}</option>)}</select></label>
          <label>Meal<select id="meal" className="field" value={q.meal ?? ''} onChange={(e) => set({ meal: e.target.value || null })}><option value="">Any</option>{['breakfast', 'lunch', 'dinner', 'side', 'meal'].map((m) => <option key={m} value={m}>{m === 'meal' ? 'Main dish' : cap(m)}</option>)}</select></label>
          <label>Uses ingredients<input id="ingredient" className="field" placeholder="chicken, rice" value={q.ingredient} onChange={(e) => set({ ingredient: e.target.value })} /></label>
          <label>Total time<select id="time" className="field" value={q.maxMinutes ?? ''} onChange={(e) => set({ maxMinutes: e.target.value ? +e.target.value : null })}><option value="">Any</option>{[15, 30, 45, 60, 120].map((m) => <option key={m} value={m}>Up to {m} min</option>)}</select></label>
          <div className="sm:col-span-2">
            {settings.maxCarbs !== null && <Toggle on={q.carbs} set={(v) => set({ carbs: v })} label={`At most ${settings.maxCarbs} g carbs per serving`} hint="Leaves out recipes without an estimate." />}
            {settings.maxCarbs === null && <p className="text-dim">To filter by grams of carbs, set your own limit in <a className="text-beet underline" href="#/limits">your profile</a>.</p>}
            <Toggle on={q.allKinds} set={(v) => set({ allKinds: v })} label="Include desserts, drinks, sauces and breads" hint="Search always includes them." />
          </div>
          </div>
        </Sheet>
      )}
      <p className="mt-3 text-dim" role="status">
        {list.length} {list.length === 1 ? 'recipe' : 'recipes'}
        {hidden > 0 && <>, {hidden} hidden by your <a className="text-beet underline" href="#/allergies">allergy filter</a></>}
        {!filtering && <>. <a className="text-beet underline" href="#/allergies">No allergy filter is on</a></>}
      </p>
      {q.diets.length > 0 && <button className="btn mt-2 mr-2" onClick={() => setOpen(true)}>{unsure > 0 && !q.dietCheck ? `${unsure} more need checking` : 'What these styles mean'}</button>}
      {other > 0 && <button className="btn mt-2" onClick={() => set({ allKinds: true })}>Show {other} desserts, drinks and extras</button>}
      <RecipeList key={JSON.stringify(dq)} list={list} empty={hidden ? 'Every match is hidden by your allergy filter.' : needs.length ? 'Open Filters and enter your own number to see recipes.' : 'No recipe matches. Try fewer filters.'} />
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
      <header className="head"><h1 className="h1">Favorites</h1></header>
      {hidden > 0 && <p className="mt-3 rounded-lg bg-warnbg p-3 text-warn">{hidden} {hidden === 1 ? 'favorite is' : 'favorites are'} hidden by your allergy filter.</p>}
      <RecipeList list={list} empty={hidden ? 'None of your favorites pass the filter.' : 'Tap the star on a recipe to keep it here.'} />
    </>
  );
}

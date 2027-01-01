import { useDeferredValue, useMemo, useState } from 'react';
import { addDays, weekDays } from '../../core/dates.ts';
import { allowed, EMPTY_QUERY, matches, MAIN_KINDS, type Judged } from '../../core/filter.ts';
import { hueAt } from '../../core/hue.ts';
import { SLOTS, type PlanEntry, type Slot } from '../../core/types.ts';
import { cap } from '../labels.ts';
import { dayName, dropEntry, newId, saveEntry, shortDate, today, usePlan, weekFrom } from '../plan.ts';
import { useStore } from '../store.tsx';
import { BackButton, closeSheet, FavoriteMark, notify, Photo, RecipeList, Sheet, Status } from '../ui.tsx';

export const TIMES = [0.5, 1, 1.5, 2, 3, 4];
export const timesLabel = (n: number) => (n === 0.5 ? 'Half' : n === 1 ? 'As written' : `${String(n).replace('.5', '½')} times`);

export function PlanTabs({ week, on }: { week: string; on: 'plan' | 'shopping' }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-bg p-1">
      {([['plan', 'Week'], ['shopping', 'Shopping list']] as const).map(([k, label]) => <a key={k} href={`#/${k}/${week}`} aria-current={on === k ? 'page' : undefined} className={`flex min-h-11 items-center justify-center rounded-md font-medium ${on === k ? 'bg-beet text-onbeet' : ''}`}>{label}</a>)}
    </div>
  );
}

export function WeekNav({ week, page }: { week: string; page: 'plan' | 'shopping' }) {
  const now = weekFrom('');
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <a className="btn" href={`#/${page}/${addDays(week, -7)}`} aria-label="Previous week">Previous</a>
        <p className="text-center font-semibold">{shortDate(week)} to {shortDate(addDays(week, 6))}</p>
        <a className="btn" href={`#/${page}/${addDays(week, 7)}`} aria-label="Next week">Next</a>
      </div>
      {week !== now && <p className="mt-2 text-center"><a className="text-beet underline" href={`#/${page}/${now}`}>Back to this week</a></p>}
    </>
  );
}

function EntryForm({ entry, submit, onDone, onCancel }: { entry: Omit<PlanEntry, 'id'> & { id?: string }; submit: string; onDone: (e: PlanEntry) => void; onCancel?: () => void }) {
  const { byId } = useStore();
  const [e, set] = useState(entry);
  const [failed, setFailed] = useState(false);
  const servings = byId.get(e.recipeId)?.recipe.servings;
  const save = async () => { const row = { ...e, id: e.id ?? newId() }; try { await saveEntry(row); onDone(row); } catch { setFailed(true); } };
  return (
    <div className="mt-3 grid w-full gap-3 rounded-lg bg-panel p-3">
      <div className="grid grid-cols-2 gap-3">
        <label>Day<input type="date" className="field" value={e.date} onChange={(x) => x.target.value && set({ ...e, date: x.target.value })} /></label>
        <label>Meal<select className="field" value={e.slot} onChange={(x) => set({ ...e, slot: x.target.value as Slot })}>{SLOTS.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select></label>
      </div>
      <label>Amount<select className="field" value={e.times} onChange={(x) => set({ ...e, times: +x.target.value })}>{[...new Set([...TIMES, e.times])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{timesLabel(n)}{servings && servings.min === servings.max ? ` (serves ${Math.round(servings.min * n * 10) / 10})` : ''}</option>)}</select></label>
      {failed && <p role="alert" className="text-stop">Not saved. Try again.</p>}
      <div className="flex gap-2"><button className="btn btn-main flex-1" onClick={() => void save()}>{submit}</button>{onCancel && <button className="btn" onClick={onCancel}>Cancel</button>}</div>
    </div>
  );
}

const slotFor = (j: Judged): Slot => (j.recipe.kind === 'breakfast' || j.recipe.meals.includes('breakfast') ? 'breakfast' : MAIN_KINDS.has(j.recipe.kind) ? 'dinner' : 'snack');

export function PlanSheet({ j, onClose }: { j: Judged; onClose: () => void }) {
  const [done, setDone] = useState<PlanEntry | null>(null);
  return (
    <Sheet title={done ? 'Planned' : 'Add to plan'} onClose={onClose}>
      {done
        ? <><p role="status">Planned for {dayName(done.date)}, {shortDate(done.date)}.</p><div className="mt-4 flex gap-3"><a className="btn btn-main flex-1" href={`#/plan/${done.date}`}>Open plan</a><button className="btn flex-1" onClick={() => closeSheet()}>Done</button></div></>
        : <EntryForm entry={{ date: today(), slot: slotFor(j), recipeId: j.recipe.id, times: 1 }} submit="Add to plan" onDone={setDone} />}
    </Sheet>
  );
}

function Meal({ e }: { e: PlanEntry }) {
  const { byId, settings: s } = useStore();
  const [edit, setEdit] = useState(false);
  const j = byId.get(e.recipeId);
  const remove = <button className="btn" onClick={() => void dropEntry(e.id).then((undo) => notify(`${j && allowed(j, s) ? j.recipe.title : 'Meal'} removed from ${dayName(e.date)}.`, undo), () => notify('Not removed. Try again.'))}>Remove</button>;
  if (!j) return <li className="flex items-center justify-between gap-3 py-3"><p>{cap(e.slot)}: this recipe no longer exists.</p>{remove}</li>;
  if (!allowed(j, s)) return (
    <li className="my-2 rounded-lg bg-warnbg p-3 text-warn">
      <p><strong>{cap(e.slot)}: a planned recipe is hidden by your allergy filter.</strong> It is not on the shopping list.</p>
      <div className="mt-2 flex gap-2"><a className="btn" href={`#/recipe/${e.recipeId}`}>See why</a>{remove}</div>
    </li>
  );
  const r = j.recipe, n = r.nutrition?.perServing;
  const over = n && s.maxCarbs !== null && n.carbs > s.maxCarbs, under = n && s.minProtein !== null && n.protein < s.minProtein;
  return (
    <li className="py-3">
      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-sm text-dim"><span className="tag" data-hue={hueAt(SLOTS.indexOf(e.slot))}>{cap(e.slot)}</span>{e.times !== 1 && ` ${timesLabel(e.times)}`}</p>
          <a href={`#/recipe/${r.id}`} className="text-lg font-semibold leading-snug underline decoration-line underline-offset-4"><FavoriteMark id={r.id} />{r.title}</a>
          {n && <p className="text-dim">About {n.carbs} g carbs, {n.protein} g protein per serving ({r.nutrition!.confidence} confidence)</p>}
          {(over || under) && <p className="font-medium text-warn">{[over && `Over your ${s.maxCarbs} g carb limit`, under && `Under your ${s.minProtein} g protein goal`].filter(Boolean).join('. ')} (estimate)</p>}
          {j.status !== 'NO MATCH FOUND' && <p className="mt-1"><Status j={j} /></p>}
        </div>
        <Photo id={r.id} className="size-16 shrink-0 rounded-lg" />
      </div>
      {edit ? <EntryForm entry={e} submit="Save" onDone={() => setEdit(false)} onCancel={() => setEdit(false)} /> : <div className="mt-2 flex gap-2"><button className="btn" onClick={() => setEdit(true)}>Change</button>{remove}</div>}
    </li>
  );
}

export function Plan({ week: raw }: { week: string }) {
  const week = weekFrom(raw), now = today();
  const plan = usePlan(week, addDays(week, 6));
  return (
    <>
      <header className="head"><h1 className="h1 mb-3">Plan</h1><PlanTabs week={week} on="plan" /></header>
      <WeekNav week={week} page="plan" />
      {plan && weekDays(week).map((d) => {
        const meals = plan.filter((e) => e.date === d);
        return (
          <section key={d} aria-label={`${dayName(d)} ${shortDate(d)}`} className={d === now ? 'mt-5 rounded-2xl bg-pill p-3' : 'mt-5 border-t border-line pt-3'}>
            <div className="flex items-center justify-between gap-3">
              <h2 className={`text-xl font-bold ${d === now ? 'text-beet' : d < now ? 'text-dim' : ''}`}>{dayName(d)} <span className="text-base font-normal text-dim">{shortDate(d)}</span></h2>
              <a className="btn" href={`#/pick/${d}`} aria-label={`Add a meal on ${dayName(d)}`}>Add meal</a>
            </div>
            {meals.length > 0 && <ul className="divide-y divide-line">{meals.map((e) => <Meal key={e.id} e={e} />)}</ul>}
          </section>
        );
      })}
    </>
  );
}

export function PickMeal({ date }: { date: string }) {
  const { visible, settings, favorites, byId } = useStore();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const q = useDeferredValue(text);
  const list = useMemo(() => {
    const l = visible.filter((j) => matches(j.recipe, { ...EMPTY_QUERY, text: q }, settings) || (!q.trim() && favorites.has(j.recipe.id)));
    return [...l.filter((j) => favorites.has(j.recipe.id)), ...l.filter((j) => !favorites.has(j.recipe.id))];
  }, [visible, q, settings, favorites]);
  const j = picked ? byId.get(picked) : undefined;
  const day = /^\d{4}-\d\d-\d\d$/.test(date) ? date : today();
  return (
    <>
      <header className="head"><BackButton onClick={() => (picked ? setPicked(null) : history.back())} /><h1 className="h1">{j ? j.recipe.title : `Meal for ${dayName(day)}`}</h1></header>
      {j ? <EntryForm entry={{ date: day, slot: slotFor(j), recipeId: j.recipe.id, times: 1 }} submit="Add to plan" onDone={() => history.back()} />
        : <>
          <input id="pick-search" type="search" className="field mt-3" placeholder="Search recipes" aria-label="Search recipes" value={text} onChange={(e) => setText(e.target.value)} />
          <p className="mt-2 text-dim">Favorites come first. Your allergy filter applies.</p>
          <RecipeList key={q} list={list} empty="No recipe that passes your filters matches." onPick={setPicked} />
        </>}
    </>
  );
}

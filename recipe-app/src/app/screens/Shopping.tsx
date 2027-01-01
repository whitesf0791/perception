import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { evaluate, scanLine, type Selection } from '../../core/allergens.ts';
import { addDays } from '../../core/dates.ts';
import { buildList, total, type Mark, type ShoppingItem } from '../../core/shopping.ts';
import { db, type Extra } from '../db.ts';
import { cap, LABEL_WARNING, STATUS_STYLE } from '../labels.ts';
import { dayName, newId, shortDate, today, usePlan, weekFrom } from '../plan.ts';
import { FOODS, useStore } from '../store.tsx';
import { notify, Tick } from '../ui.tsx';
import { PlanTabs, timesLabel, WeekNav } from './Plan.tsx';

const Marks = ({ marks }: { marks: Mark[] }) => (
  <>{marks.map((m, i) => <span key={i} className={`mt-1 block w-fit rounded px-1.5 py-0.5 text-sm font-semibold ${STATUS_STYLE[m.status === 'INFO' ? 'NO MATCH FOUND' : m.status]}`}>{m.status}: {m.text}{m.swaps.length > 0 && `. Swap: ${m.swaps.join(' or ')}`}</span>)}</>
);

function Item({ it, got }: { it: ShoppingItem; got: Set<string> }) {
  const left = it.lines.filter((l) => !got.has(l.id));
  const done = !left.length;
  const flip = (v: boolean) => (!v ? db.got.bulkDelete(it.lines.map((l) => l.id)) : db.got.bulkPut(left.map((l) => ({ id: l.id }))));
  const single = it.lines.length === 1, sum = it.key.startsWith('text:') ? null : total(it, done ? it.lines : left);
  // The recipe's own wording is always visible: as the name when there is one line, below it otherwise.
  return (
    <li>
      <label className="flex items-start gap-3 border-b border-line py-3">
        <Tick on={done} set={flip} />
        <span className={`min-w-0 flex-1 ${done ? 'text-dim' : ''}`}>
          <span className={`font-medium ${done ? 'line-through' : ''}`}>{single ? `${it.lines[0]!.times !== 1 ? `${timesLabel(it.lines[0]!.times)}: ` : ''}${it.lines[0]!.text}` : cap(it.name)}{sum && (!single || it.lines[0]!.times !== 1) && <strong>{single ? ' = ' : ': '}{sum}</strong>}</span>
          {!single && !sum && <span className="block text-sm text-dim">Amounts differ too much to add up</span>}
          {it.lines.map((l) => (
            <span key={l.id} className={`block text-sm text-dim ${!done && got.has(l.id) ? 'line-through' : ''}`}>{!single && `${l.times !== 1 ? `${timesLabel(l.times)}: ` : ''}${l.text}, `}{l.recipe}, {dayName(l.date)}{l.added && ', added by this app'}<Marks marks={l.marks} /></span>
          ))}
        </span>
      </label>
    </li>
  );
}

/** Items typed by hand get the same scan. Raw onion and garlic are left out: buying them says nothing about cooking. */
function check(text: string, s: Selection): Mark[] {
  const sel = { ...s, allergens: s.allergens.filter((a) => a !== 'rawonion' && a !== 'rawgarlic') };
  const { triggers } = evaluate(scanLine(text, 'ingredients'), sel, [{ title: '', description: '', ingredients: [{ name: null, items: [text] }], directions: [], notes: [] }]);
  return triggers.filter((t) => t.status !== 'INFO').map((t) => ({ status: t.status, text: t.text, swaps: [] }));
}

function Extras({ list }: { list: Extra[] }) {
  const { settings } = useStore();
  const [text, setText] = useState('');
  const add = async () => { const t = text.trim(); if (!t) return; await db.extras.add({ id: newId(), text: t, done: false }); setText(''); };
  return (
    <>
      <h2 className="h2">Your items</h2>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(); }}><input id="extra" className="field flex-1" aria-label="Item to add" placeholder="Add an item" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn" disabled={!text.trim()}>Add</button></form>
      <ul>{list.map((x) => (
        <li key={x.id} className="flex items-start gap-3 border-b border-line py-3">
          <label className="flex min-w-0 flex-1 items-start gap-3"><Tick on={x.done} set={(v) => db.extras.update(x.id, { done: v })} /><span className={x.done ? 'text-dim' : ''}><span className={`font-medium ${x.done ? 'line-through' : ''}`}>{x.text}</span><Marks marks={check(x.text, settings)} /></span></label>
          <button className="btn" aria-label={`Remove ${x.text}`} onClick={() => void db.extras.delete(x.id).then(() => notify(`${x.text} removed.`, () => db.extras.put(x)), () => notify('Not removed. Try again.'))}>Remove</button>
        </li>
      ))}</ul>
    </>
  );
}

export function Shopping({ week: raw }: { week: string }) {
  const { byId, settings } = useStore();
  const week = weekFrom(raw), end = addDays(week, 6), now = today();
  // Days that have passed need no shopping.
  const from = now > week && now <= end ? now : week;
  const plan = usePlan(from, end);
  const rest = useLiveQuery(async () => ({ got: new Set((await db.got.toArray()).map((g) => g.id)), extras: await db.extras.toCollection().sortBy('id') }));
  const list = useMemo(() => plan && buildList(plan, byId, settings, FOODS), [plan, byId, settings]);
  if (!list || !rest) return null;
  const { got } = rest;
  const all = [...list.foods, ...list.basics, ...list.directions];
  const left = all.filter((i) => i.lines.some((l) => !got.has(l.id))).length;
  const section = (title: string, items: ShoppingItem[], note?: string) => items.length > 0 && (
    <section><h2 className="h2">{title}</h2>{note && <p className="text-dim">{note}</p>}<ul>{items.map((it) => <Item key={it.key} it={it} got={got} />)}</ul></section>
  );
  return (
    <>
      <header className="head"><h1 className="h1 mb-3">Shopping list</h1><PlanTabs week={week} on="shopping" /></header>
      <WeekNav week={week} page="shopping" />
      <p className="mt-4 rounded-lg bg-warnbg p-3 font-medium text-warn">{LABEL_WARNING}</p>
      {list.hidden > 0 && <p className="mt-3 rounded-lg bg-stopbg p-3 text-stop">{list.hidden} planned {list.hidden === 1 ? 'recipe is' : 'recipes are'} left out because your allergy filter hides {list.hidden === 1 ? 'it' : 'them'}. <a className="underline" href={`#/plan/${week}`}>Open plan</a></p>}
      <p className="mt-3 text-dim" role="status">{all.length ? `${left} of ${all.length} items left` : 'No meals planned'}, {from === end ? shortDate(end) : `${shortDate(from)} to ${shortDate(end)}`}.{!all.length && <> <a className="text-beet underline" href={`#/plan/${week}`}>Plan a meal</a></>}</p>
      {section('Food', list.foods)}
      {section('Only in the directions', list.directions, 'These recipes use the items below but leave them out of the ingredient list. Amounts are usually not stated.')}
      {section('Spices and basics', list.basics, 'Check what you have at home first.')}
      {list.links.length > 0 && <section><h2 className="h2">Made from another recipe</h2><p className="text-dim">Ingredients for these are not on this list. Buy them ready-made, or add the recipe to your plan.</p><ul>{list.links.map((l, i) => <li key={i} className="border-b border-line py-3">{l.recipe} uses <a className="text-beet underline" href={`#/recipe/${l.id}`}>{l.title}</a></li>)}</ul></section>}
      {list.notes.length > 0 && <section><h2 className="h2">Notes in the recipes</h2><ul>{list.notes.map((n, i) => <li key={i} className="border-b border-line py-3">{n.text} <span className="block text-sm text-dim">{n.recipe}</span></li>)}</ul></section>}
      {list.amounts.length > 0 && <section><h2 className="h2">Typical amounts</h2><p className="text-dim">These recipes leave amounts out. The figures come from this app, not from the author, and are for the recipe made once.</p><ul>{list.amounts.map((n, i) => <li key={i} className="border-b border-line py-3">{n.text} <span className="block text-sm text-dim">{n.recipe}</span></li>)}</ul></section>}
      <Extras list={rest.extras} />
    </>
  );
}

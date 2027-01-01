import { useEffect, useMemo, useState } from 'react';
import { estimate } from '../../core/nutrition.ts';
import type { FoodLite, NutritionEntry } from '../../core/types.ts';
import { db } from '../db.ts';
import { cap } from '../labels.ts';
import { FOODS, useStore } from '../store.tsx';
import { Toggle } from '../ui.tsx';

type Raw = [number, string, number, number, number | null, number];

function FoodPicker({ hint, onPick, onCancel }: { hint: string; onPick: (f: FoodLite, g: number) => void; onCancel: () => void }) {
  const [table, setTable] = useState<Raw[] | null>(null);
  const [q, setQ] = useState(hint);
  const [food, setFood] = useState<FoodLite | null>(null);
  const [grams, setGrams] = useState('');
  useEffect(() => { void import('../../../data/usda.json').then((m) => setTable(m.default as unknown as Raw[])); }, []);
  const hits = useMemo(() => {
    const w = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
    if (!table || !w.length) return [];
    // Foods whose name starts with the search, then short plain names.
    return table.filter((f) => { const d = f[1].toLowerCase(); return w.every((x) => d.includes(x)); })
      .sort((a, b) => Number(!a[1].toLowerCase().startsWith(w[0]!)) - Number(!b[1].toLowerCase().startsWith(w[0]!)) || a[1].length - b[1].length).slice(0, 25);
  }, [table, q]);
  const g = parseFloat(grams.replace(',', '.'));
  return (
    <div className="mt-2 grid gap-2 rounded-lg bg-panel p-3">
      {!food ? (
        <>
          <label>Find the food in USDA data<input className="field" value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></label>
          {!table && <p>Loading foods…</p>}
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">{hits.map((f) => <li key={f[0]}><button className="min-h-11 w-full py-2 text-left" onClick={() => setFood({ id: f[0], d: f[1], kcal: f[2], carbs: f[3], fiber: f[4], protein: f[5] })}>{f[1]} <span className="text-dim">({f[3]} g carbs, {f[5]} g protein per 100 g)</span></button></li>)}</ul>
          {table && !hits.length && <p className="text-dim">No food matches. Try one plain word, such as “chicken”.</p>}
        </>
      ) : (
        <>
          <p className="font-medium">{food.d}</p>
          {food.fiber === null && <p className="text-warn">USDA has no fiber value for this food. It will count as 0.</p>}
          <label>Total grams in the whole recipe<input className="field" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} autoFocus /></label>
          <button className="btn btn-main" disabled={!(g > 0)} onClick={() => onPick(food, g)}>Use {g > 0 ? `${g} g` : 'this amount'}</button>
          <button className="btn" onClick={() => setFood(null)}>Choose another food</button>
        </>
      )}
      <button className="btn" onClick={onCancel}>Cancel</button>
    </div>
  );
}

export function NutritionEdit({ id }: { id: string }) {
  const { byId, entries } = useStore();
  const r = byId.get(id)?.recipe;
  const [e, setE] = useState<NutritionEntry>(() => entries.get(id) ?? { recipeId: id, servings: null, lines: {}, extra: [], complete: false });
  const [servings, setServings] = useState(e.servings?.toString() ?? '');
  const [open, setOpen] = useState<number | 'extra' | null>(null);
  const result = useMemo(() => r && estimate(r, FOODS, e), [r, e]);
  if (!r || !result) return <p>This recipe no longer exists.</p>;
  const n = result.perServing;
  const line = (i: number, v: NutritionEntry['lines'][number] | null) => { const lines = { ...e.lines }; if (v === null) delete lines[i]; else lines[i] = v; setE({ ...e, lines }); setOpen(null); };
  const other = n ? [] : result.reasons.filter((x) => !result.lines.some((l) => l.reason === x) && !/^servings/.test(x));
  const leave = () => history.back();

  return (
    <>
      <header className="head"><h1 className="h1">Amounts for {r.title}</h1></header>
      <p className="mt-2 text-dim">Weights are for the whole recipe. The app divides by servings.</p>
      <label className="mt-4 block">Servings<input id="servings" className="field" inputMode="decimal" value={servings} placeholder={r.servings ? `${r.servings.min === r.servings.max ? r.servings.min : `${r.servings.min} to ${r.servings.max}`} in the recipe` : r.added?.servings ? `Not stated. This app's estimate: ${r.added.servings}` : 'Not stated in the recipe'}
        onChange={(x) => { setServings(x.target.value); const v = parseFloat(x.target.value.replace(',', '.')); setE({ ...e, servings: v > 0 && v <= 200 ? v : null }); }} /></label>
      <h2 className="h2">Ingredients</h2>
      <ul className="divide-y divide-line">
        {result.lines.map((l) => (
          <li key={l.index} className="py-3">
            <p className="font-medium">{l.text}</p>
            <p className={l.state === 'problem' ? 'text-stop' : 'text-dim'}>{l.state === 'problem' ? `Needs an amount: ${l.reason}` : l.grams !== null ? `${l.grams} g of ${l.food}${l.state === 'user' ? ' (yours)' : ''}` : l.reason ? cap(l.reason) : 'Too little to count, or optional'}</p>
            {open === l.index ? <FoodPicker hint={l.text.replace(/\(.*?\)|[\d½¼¾⅓⅔/.,:-]+/g, ' ').replace(/\b(cups?|tbsps?|tsps?|tablespoons?|teaspoons?|g|kg|ml|oz|lbs?|of|large|small|medium|chopped|diced|sliced|minced|fresh|optional)\b/gi, ' ').trim().split(/\s+/).slice(0, 2).join(' ')} onPick={(food, grams) => line(l.index, { food, grams })} onCancel={() => setOpen(null)} />
              : <div className="mt-2 flex flex-wrap gap-2"><button className="btn" onClick={() => setOpen(l.index)}>Enter amount</button>{l.state === 'problem' && <button className="btn" onClick={() => line(l.index, 'skip')}>Leave out</button>}{l.state === 'user' && <button className="btn" onClick={() => line(l.index, null)}>Undo</button>}</div>}
          </li>
        ))}
        {e.extra.map((x, i) => <li key={`x${i}`} className="flex items-center justify-between gap-3 py-3"><p>{x.grams} g of {x.food.d} (added)</p><button className="btn" onClick={() => setE({ ...e, extra: e.extra.filter((_, k) => k !== i) })}>Remove</button></li>)}
      </ul>
      {open === 'extra' ? <FoodPicker hint="" onPick={(food, grams) => { setE({ ...e, extra: [...e.extra, { food, grams }] }); setOpen(null); }} onCancel={() => setOpen(null)} /> : <button className="btn mt-3" onClick={() => setOpen('extra')}>Add something the list leaves out</button>}
      {(other.length > 0 || e.complete) && (
        <div className="mt-4 rounded-lg bg-warnbg p-3 text-warn">
          {other.map((x) => <p key={x}>{cap(x)}.</p>)}
          <Toggle on={e.complete} set={(v) => setE({ ...e, complete: v })} label="I have added everything else that counts" />
        </div>
      )}
      <div className="sticky bottom-0 mt-6 border-t border-line bg-bg py-3">
        <p className="mb-2" role="status">{n ? <><strong>{n.carbs} g carbs, {n.fiber} g fiber, {n.protein} g protein, {n.kcal} kcal</strong> per serving. Estimate, {result.confidence} confidence.</> : <><strong>Not enough data yet.</strong> {result.reasons.length} {result.reasons.length === 1 ? 'thing is' : 'things are'} missing.</>}</p>
        <div className="flex gap-2">
          <button className="btn btn-main flex-1" onClick={() => void db.nutrition.put(e).then(leave)}>Save</button>
          <button className="btn" onClick={leave}>Cancel</button>
          {entries.has(id) && <button className="btn" onClick={() => void db.nutrition.delete(id).then(leave)}>Reset</button>}
        </div>
      </div>
    </>
  );
}

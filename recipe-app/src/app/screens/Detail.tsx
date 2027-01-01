import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Trigger } from '../../core/allergens.ts';
import { DIETS, judgeDiet, type Fit } from '../../core/diets.ts';
import { adviseSwaps } from '../../core/substitutions.ts';
import { allowed, cuisinesOf, totalTime, type Judged } from '../../core/filter.ts';
import { cuisineHue, hueAt } from '../../core/hue.ts';
import { ORIGINAL, type Field } from '../../core/types.ts';
import { ALLERGEN_LABEL, cap, DIET_LABEL, LABEL_WARNING, STATUS_HELP, STATUS_STYLE, time } from '../labels.ts';
import { toggleFavorite, useStore } from '../store.tsx';
import { Icon, Photo, PhotoCredit, PhotoNote, Star } from '../ui.tsx';
import { PlanSheet } from './Plan.tsx';

const FIELD: Record<Field, string> = { title: 'title', description: 'description', ingredients: 'ingredients', directions: 'directions', notes: 'notes', added: 'text this app added' };

function Marked({ text, line }: { text: string; line: string }): ReactNode {
  const i = line.toLowerCase().indexOf(text.toLowerCase());
  if (i < 0) return line;
  // Long steps are cut to the part around the match.
  const from = i > 90 ? line.lastIndexOf(' ', i - 60) + 1 : 0, end = i + text.length, to = line.length > end + 120 ? line.indexOf(' ', end + 90) : line.length;
  return <>{from > 0 && '… '}{line.slice(from, i)}<mark className="bg-transparent font-bold text-inherit underline decoration-2">{line.slice(i, end)}</mark>{line.slice(end, to < 0 ? line.length : to)}{to >= 0 && to < line.length && ' …'}</>;
}

/** Everything the author did not write sits in one of these. */
const Added = ({ title, items, warn }: { title: string; items: string[]; warn?: boolean }) => items.length === 0 ? null : (
  <aside className={`mt-4 rounded-lg p-3 ${warn ? 'bg-warnbg text-warn' : 'bg-panel'}`}>
    <h3 className="font-semibold">{title}</h3>
    <ul className={items.length > 1 ? 'list-disc pl-5' : ''}>{items.map((x, i) => <li key={i} className="mt-1">{x}</li>)}</ul>
    <p className={`mt-2 text-sm ${warn ? '' : 'text-dim'}`}>Added by this app, not by the author.</p>
  </aside>
);

function Styles({ j }: { j: Judged }) {
  const { byId, settings: s } = useStore();
  const all = DIETS.filter((d) => !(d === 'lowcal' && s.maxKcal === null) && !(d === 'protein' && s.minProtein === null))
    .map((d) => ({ d, ...judgeDiet(d, j.recipe, j.scan, (id) => byId.get(id)?.recipe, s) }));
  const of = (fit: Fit) => all.filter((x) => x.fit === fit);
  const list = (fit: Exclude<Fit, 'FITS'>) => (
    <ul className="space-y-2">
      {of(fit).map(({ d, reasons }) => {
        const l = reasons.filter((x) => x.fit === fit);
        const why = new Map<string, string[]>();
        for (const x of l.slice(0, 6)) why.set(x.why, [...(why.get(x.why) ?? []), x.text]);
        return <li key={d}><strong>{DIET_LABEL[d]}:</strong> {[...why].map(([w, t]) => `${t.join(', ')} (${w})`).join('; ')}{l.length > 6 && `; and ${l.length - 6} more`}</li>;
      })}
    </ul>
  );
  return (
    <section aria-label="Dietary styles">
      <h2 className="h2">Dietary styles</h2>
      <p><strong>Fits:</strong> {of('FITS').map((x) => DIET_LABEL[x.d]).join(', ') || 'none'}</p>
      {of('CHECK').length > 0 && <><h3 className="mt-3 mb-1 font-semibold">Check first</h3>{list('CHECK')}</>}
      {of('NO').length > 0 && <details className="mt-3"><summary className="min-h-11 py-2 font-semibold">Does not fit ({of('NO').length})</summary>{list('NO')}</details>}
      <p className="mt-2 text-sm text-dim">Judged by this app from the ingredients, not by the author. Not medical advice, and not an allergy check.</p>
    </section>
  );
}

/** Stays at the top while the recipe scrolls. Shows the title once the large one has scrolled away. */
function Bar({ j }: { j: Judged }) {
  const { favorites, settings } = useStore();
  const { id, title } = j.recipe, on = favorites.has(id);
  const ref = useRef<HTMLDivElement>(null);
  const [passed, setPassed] = useState(false);
  const [planning, setPlanning] = useState(false);
  useEffect(() => {
    const h = ref.current!.parentElement!.querySelector('h1')!;
    const o = new IntersectionObserver(([e]) => setPassed(!e!.isIntersecting), { root: ref.current!.closest('main'), rootMargin: '-56px 0px 0px 0px' });
    o.observe(h);
    return () => o.disconnect();
  }, []);
  return (
    <>
      <div ref={ref} className={`sticky top-0 z-10 -mx-4 -mt-4 flex h-14 items-center bg-head px-1`}>
        <button className="icon-btn" aria-label="Back" onClick={() => history.back()}><Icon name="back" /></button>
        <p aria-hidden="true" className="min-w-0 flex-1 truncate px-1 text-lg font-semibold">{passed && title}</p>
        <button className={`icon-btn ${on ? 'text-star' : ''}`} aria-label={on ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void toggleFavorite(id)}><Star on={on} /></button>
        {allowed(j, settings) && <button className="icon-btn" aria-label="Add to plan" onClick={() => setPlanning(true)}><Icon name="planAdd" /></button>}
      </div>
      {planning && <PlanSheet j={j} onClose={() => setPlanning(false)} />}
    </>
  );
}

/** The allergy result. Only a clean result folds to one line; everything else is always open. */
function Fold({ fold, className, head, children }: { fold: boolean; className: string; head: ReactNode; children: ReactNode }) {
  return fold
    ? <details className={className} aria-label="Allergy check"><summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden"><div className="flex-1">{head}</div><Icon name="down" className="size-6 [details[open]_&]:rotate-180" /></summary><div className="px-4 pb-4">{children}</div></details>
    : <section className={`${className} p-4`} aria-label="Allergy check">{head}{children}</section>;
}

export function Detail({ id }: { id: string }) {
  const { byId, settings: s, entries } = useStore();
  const j = byId.get(id);
  if (!j) return <p>This recipe no longer exists. <a className="text-beet underline" href="#/">Back to recipes</a></p>;
  const { recipe: r, status, triggers } = j;
  const filtering = s.allergens.length + s.custom.length > 0;
  const names = (t: Trigger) => t.allergens.filter((a) => s.allergens.includes(a)).map((a) => ALLERGEN_LABEL[a]).join(', ');
  const seen = new Set<string>();
  const found = triggers.filter((t) => { const k = `${t.status}|${t.text.toLowerCase()}|${t.field}|${t.via ?? ''}|${t.line}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const groups = (['CONTAINS', 'CHECK LABEL', 'UNVERIFIED'] as const).map((st) => [st, found.filter((t) => t.status === st)] as const).filter(([, l]) => l.length);
  const info = found.filter((t) => t.status === 'INFO');
  const swaps = status === 'CONTAINS' ? adviseSwaps(r, triggers, s) : [];
  const n = r.nutrition?.perServing, mine = r.id.startsWith('u-'), t = totalTime(r), a = r.added, original = r.source.repo === ORIGINAL.repo;

  return (
    <article>
      <Bar j={j} />
      <Photo id={r.id} className="-mx-4 h-60 w-[calc(100%+2rem)] max-w-none" />
      <PhotoNote id={r.id} />
      <h1 className="h1 mt-3">{r.title}</h1>
      <p className="mt-1 text-dim">{[t && `${t.estimated ? 'about ' : ''}${time(t.minutes)}`, r.servings ? `serves ${r.servings.min === r.servings.max ? r.servings.min : `${r.servings.min} to ${r.servings.max}`}` : a?.servings ? `about ${a.servings} ${a.servings === 1 ? 'serving' : 'servings'}` : r.servingsRaw ? `makes ${r.servingsRaw}` : null].filter(Boolean).join(' · ')}</p>
      {cuisinesOf(r).length > 0 && <p className="mt-2 flex flex-wrap gap-2">{cuisinesOf(r).map((c) => <span key={c} className="tag" data-hue={cuisineHue(c)}>{cap(c)}</span>)}</p>}
      {(t?.estimated || a?.servings) && <p className="mt-2 text-sm text-dim">{t?.estimated && a?.servings ? 'Time and servings are' : t?.estimated ? 'Time is' : 'Servings are'} estimated by this app. The author gives none.</p>}

      {original && <p className="mt-3 rounded-lg bg-panel p-3"><strong>Written by AI for this app. Nobody has cooked it from this text yet.</strong> Taste as you go and check meat with a thermometer.</p>}

      {filtering && (
        <Fold fold={status === 'NO MATCH FOUND'} className={`mt-4 rounded-xl ${STATUS_STYLE[status]}`} head={<><p className="text-xl font-bold">{status}</p>{status === 'NO MATCH FOUND' && <p>Not a guarantee. Read every label.{info.length > 0 && ' Some items are present but cooked.'}</p>}</>}>
          <p>{STATUS_HELP[status]}</p>
          {!allowed(j, s) && <p className="mt-2 font-semibold">Your filter hides this recipe in lists, so it cannot be planned.</p>}
          {groups.map(([st, l]) => (
            <div key={st} className="mt-3">
              <p className="font-semibold">{st}</p>
              <ul className="mt-1 space-y-2">
                {l.map((x, i) => (
                  <li key={i} className="border-l-2 border-current pl-3">
                    <p><strong>{names(x) || (x.status === 'UNVERIFIED' ? 'Unknown' : 'Your term')}</strong> in the {FIELD[x.field]}{x.via && ` of the linked recipe ${x.via}`}: {x.why}</p>
                    <p><Marked text={x.text} line={x.line} /></p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {info.length > 0 && <div className="mt-3"><p className="font-semibold">Present, but cooked according to the directions</p><ul className="mt-1 space-y-2">{info.map((x, i) => <li key={i} className="border-l-2 border-current pl-3"><p><strong>{names(x)}</strong>{x.via && ` in the linked recipe ${x.via}`}: {x.why}</p><p>{x.line}</p></li>)}</ul></div>}
          <p className="mt-3 font-medium">{LABEL_WARNING}</p>
        </Fold>
      )}

      {swaps.length > 0 && (
        <section>
          <h2 className="h2">Swaps</h2>
          <p className="text-dim">Each swap was checked against everything you selected.{triggers.some((x) => x.status === 'CHECK LABEL' || x.status === 'UNVERIFIED') && ' Swaps do not resolve the CHECK LABEL and UNVERIFIED items above.'}</p>
          <ul className="divide-y divide-line">
            {swaps.map((a, i) => (
              <li key={i} className="py-3">
                <p className="font-semibold">{cap(a.trigger.text.toLowerCase())}: {ALLERGEN_LABEL[a.allergen]}, {a.role}{a.trigger.via && ` (in ${a.trigger.via})`}</p>
                {a.message ? <p>{a.message}</p> : a.swaps.map((x) => <p key={x.use}><strong>{cap(x.use)}.</strong> {x.how}</p>)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {mine && <a className="btn mt-4" href={`#/edit/${r.id}`}>Edit recipe</a>}
      {r.description && <p className="mt-4 whitespace-pre-line">{r.description}</p>}
      {a?.description && <p className="mt-4">{a.description} <span className="text-sm text-dim">(Description by this app.)</span></p>}
      {a && <Added title="Check before you cook" items={a.corrections} warn />}

      <h2 className="h2">Ingredients</h2>
      {r.ingredients.map((g, i) => <div key={i}>{g.name && <h3 className="mt-3 font-semibold">{g.name}</h3>}<ul className="list-disc pl-5 marker:text-beet">{g.items.map((x, k) => <li key={k} className="py-1">{x}</li>)}</ul></div>)}
      {r.links.length > 0 && <p className="mt-2">Uses: {r.links.map((l, i) => <span key={l}>{i > 0 && ', '}{byId.has(l) ? <a className="text-beet underline" href={`#/recipe/${l}`}>{byId.get(l)!.recipe.title}</a> : l}</span>)}</p>}

      {a && <><Added title="Missing from the ingredient list" items={a.ingredients} /><Added title="Typical amounts" items={a.amounts} /></>}

      <h2 className="h2">Directions</h2>
      <ol className="steps space-y-4">{r.directions.map((x, i) => <li key={i} className={/^.{1,60}:$/.test(x) ? 'part' : ''}>{x}</li>)}</ol>
      {a && <Added title="Steps to add" items={a.steps} />}
      {r.notes.length > 0 && <><h2 className="h2">Notes</h2>{r.notes.map((x, i) => <p key={i} className="mt-2">{x}</p>)}</>}
      {a && <Added title="Tips" items={a.tips} />}

      <h2 className="h2">Nutrition per serving</h2>
      {n ? (
        <>
          <dl className="grid grid-cols-4 gap-2 text-center">{([['Carbs', `${n.carbs} g`], ['Fiber', `${n.fiber} g`], ['Protein', `${n.protein} g`], ['Calories', n.kcal]] as const).map(([k, v], i) => <div key={k} data-hue={hueAt(i)} className="rounded-xl bg-pill px-1 py-3"><dt className="text-sm text-dim">{k}</dt><dd className="text-xl font-bold text-beet">{v}</dd></div>)}</dl>
          <p className="mt-2">Estimate, {r.nutrition!.confidence} confidence. {r.nutrition!.reasons.length > 0 && <span className="text-dim">{r.nutrition!.reasons.map(cap).join('. ')}.</span>}</p>
        </>
      ) : <p><strong>Not enough data.</strong> <span className="text-dim">{r.nutrition?.reasons.slice(0, 4).map(cap).join('. ')}{(r.nutrition?.reasons.length ?? 0) > 4 && `. And ${r.nutrition!.reasons.length - 4} more`}.</span></p>}
      <a className="btn mt-3" href={`#/nutrition/${r.id}`}>{entries.has(r.id) ? 'Edit your amounts' : n ? 'Correct the amounts' : 'Fill in the amounts'}</a>

      <Styles j={j} />

      <h2 className="h2">Source</h2>
      {mine ? <p className="break-words">Added by you.{r.source.author !== 'You' && ` By ${r.source.author}.`}{r.source.url && ` From: ${r.source.url}`}</p> : original ? <p className="text-sm text-dim">Written by AI for this app, based on a traditional dish. License: {r.source.license}.</p> : <p className="break-words text-sm text-dim">By {r.source.author}. From {r.source.repo}. License: {r.source.license}. {r.source.url}</p>}
      <PhotoCredit id={r.id} />
    </article>
  );
}

import { useEffect, useState } from 'react';
import type { Judged } from '../core/filter.ts';
import { totalTime } from '../core/filter.ts';
import images from '../../data/images.json';
import photos from '../../data/photos.json';
import { STATUS_STYLE, time } from './labels.ts';
import { toggleFavorite, useStore } from './store.tsx';

const IMAGES = new Set(images);

export function useRoute(): string {
  const [h, set] = useState(location.hash);
  useEffect(() => { const f = () => set(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h.replace(/^#\/?/, '');
}
export const BackButton = () => <button className="btn mb-3" onClick={() => history.back()}>Back</button>;
export const go = (r: string) => { location.hash = `/${r}`; };

export const Photo = ({ id, className }: { id: string; className: string }) =>
  IMAGES.has(id) ? <img src={`pix/${id}.webp`} alt="" loading="lazy" className={`object-cover ${className}`} /> : null;

/** Filled when on, outline when off, so the state never depends on color alone. */
export const Star = ({ on, className = '' }: { on: boolean; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 ${className}`} fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.6l6.1-.8z" />
  </svg>
);
/** Small star beside a title, for lists where a tap already means something else. */
export const FavoriteMark = ({ id }: { id: string }) =>
  useStore().favorites.has(id) ? <><Star on className="mr-1 inline size-5! align-[-3px] text-star" /><span className="sr-only">Favorite: </span></> : null;

function StarButton({ id, title }: { id: string; title: string }) {
  const on = useStore().favorites.has(id);
  return <button className={`-mr-3 flex size-12 shrink-0 items-center justify-center rounded-full ${on ? 'text-star' : 'text-dim'}`} aria-pressed={on} aria-label={`Favorite: ${title}`} onClick={() => void toggleFavorite(id)}><Star on={on} /></button>;
}

interface Credit { author: string; license: string; licenseUrl: string; page: string }
const PHOTOS = photos as Record<string, Credit>;
/** Photos from Wikimedia Commons show the same kind of dish, not the author's own result. */
export const PhotoCredit = ({ id }: { id: string }) => {
  const c = IMAGES.has(id) ? PHOTOS[id] : undefined;
  return c ? <p className="mt-1 break-words text-sm text-dim"><strong>Photo of a similar dish, not this recipe.</strong> It may show other ingredients. By {c.author}. License: {c.license}{c.licenseUrl && ` (${c.licenseUrl})`}. Cropped and resized. {c.page}</p> : null;
};

/** Checkbox that answers at once and goes back if saving fails. */
export function Tick({ on, set, onFail }: { on: boolean; set: (v: boolean) => unknown; onFail?: (failed: boolean) => void }) {
  const [shown, setShown] = useState(on);
  useEffect(() => setShown(on), [on]);
  const change = async (v: boolean) => { setShown(v); onFail?.(false); try { await set(v); } catch { setShown(!v); onFail?.(true); } };
  return <input type="checkbox" checked={shown} onChange={(e) => void change(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-beet" />;
}

export function Limit({ id, label, value, save }: { id: string; label: string; value: number | null; save: (v: number | null) => void }) {
  const [t, setT] = useState(value?.toString() ?? '');
  return <label>{label}<input id={id} className="field" inputMode="numeric" value={t} placeholder="Not set" onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 4); setT(v); save(v ? +v : null); }} /></label>;
}

export function Toggle({ on, set, label, hint }: { on: boolean; set: (v: boolean) => void | Promise<void>; label: string; hint?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <label className="flex min-h-11 items-start gap-3 py-2">
      <Tick on={on} set={set} onFail={setFailed} />
      <span><span className="font-medium">{label}</span>{hint && <span className="block text-sm text-dim">{hint}</span>}{failed && <span role="alert" className="block font-medium text-stop">Not saved. Try again.</span>}</span>
    </label>
  );
}

export function Status({ j }: { j: Judged }) {
  const { settings } = useStore();
  if (!settings.allergens.length && !settings.custom.length) return null;
  return <span className={`rounded px-1.5 py-0.5 text-sm font-semibold ${STATUS_STYLE[j.status]}`}>{j.status}{j.swap && ', swap available'}</span>;
}

function Row({ j, onPick }: { j: Judged; onPick?: (id: string) => void }) {
  const { recipe: r } = j;
  const { settings: s } = useStore();
  const t = totalTime(r), n = r.nutrition?.perServing;
  const carbsOk = n && s.maxCarbs !== null && n.carbs <= s.maxCarbs, proteinOk = n && s.minProtein !== null && n.protein >= s.minProtein;
  return (
    <li className="flex items-start gap-1 border-b border-line py-3">
      <a href={`#/recipe/${r.id}`} onClick={onPick && ((e) => { e.preventDefault(); onPick(r.id); })} className="flex min-w-0 flex-1 gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold leading-snug">{onPick && <FavoriteMark id={r.id} />}{r.title}</h3>
          <p className="text-dim">{[t && `${t.estimated ? 'about ' : ''}${time(t.minutes)}`, n ? `about ${n.carbs} g carbs, ${n.protein} g protein${s.maxKcal !== null ? `, ${n.kcal} calories` : ''}` : null].filter(Boolean).join(' · ') || r.tags.slice(0, 3).join(', ')}</p>
          {(carbsOk || proteinOk) && <p className="text-sm font-medium text-beet">{[carbsOk && `Within your ${s.maxCarbs} g carb limit`, proteinOk && `Meets your ${s.minProtein} g protein goal`].filter(Boolean).join('. ')} (estimate, {r.nutrition!.confidence} confidence)</p>}
          {j.status !== 'NO MATCH FOUND' && <p className="mt-1"><Status j={j} /></p>}
        </div>
        <Photo id={r.id} className="size-20 shrink-0 rounded-lg" />
      </a>
      {!onPick && <StarButton id={r.id} title={r.title} />}
    </li>
  );
}

export function RecipeList({ list, empty, onPick }: { list: Judged[]; empty: string; onPick?: (id: string) => void }) {
  const [n, setN] = useState(40);
  if (!list.length) return <p className="py-8 text-dim">{empty}</p>;
  return (
    <>
      <ul>{list.slice(0, n).map((j) => <Row key={j.recipe.id} j={j} onPick={onPick} />)}</ul>
      {list.length > n && <button className="btn my-4 w-full" onClick={() => setN(n + 40)}>Show more ({list.length - n} left)</button>}
    </>
  );
}

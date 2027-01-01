import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Judged } from '../core/filter.ts';
import { cuisineHue } from '../core/hue.ts';
import { cuisinesOf, totalTime } from '../core/filter.ts';
import images from '../../data/images.json';
import photos from '../../data/photos.json';
import { cap, STATUS_STYLE, time } from './labels.ts';
import { toggleFavorite, useStore } from './store.tsx';

const IMAGES = new Set(images);

export function useRoute(): string {
  const [h, set] = useState(location.hash);
  useEffect(() => { const f = () => set(location.hash); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h.replace(/^#\/?/, '');
}
const ICONS = {
  browse: 'M4 5.5C6.5 4.3 9.5 4.3 12 6c2.5-1.7 5.5-1.7 8-.5V19c-2.5-1.2-5.5-1.2-8 .5-2.5-1.7-5.5-1.7-8-.5zM12 6v13.5',
  plan: 'M5 6h14v14H5zM5 10.500h14M8.5 3.500V7M15.5 3.500V7',
  planAdd: 'M19 12V6H5v14h7M5 10.500h14M8.5 3.500V7M15.5 3.500V7M18 15v6M15 18h6',
  profile: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.500c.6-4 3.5-6 7.5-6s6.9 2 7.5 6z',
  back: 'M20 12H4.500M11 5.500L4.5 12l6.5 6.5',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.500l4.5 4.500L19 7.5',
  down: 'M6.5 9.500L12 15l5.5-5.5',
  tune: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
} as const;
export const Icon = ({ name, className = 'size-6' }: { name: keyof typeof ICONS; className?: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[name]} /></svg>
);
export const BackButton = ({ onClick = () => history.back() }: { onClick?: () => void }) => <button className="icon-btn -mt-2 -ml-3 mb-1" aria-label="Back" onClick={onClick}><Icon name="back" /></button>;

interface Note { text: string; undo?: () => unknown }
let note: Note | null = null, timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const show = (n: Note | null) => { clearTimeout(timer); note = n; if (n) timer = setTimeout(() => show(null), 8000); listeners.forEach((f) => f()); };
/** Short message above the tabs for 8 seconds, with an Undo button if `undo` is given. A new one replaces it. */
export const notify = (text: string, undo?: () => unknown) => show({ text, undo });
export function Snackbar() {
  const n = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => note);
  const undo = async () => { const f = n!.undo!; show(null); try { await f(); } catch { notify('Could not undo. Try again.', f); } };
  return (
    <div role="status" className="pointer-events-none absolute inset-x-0 bottom-full z-20 mx-auto max-w-2xl px-4 pb-3">
      {n && <div className="pointer-events-auto flex min-h-12 items-center gap-2 rounded-lg bg-ink py-1 pr-2 pl-4 text-bg shadow-lg"><p className="min-w-0 flex-1 break-words py-2">{n.text}</p>{n.undo && <button className="min-h-12 shrink-0 rounded-lg px-3 font-bold text-undo" onClick={() => void undo()}>Undo</button>}</div>}
    </div>
  );
}

/** Closes the open sheet, if there is one. The Android Back button calls this before it leaves a screen. */
export function closeSheet(): boolean {
  const d = document.querySelector<HTMLDialogElement>('dialog[open]');
  d?.close();
  return !!d;
}

/** Panel that slides up from the bottom. Back, Escape, the scrim and the close button all dismiss it. */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!, shut = () => d.close();
    if (!d.open) d.showModal();
    // An open dialog blocks the whole page, so it must never outlive its screen.
    addEventListener('hashchange', shut);
    return () => removeEventListener('hashchange', shut);
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="flex items-center justify-between py-2 pr-2 pl-6"><h2 className="text-xl font-bold">{title}</h2><button className="icon-btn" aria-label="Close" onClick={() => ref.current!.close()}><Icon name="close" /></button></div>
      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 ${footer ? 'pb-6' : 'pb-[calc(1.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))]'}`}>{children}</div>
      {footer && <div className="flex gap-3 border-t border-line px-6 pt-3 pb-[calc(0.75rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))]">{footer}</div>}
    </dialog>
  );
}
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
const credit = (id: string) => (IMAGES.has(id) ? PHOTOS[id] : undefined);
/** Photos from Wikimedia Commons show the same kind of dish, not the author's own result. */
export const PhotoNote = ({ id }: { id: string }) => (credit(id) ? <p className="mt-1 text-sm text-dim"><strong>Photo of a similar dish, not this recipe.</strong> It may show other ingredients.</p> : null);
export const PhotoCredit = ({ id }: { id: string }) => {
  const c = credit(id);
  return c ? <p className="mt-2 break-words text-sm text-dim">Photo by {c.author}. License: {c.license}{c.licenseUrl && ` (${c.licenseUrl})`}. Cropped and resized. {c.page}</p> : null;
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
  const t = totalTime(r), n = r.nutrition?.perServing, c = cuisinesOf(r)[0];
  const carbsOk = n && s.maxCarbs !== null && n.carbs <= s.maxCarbs, proteinOk = n && s.minProtein !== null && n.protein >= s.minProtein;
  return (
    <li className="flex items-start gap-1 border-b border-line py-3">
      <a href={`#/recipe/${r.id}`} onClick={onPick && ((e) => { e.preventDefault(); onPick(r.id); })} className="flex min-w-0 flex-1 gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold leading-snug">{onPick && <FavoriteMark id={r.id} />}{r.title}</h3>
          {c && <p className="mt-0.5"><span className="tag" data-hue={cuisineHue(c)}>{cap(c)}</span></p>}
          <p className="text-dim">{[t && `${t.estimated ? 'about ' : ''}${time(t.minutes)}`, n ? `about ${n.carbs} g carbs, ${n.protein} g protein${s.maxKcal !== null ? `, ${n.kcal} calories` : ''}` : null].filter(Boolean).join(' · ') || r.tags.slice(0, 3).join(', ')}</p>
          {(carbsOk || proteinOk) && <p className="text-sm font-medium text-beet">{[carbsOk && `Within your ${s.maxCarbs} g carb limit`, proteinOk && `Meets your ${s.minProtein} g protein goal`].filter(Boolean).join('. ')} (estimate, {r.nutrition!.confidence} confidence)</p>}
          {j.status !== 'NO MATCH FOUND' && <p className="mt-1"><Status j={j} /></p>}
        </div>
        <Photo id={r.id} className="size-20 shrink-0 rounded-xl" />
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

import { useEffect, useMemo, useRef, useState } from 'react';
import { parsePage } from '../../core/page.ts';
import { parsePaste, type Pasted } from '../../core/paste.ts';
import { judgeAll } from '../../core/filter.ts';
import type { Kind, Recipe } from '../../core/types.ts';
import { db } from '../db.ts';
import { ALLERGEN_LABEL, cap, STATUS_HELP, STATUS_STYLE } from '../labels.ts';
import { dropEntry } from '../plan.ts';
import { useStore } from '../store.tsx';
import { BackButton, go } from '../ui.tsx';

const lines = (s: string) => s.split('\n').map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
const int = (s: string) => { const n = parseInt(s, 10); return n > 0 ? n : null; };
const KINDS: Kind[] = ['meal', 'breakfast', 'side', 'snack', 'dessert', 'drink', 'condiment', 'component'];
const KIND_LABEL: Partial<Record<Kind, string>> = { meal: 'Main dish', condiment: 'Sauce or condiment', component: 'Bread, dough or basics' };

/** Fields handed from the import screen to the form. Cleared once used. */
let handed: ReturnType<typeof toForm> | null = null;
const str = (n: number | null) => n?.toString() ?? '';
const kindFor = (c: string): Kind => (/breakfast|brunch/i.test(c) ? 'breakfast' : /dessert|cake|cookie/i.test(c) ? 'dessert' : /drink|beverage/i.test(c) ? 'drink' : /\bside\b/i.test(c) ? 'side' : /snack|appetizer/i.test(c) ? 'snack' : /sauce|dressing|condiment/i.test(c) ? 'condiment' : 'meal');
const toForm = (p: Pasted & { author?: string; cuisine?: string; category?: string }) => ({ title: p.title, description: p.description, kind: kindFor(p.category ?? ''), cuisine: (p.cuisine ?? '').toLowerCase(), prep: str(p.prep), cook: str(p.cook), servings: str(p.servings), ingredients: p.ingredients.join('\n'), directions: p.directions.join('\n'), notes: p.notes.join('\n'), url: p.url, author: p.author ?? '' });

export function Paste() {
  const [text, setText] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [bad, setBad] = useState('');
  const open = async (f: File) => {
    setBad('');
    try {
      const r = parsePage(await f.text(), (h) => new DOMParser().parseFromString(h, 'text/html'));
      if (!r) { setBad('No recipe was found in this file. Open the page, copy the recipe text and paste it below.'); return; }
      handed = toForm(r); go('add');
    } catch { setBad('This file could not be read. Choose a page saved as .mhtml or .html.'); }
  };
  const p = useMemo(() => (text.trim() ? parsePaste(text) : null), [text]);
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  return (
    <>
      <header className="head"><BackButton /><h1 className="h1">Import a recipe</h1></header>
      <h2 className="h2 mt-4">From a saved web page</h2>
      <p>In Chrome, open the recipe, tap the three dots and then the download arrow. Then open the saved file here. The app reads the recipe from the file, and you correct it before saving.</p>
      <button className="btn btn-main mt-3" onClick={() => file.current?.click()}>Open a saved page</button>
      <input ref={file} id="page-file" type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} />
      {bad && <p role="alert" className="mt-3 rounded-lg bg-stopbg p-3 text-stop">{bad}</p>}
      <h2 className="h2">From copied text</h2>
      <p className="mt-2">Copy the text from a website, message or note and paste it below: hold your finger in the box and choose Paste. The app sorts it into ingredients and steps, and you correct it before saving.</p>
      <p className="mt-2 text-dim">Recipes you import stay on this phone. Photos are not imported.</p>
      <label className="mt-4 block">Recipe text<textarea id="paste" className="field" rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Lemon chicken\nServes 4\n\nIngredients\n600 g chicken thighs\n\nDirections\n1. Heat the oven.'} /></label>
      {p && <p role="status" className={`mt-3 rounded-lg p-3 ${p.ingredients.length && p.directions.length ? 'bg-panel' : 'bg-warnbg text-warn'}`}>Found {n(p.ingredients.length, 'ingredient')} and {n(p.directions.length, 'step')}.{!(p.ingredients.length && p.directions.length) && ' Add the missing part in the next screen.'}</p>}
      {p && p.skipped.length > 0 && <details className="mt-3"><summary className="min-h-11 py-2">Left out: {n(p.skipped.length, 'line')}</summary><ul className="text-sm text-dim">{p.skipped.map((l, i) => <li key={i} className="break-words">{l}</li>)}</ul></details>}
      <button className="btn mt-4" disabled={!p} onClick={() => { handed = toForm(p!); go('add'); }}>Check and edit</button>
    </>
  );
}

export function Edit({ id }: { id?: string }) {
  const { byId, settings } = useStore();
  const old = id ? byId.get(id)?.recipe : undefined;
  const [pasted] = useState(() => (id ? null : handed));
  useEffect(() => { handed = null; }, []);
  const [f, setF] = useState(() => ({
    title: old?.title ?? '', description: old?.description ?? '', kind: old?.kind ?? ('meal' as Kind), cuisine: old?.cuisines.join(', ') ?? '',
    prep: old?.prepMinutes?.toString() ?? '', cook: old?.cookMinutes?.toString() ?? '', servings: old?.servings?.min.toString() ?? '',
    ingredients: old?.ingredients.flatMap((g) => [...(g.name ? [`${g.name}:`] : []), ...g.items]).join('\n') ?? '', directions: old?.directions.join('\n') ?? '', notes: old?.notes.join('\n') ?? '', url: old?.source.url ?? '',
    author: old && old.source.author !== 'You' ? old.source.author : '',
    ...pasted,
  }));
  const [asking, setAsking] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const draft = useMemo<Recipe>(() => {
    const groups: Recipe['ingredients'] = [{ name: null, items: [] }];
    for (const l of lines(f.ingredients)) if (/:$/.test(l)) groups.push({ name: l.slice(0, -1), items: [] }); else groups.at(-1)!.items.push(l);
    const n = int(f.servings);
    const cuisines = f.cuisine.split(',').map((x) => x.trim().toLowerCase().replace(/ /g, '-')).filter(Boolean);
    return {
      id: old?.id ?? 'u-draft', title: f.title.trim(), description: f.description.trim(), tags: cuisines, kind: f.kind, cuisines, meals: f.kind === 'breakfast' ? ['breakfast'] : [],
      prepMinutes: int(f.prep), cookMinutes: int(f.cook), servings: n ? { min: n, max: n } : null, servingsRaw: n ? String(n) : null,
      ingredients: groups.filter((g) => g.items.length || g.name), directions: lines(f.directions), notes: lines(f.notes), links: [], image: null,
      source: { repo: 'user', url: f.url.trim(), license: 'Private', author: f.author.trim() || 'You', commit: '' },
    };
  }, [f, old]);
  const verdict = useMemo(() => judgeAll([draft], settings)[0]!, [draft, settings]);
  const filtering = settings.allergens.length + settings.custom.length > 0;
  const ready = draft.title && draft.ingredients.some((g) => g.items.length) && draft.directions.length;

  if (id && !old) return <p>This recipe no longer exists.</p>;
  const save = async () => {
    const r = { ...draft, id: old?.id ?? `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` };
    // Changed ingredients shift line positions, so old hand-entered amounts would land on the wrong line.
    if (old && JSON.stringify(old.ingredients) !== JSON.stringify(r.ingredients)) await db.nutrition.delete(r.id);
    await db.recipes.put(r);
    location.replace(`#/recipe/${r.id}`);
  };
  const remove = async () => { await db.transaction('rw', db.recipes, db.favorites, db.nutrition, db.plan, db.got, async () => { for (const e of await db.plan.where('recipeId').equals(old!.id).toArray()) await dropEntry(e.id); await Promise.all([db.recipes.delete(old!.id), db.favorites.delete(old!.id), db.nutrition.delete(old!.id)]); }); go(''); };

  return (
    <>
      <header className="head"><h1 className="h1">{old ? 'Edit recipe' : pasted ? 'Check the recipe' : 'Add a recipe'}</h1></header>
      {!old && !pasted && <a className="btn mt-3" href="#/paste">Import or paste a recipe</a>}
      {pasted && <p className="mt-2 rounded-lg bg-warnbg p-3 text-warn">Compare this with the original before you save. The allergy check only sees what is here, so a missing ingredient is a missed warning.</p>}
      <div className="mt-4 grid gap-4">
        <label>Title<input id="title" className="field" value={f.title} onChange={set('title')} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label>Type<select id="kind" className="field" value={f.kind} onChange={set('kind')}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k] ?? cap(k)}</option>)}</select></label>
          <label>Cuisine<input id="cuisine-in" className="field" value={f.cuisine} onChange={set('cuisine')} placeholder="italian" /></label>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <label>Prep, min<input id="prep" className="field" inputMode="numeric" value={f.prep} onChange={set('prep')} /></label>
          <label>Cook, min<input id="cook" className="field" inputMode="numeric" value={f.cook} onChange={set('cook')} /></label>
          <label>Servings<input id="serves" className="field" inputMode="numeric" value={f.servings} onChange={set('servings')} /></label>
        </div>
        <label>Ingredients, one per line<textarea id="ingredients" className="field" rows={8} value={f.ingredients} onChange={set('ingredients')} placeholder={'200 g rice\n2 eggs\nFor the sauce:\n1 tbsp olive oil'} /></label>
        <label>Directions, one step per line<textarea id="directions" className="field" rows={8} value={f.directions} onChange={set('directions')} /></label>
        <label>Notes<textarea id="notes" className="field" rows={3} value={f.notes} onChange={set('notes')} /></label>
        <label>Description<textarea id="description" className="field" rows={2} value={f.description} onChange={set('description')} /></label>
        <label>Where it is from<input id="url" className="field" value={f.url} onChange={set('url')} placeholder="Website, book or person" /></label>
        <label>Author<input id="author" className="field" value={f.author} onChange={set('author')} placeholder="Leave empty if it is yours" /></label>
      </div>
      {filtering && draft.ingredients.length > 0 && (
        <section className={`mt-4 rounded-lg p-4 ${STATUS_STYLE[verdict.status]}`} aria-label="Allergy check" role="status">
          <p className="font-bold">{verdict.status}</p>
          <p>{STATUS_HELP[verdict.status]}</p>
          <ul className="mt-2">{verdict.triggers.filter((t) => t.status !== 'INFO').slice(0, 12).map((t, i) => <li key={i}>“{t.text}”: {t.status}{t.allergens.length > 0 && `, ${t.allergens.filter((a) => settings.allergens.includes(a)).map((a) => ALLERGEN_LABEL[a]).join(', ')}`}. {cap(t.why)}.</li>)}</ul>
          {verdict.status !== 'NO MATCH FOUND' && <p className="mt-2 font-medium">You can save it, but your filter may hide it in lists.</p>}
        </section>
      )}
      {!ready && <p className="mt-4 text-dim">A title, ingredients and directions are required.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-main" disabled={!ready} onClick={() => void save()}>Save recipe</button>
        {old && <button className="btn" onClick={() => history.back()}>Cancel</button>}
        {old && (asking ? <button className="btn border-stop text-stop" onClick={() => void remove()}>Delete for good</button> : <button className="btn text-stop" onClick={() => setAsking(true)}>Delete</button>)}
      </div>
    </>
  );
}

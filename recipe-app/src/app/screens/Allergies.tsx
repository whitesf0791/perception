import { useState } from 'react';
import { ALLERGENS } from '../../core/types.ts';
import { ALLERGEN_HINT, ALLERGEN_LABEL, LABEL_WARNING, STATUS_HELP, STATUS_STYLE } from '../labels.ts';
import { saveSettings, useStore } from '../store.tsx';
import { Restore } from './Profile.tsx';
import { BackButton, go, Toggle } from '../ui.tsx';

export function Allergies({ first = false }: { first?: boolean }) {
  const { settings: s, visible, all } = useStore();
  const [name, setName] = useState('');
  const [syn, setSyn] = useState('');
  const any = s.allergens.length + s.custom.length > 0;
  const add = async () => {
    const n = name.trim();
    if (!n) return;
    await saveSettings((cur) => ({ custom: [...cur.custom.filter((c) => c.name.toLowerCase() !== n.toLowerCase()), { name: n, synonyms: syn.split(',').map((x) => x.trim()).filter(Boolean) }] }));
    setName(''); setSyn('');
  };
  const counts = (st: string) => all.filter((j) => j.status === st).length;

  return (
    <>
      <header className="head">{!first && <BackButton />}<h1 className="h1">{first ? 'What do you need to avoid?' : 'Allergies'}</h1></header>
      <p className="mt-2">Recipes that mention these are hidden everywhere in the app.</p>
      <p className="mt-3 rounded-lg bg-warnbg p-3 font-medium text-warn">{LABEL_WARNING}</p>
      {first && <section aria-label="Restore"><p className="mt-4 font-medium">Used this app before? Bring back your allergies, favorites, recipes and plan.</p><Restore first /></section>}
      <div className="mt-4 divide-y divide-line">
        {ALLERGENS.map((a) => <Toggle key={a} on={s.allergens.includes(a)} set={(v) => saveSettings((c) => ({ allergens: [...c.allergens.filter((x) => x !== a), ...(v ? [a] : [])] }))} label={ALLERGEN_LABEL[a]} hint={ALLERGEN_HINT[a]} />)}
      </div>

      <h2 className="h2">Your own terms</h2>
      <p className="text-dim">Add every name the ingredient goes by. Products with mixed ingredients will ask for a label check.</p>
      {s.custom.map((c) => (
        <div key={c.name} className="flex items-center justify-between gap-3 border-b border-line py-2">
          <p><span className="font-medium">{c.name}</span>{c.synonyms.length > 0 && <span className="text-dim">, also {c.synonyms.join(', ')}</span>}</p>
          <button className="btn" aria-label={`Remove ${c.name}`} onClick={() => void saveSettings((cur) => ({ custom: cur.custom.filter((x) => x.name !== c.name) }))}>Remove</button>
        </div>
      ))}
      <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <label>Ingredient<input id="term" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="clams" /></label>
        <label>Other names, separated by commas<input id="synonyms" className="field" value={syn} onChange={(e) => setSyn(e.target.value)} placeholder="vongole, clam juice" /></label>
        <button className="btn" disabled={!name.trim()}>Add term</button>
      </form>

      {first ? (
        <div className="sticky -bottom-8 mt-6 bg-bg pt-3 pb-5">
          <button className={`btn w-full ${any ? 'btn-main' : ''}`} onClick={() => void saveSettings({ onboarded: true }).then(() => go(''))}>{any ? `Hide these and show ${visible.length} recipes` : 'I have nothing to avoid'}</button>
        </div>
      ) : any && (
        <>
          <h2 className="h2">Show more recipes</h2>
          <p className="text-dim">By default you see only NO MATCH FOUND ({counts('NO MATCH FOUND')} of {all.length} recipes). Anything you add here is marked in every list.</p>
          <Toggle on={s.showSwaps} set={(v) => saveSettings({ showSwaps: v })} label="Show recipes with swaps" hint={`${all.filter((j) => j.swap).length} recipes where every match has a known substitute.`} />
          <Toggle on={s.showCheckLabel} set={(v) => saveSettings({ showCheckLabel: v })} label={`Show CHECK LABEL (${counts('CHECK LABEL')})`} hint={STATUS_HELP['CHECK LABEL']} />
          <Toggle on={s.showUnverified} set={(v) => saveSettings({ showUnverified: v })} label={`Show UNVERIFIED (${counts('UNVERIFIED')})`} hint={STATUS_HELP.UNVERIFIED} />
          <Toggle on={s.showContains} set={(v) => saveSettings({ showContains: v })} label={`Show CONTAINS (${counts('CONTAINS')})`} hint={STATUS_HELP.CONTAINS} />
          {(s.showContains || s.showCheckLabel || s.showUnverified) && <p className={`mt-2 rounded-lg p-3 font-medium ${STATUS_STYLE.CONTAINS}`}>Lists now include recipes that did not pass your filter. Check the mark on each one.</p>}
        </>
      )}
    </>
  );
}

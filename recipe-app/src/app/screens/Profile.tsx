import { useRef, useState, type ReactNode } from 'react';
import pkg from '../../../package.json';
import type { Hue } from '../../core/hue.ts';
import { exportBackup, parseBackup, restore, type Backup } from '../backup.ts';
import { ALLERGEN_LABEL, LABEL_WARNING } from '../labels.ts';
import { saveSettings, useStore } from '../store.tsx';
import { BackButton, go, Limit, notify } from '../ui.tsx';

const Item = ({ to, title, hue, children }: { to: string; title: string; hue: Hue; children: ReactNode }) => (
  <li data-hue={hue} className="rounded-2xl bg-pill px-4">
    <a href={`#/${to}`} className="flex min-h-16 items-center gap-3 py-3">
      <span className="min-w-0 flex-1"><span className="block text-lg font-semibold text-beet">{title}</span><span className="block text-dim">{children}</span></span>
      <span aria-hidden className="text-2xl text-beet">›</span>
    </a>
  </li>
);

/** One place for everything about the user and the app. Each row shows what is set now. */
export function Profile() {
  const { settings: s, all, visible, favorites } = useStore();
  const mine = all.filter((j) => j.recipe.id.startsWith('u-')).length;
  const avoid = [...s.allergens.map((a) => ALLERGEN_LABEL[a]), ...s.custom.map((c) => c.name)];
  const limits = [s.maxCarbs !== null && `at most ${s.maxCarbs} g carbs`, s.minProtein !== null && `at least ${s.minProtein} g protein`, s.maxKcal !== null && `at most ${s.maxKcal} calories`].filter(Boolean).join(', ');
  const loose = s.showContains || s.showCheckLabel || s.showUnverified;
  return (
    <>
      <header className="head"><h1 className="h1">Profile</h1></header>
      <h2 className="h2">You</h2>
      <ul className="space-y-3">
        <Item to="allergies" hue="rose" title="Allergies">
          {avoid.length ? <>Hiding {avoid.join(', ')}. {visible.length} of {all.length} recipes shown.</> : 'No allergy filter is on.'}
          {avoid.length > 0 && loose && <span className="block font-medium text-stop">Lists include recipes that did not pass your filter.</span>}
        </Item>
        <Item to="limits" hue="teal" title="Nutrition limits">{limits ? `Per meal: ${limits}.` : 'Not set.'}</Item>
        <Item to="add" hue="plum" title="Add a recipe">{mine === 0 ? 'You have not added any.' : `You have added ${mine}.`}</Item>
      </ul>
      <h2 className="h2">App</h2>
      <ul className="space-y-3">
        <Item to="backup" hue="blue" title="Backup and restore">{s.lastExport ? `Last export: ${new Date(s.lastExport).toLocaleDateString()}.` : `Never exported. ${favorites.size + mine > 0 ? 'Your data is only on this phone.' : ''}`}</Item>
        <Item to="about" hue="teal" title="About">Version {pkg.version}, sources and licenses.</Item>
      </ul>
      <p className="mt-4 text-dim">Everything stays on this phone. No account, no tracking, no network connection.</p>
    </>
  );
}

export function Limits() {
  const { settings: s } = useStore();
  return (
    <>
      <header className="head"><BackButton /><h1 className="h1">Nutrition limits</h1></header>
      <p className="mt-2 text-dim">Per meal. Use the numbers from your doctor or dietitian. The app has no defaults. Calories and protein set the Low calorie and High protein filters. Carbs set the carb filter and sharpen Low carb.</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Limit id="carbs" label="Most carbs, g" value={s.maxCarbs} save={(v) => void saveSettings({ maxCarbs: v })} />
        <Limit id="protein" label="Least protein, g" value={s.minProtein} save={(v) => void saveSettings({ minProtein: v })} />
        <Limit id="kcal" label="Most calories" value={s.maxKcal} save={(v) => void saveSettings({ maxKcal: v })} />
      </div>
      <p className="mt-2 text-dim">Nutrition values are estimates. Do not use them to dose insulin.</p>
    </>
  );
}

type Msg = { bad: boolean; text: string } | null;
const attempt = async (set: (m: Msg) => void, f: () => Promise<string | null>) => {
  try { const text = await f(); set(text ? { bad: false, text } : null); }
  catch (e) { const m = (e as Error).message; set(/cancel/i.test(m) ? null : { bad: true, text: m }); }
};
const Result = ({ m }: { m: Msg }) => m && <p role="status" className={`mt-3 rounded-lg p-3 ${m.bad ? 'bg-stopbg text-stop' : 'bg-panel'}`}>{m.text}</p>;

/** Reads a backup file, says what is in it, and asks before it changes anything. `first`: on the first screen, where there is nothing to replace yet. */
export function Restore({ first = false }: { first?: boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const apply = async () => {
    const b = pending!;
    await restore(b); setPending(null);
    // Without a finished allergy list in the file, the first screen stays and asks for one.
    if (!b.settings?.onboarded) return first ? 'Backup restored. It has no allergy list, so choose yours below.' : 'Backup imported. Check your allergy list.';
    notify('Backup restored. Check your allergy list.');
    if (first) go('allergies');
    return null;
  };
  return (
    <>
      <button className="btn mt-3" onClick={() => file.current?.click()}>{first ? 'Restore from a backup' : 'Import backup'}</button>
      <input ref={file} id="import" type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void attempt(setMsg, async () => { setPending(null); setPending(parseBackup(await f.text())); return null; }); }} />
      {pending && (
        <div className="mt-3 rounded-lg bg-warnbg p-3 text-warn">
          <p>This file is from {new Date(pending.exportedAt).toLocaleString()} with {pending.favorites.length} favorites, {pending.recipes.length} recipes{pending.plan ? ` and ${pending.plan.length} planned meals` : ''}. {first
            ? pending.settings ? 'It also brings back your allergy list.' : 'It has no allergy list.'
            : `Importing replaces your current favorites, recipes and nutrition entries${pending.plan ? ', your meal plan and shopping list' : ''}${pending.settings ? ', and your allergy settings' : ''}.`}</p>
          <div className="mt-3 flex gap-2"><button className="btn btn-main" onClick={() => void attempt(setMsg, apply)}>{first ? 'Restore' : 'Replace my data'}</button><button className="btn" onClick={() => setPending(null)}>Cancel</button></div>
        </div>
      )}
      <Result m={msg} />
    </>
  );
}

export function BackupScreen() {
  const { settings: s, all, favorites } = useStore();
  const [msg, setMsg] = useState<Msg>(null);
  const mine = all.filter((j) => j.recipe.id.startsWith('u-')).length;
  return (
    <>
      <header className="head"><BackButton /><h1 className="h1">Backup and restore</h1></header>
      <p className="mt-2">Everything stays on this phone. Uninstalling the app deletes it. The backup file includes your allergy list, and it is not encrypted.</p>
      <p className="mt-1 text-dim">Favorites: {favorites.size}. Your recipes: {mine}. {s.lastExport ? `Last export: ${new Date(s.lastExport).toLocaleDateString()}.` : 'Never exported.'}</p>
      <p className="mt-1 text-dim">Save the file somewhere other than this phone. The app reminds you when your data has changed and the last export is two weeks old.</p>
      <button className="btn btn-main mt-3 mr-2" onClick={() => void attempt(setMsg, async () => { await exportBackup(); return 'Backup created.'; })}>Export backup</button>
      <Restore />
      <Result m={msg} />
    </>
  );
}

export const About = () => (
  <>
    <header className="head"><BackButton /><h1 className="h1">About</h1></header>
    <p className="mt-2">{LABEL_WARNING}</p>
    <p className="mt-2">Recipes: Public Domain Recipes and Based Cooking, both released under the Unlicense. The app also has recipes written by AI for it, marked on their pages and not kitchen-tested. Each recipe names its author and source. Text marked as added by this app is not from the authors.</p>
    <p className="mt-2">Some photos come from Wikimedia Commons and show a similar dish. The recipe page names the photographer and license.</p>
    <p className="mt-2">Nutrient data: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, SR Legacy and Foundation Foods. fdc.nal.usda.gov. Public domain (CC0).</p>
    <p className="mt-2 text-dim">Version {pkg.version}. No account, no tracking, no network connection.</p>
  </>
);

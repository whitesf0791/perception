import { useRef, useState } from 'react';
import pkg from '../../../package.json';
import { exportBackup, parseBackup, restore, type Backup } from '../backup.ts';
import { LABEL_WARNING } from '../labels.ts';
import { saveSettings, useStore } from '../store.tsx';

function Limit({ id, label, value, save }: { id: string; label: string; value: number | null; save: (v: number | null) => void }) {
  const [t, setT] = useState(value?.toString() ?? '');
  return <label>{label}<input id={id} className="field" inputMode="numeric" value={t} placeholder="Not set" onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); setT(v); save(v ? +v : null); }} /></label>;
}

export function SettingsScreen() {
  const { settings: s, all, favorites } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const mine = all.filter((j) => j.recipe.id.startsWith('u-')).length;
  const run = async (f: () => Promise<string | null>) => {
    try { const text = await f(); setMsg(text ? { bad: false, text } : null); }
    catch (e) { const m = (e as Error).message; setMsg(/cancel/i.test(m) ? null : { bad: true, text: m }); }
  };
  return (
    <>
      <h1 className="h1">Settings</h1>
      <h2 className="h2">Limits per meal</h2>
      <p className="text-dim">Use the numbers from your doctor or dietitian. The app has no defaults. Both appear as filters once set.</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Limit id="carbs" label="Most carbs, g" value={s.maxCarbs} save={(v) => void saveSettings({ maxCarbs: v })} />
        <Limit id="protein" label="Least protein, g" value={s.minProtein} save={(v) => void saveSettings({ minProtein: v })} />
      </div>
      <p className="mt-2 text-dim">Nutrition values are estimates. Do not use them to dose insulin.</p>

      <h2 className="h2">Backup</h2>
      <p>Everything stays on this phone. Uninstalling the app deletes it. The backup file includes your allergy list, and it is not encrypted.</p>
      <p className="mt-1 text-dim">Favorites: {favorites.size}. Your recipes: {mine}. {s.lastExport ? `Last export: ${new Date(s.lastExport).toLocaleDateString()}.` : 'Never exported.'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-main" onClick={() => void run(async () => { await exportBackup(); return 'Backup created.'; })}>Export backup</button>
        <button className="btn" onClick={() => file.current?.click()}>Import backup</button>
        <input ref={file} id="import" type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(async () => { setPending(null); setPending(parseBackup(await f.text())); return null; }); }} />
      </div>
      {pending && (
        <div className="mt-3 rounded-lg bg-warnbg p-3 text-warn">
          <p>This file is from {new Date(pending.exportedAt).toLocaleString()} with {pending.favorites.length} favorites and {pending.recipes.length} recipes. Importing replaces your current favorites, recipes and nutrition entries{pending.plan ? ', your meal plan and shopping list' : ''}{pending.settings ? ', and your allergy settings' : ''}.</p>
          <div className="mt-3 flex gap-2"><button className="btn btn-main" onClick={() => void run(async () => { await restore(pending); setPending(null); return 'Backup imported. Check your allergy list.'; })}>Replace my data</button><button className="btn" onClick={() => setPending(null)}>Cancel</button></div>
        </div>
      )}
      {msg && <p role="status" className={`mt-3 rounded-lg p-3 ${msg.bad ? 'bg-stopbg text-stop' : 'bg-panel'}`}>{msg.text}</p>}

      <h2 className="h2">About</h2>
      <p>{LABEL_WARNING}</p>
      <p className="mt-2">Recipes: Public Domain Recipes and Based Cooking, both released under the Unlicense. Each recipe names its author and source. Text marked as added by this app is not from the authors.</p>
      <p className="mt-2">Some photos come from Wikimedia Commons and show a similar dish. The recipe page names the photographer and license.</p>
      <p className="mt-2">Nutrient data: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, SR Legacy and Foundation Foods. fdc.nal.usda.gov. Public domain (CC0).</p>
      <p className="mt-2 text-dim">Version {pkg.version}. No account, no tracking, no network connection.</p>
    </>
  );
}

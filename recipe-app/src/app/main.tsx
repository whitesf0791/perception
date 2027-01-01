import { App as Native } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { cuisinesOf } from '../core/filter.ts';
import { cuisineHue } from '../core/hue.ts';
import { useBackupDue } from './backup.ts';
import { Allergies } from './screens/Allergies.tsx';
import { Browse, Favorites } from './screens/Browse.tsx';
import { Detail } from './screens/Detail.tsx';
import { Edit, Paste } from './screens/Edit.tsx';
import { NutritionEdit } from './screens/NutritionEdit.tsx';
import { PickMeal, Plan } from './screens/Plan.tsx';
import { About, BackupScreen, Limits, Profile } from './screens/Profile.tsx';
import { Shopping } from './screens/Shopping.tsx';
import { StoreProvider, useStore } from './store.tsx';
import { closeSheet, Icon, Snackbar, Star, useRoute } from './ui.tsx';
import './style.css';

const TABS = [['', 'Browse', 'browse', 'rose'], ['favorites', 'Favorites', null, 'plum'], ['plan', 'Plan', 'plan', 'teal'], ['profile', 'Profile', 'profile', 'blue']] as const;

function Shell() {
  const route = useRoute();
  const { settings, byId } = useStore();
  const due = useBackupDue();
  const [page = '', id = ''] = route.split('/');
  if (!settings.onboarded) return <div data-hue="rose" className="h-full bg-head pt-[var(--safe-area-inset-top,env(safe-area-inset-top))]"><main className="h-full overflow-y-auto bg-bg"><div className="mx-auto max-w-2xl px-4 pt-4 pb-8"><Allergies first /></div></main></div>;
  const screen =
    page === 'recipe' ? <Detail key={id} id={id} /> : page === 'edit' ? <Edit key={id} id={id} /> : page === 'nutrition' ? <NutritionEdit key={id} id={id} />
      : page === 'favorites' ? <Favorites /> : page === 'allergies' ? <Allergies /> : page === 'add' ? <Edit key="new" /> : page === 'paste' ? <Paste /> : page === 'profile' ? <Profile /> : page === 'limits' ? <Limits /> : page === 'backup' ? <BackupScreen /> : page === 'about' ? <About />
        : page === 'plan' ? <Plan week={id} /> : page === 'pick' ? <PickMeal date={id} /> : page === 'shopping' ? <Shopping week={id} /> : null;
  const tab = page === 'shopping' || page === 'pick' ? 'plan' : page === 'add' || page === 'paste' ? '' : ['allergies', 'limits', 'backup', 'about'].includes(page) ? 'profile' : page;
  const recipe = page === 'recipe' ? byId.get(id)?.recipe : undefined;
  const hue = recipe ? cuisineHue(cuisinesOf(recipe)[0]) : TABS.find(([k]) => k === tab)?.[3] ?? 'rose';
  return (
    // The top inset sits outside the scrolling area, so pages never slide under the clock. It takes the color of the header.
    <div data-hue={hue} className="flex bg-head h-full flex-col pt-[var(--safe-area-inset-top,env(safe-area-inset-top))]">
      {/* Browse stays mounted so its search and scroll position survive opening a recipe. */}
      <main hidden={!!screen} className="min-h-0 flex-1 overflow-y-auto bg-bg"><div className="mx-auto max-w-2xl px-4 pt-4 pb-8"><Browse /></div></main>
      {screen && <main key={route} className="min-h-0 flex-1 overflow-y-auto bg-bg"><div className="mx-auto max-w-2xl px-4 pt-4 pb-8">{screen}</div></main>}
      <div className="relative"><Snackbar /><nav className="flex border-t border-line bg-bg pb-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom))]">
        {TABS.map(([k, label, icon, h]) => (
          <a key={k} data-hue={h} href={`#/${k}`} aria-current={tab === k ? 'page' : undefined} className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs ${tab === k ? 'font-bold text-beet' : 'font-medium text-dim'}`}><span className={`relative flex h-8 w-16 items-center justify-center rounded-full text-beet ${tab === k ? 'bg-pill' : ''}`}>{icon ? <Icon name={icon} /> : <Star on={tab === k} />}{k === 'profile' && due && <span className="absolute top-1 right-4 size-2.5 rounded-full bg-stop"><span className="sr-only">Backup due. </span></span>}</span><span>{label}</span></a>
        ))}
      </nav></div>
    </div>
  );
}

const Message = ({ children }: { children: ReactNode }) => <main className="p-6 pt-20 text-lg">{children}</main>;

class Guard extends Component<{ children: ReactNode }, { error: string | null }> {
  override state = { error: null };
  static getDerivedStateFromError(e: unknown) { return { error: String(e) }; }
  override render() { return this.state.error ? <Message>The app hit an error and stopped so that it does not show unfiltered recipes. Close and reopen it. Details: {this.state.error}</Message> : this.props.children; }
}

if (Capacitor.isNativePlatform()) void Native.addListener('backButton', ({ canGoBack }) => { if (closeSheet()) return; if (canGoBack) history.back(); else void Native.exitApp(); });

createRoot(document.getElementById('root')!).render(
  <Guard>
    <StoreProvider loading={<Message>Checking recipes…</Message>} failed={(e) => <Message>Your saved allergy settings could not be read, so no recipes are shown. Restart the app. Details: {e}</Message>}>
      <Shell />
    </StoreProvider>
  </Guard>,
);

import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, iso, toDate, weekStart } from '../core/dates.ts';
import { SLOTS, type PlanEntry } from '../core/types.ts';
import { db } from './db.ts';

/** First weekday in the phone's region: Sunday in the US, Monday in most of Europe. */
export const FIRST_DAY: number = (() => {
  try {
    const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const d = l.getWeekInfo?.().firstDay ?? l.weekInfo?.firstDay;
    if (d) return d % 7;
  } catch { /* use the fallback */ }
  return /-US$|^en$/.test(navigator.language) ? 0 : 1;
})();

export const today = () => iso(new Date());
/** The week a link names, or the current one. */
export const weekFrom = (s: string) => weekStart(/^\d{4}-\d\d-\d\d$/.test(s) ? s : today(), FIRST_DAY);
export const dayName = (d: string) => (d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : toDate(d).toLocaleDateString(undefined, { weekday: 'long' }));
export const shortDate = (d: string) => toDate(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export const usePlan = (from: string, to: string) =>
  useLiveQuery(async () => (await db.plan.where('date').between(from, to, true, true).toArray()).sort((a, b) => a.date.localeCompare(b.date) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || a.id.localeCompare(b.id)), [from, to]);

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const saveEntry = (e: PlanEntry) => db.plan.put(e);
/** Removes a planned meal together with its ticks on the shopping list. Returns a function that puts both back. */
export const dropEntry = (id: string) => db.transaction('rw', db.plan, db.got, async () => {
  const entry = await db.plan.get(id), ticks = await db.got.where('id').startsWith(`${id}:`).toArray();
  await db.plan.delete(id); await db.got.bulkDelete(ticks.map((t) => t.id));
  return () => db.transaction('rw', db.plan, db.got, async () => { if (entry) await db.plan.put(entry); await db.got.bulkPut(ticks); });
});

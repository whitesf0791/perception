/** Calendar dates as YYYY-MM-DD in local time. Never goes through UTC, which would shift the day. */
const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Noon avoids the hour that daylight saving skips or repeats. */
export const toDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y!, m! - 1, d!, 12); };
export const addDays = (s: string, n: number) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
/** `first` is the weekday a week starts on: 0 Sunday, 1 Monday, 6 Saturday. */
export const weekStart = (s: string, first: number) => addDays(s, -((toDate(s).getDay() - first + 7) % 7));
export const weekDays = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

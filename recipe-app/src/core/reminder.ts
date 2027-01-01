/** Decides when to remind about a backup. Pure, so the dates can be tested. */
export const REMIND_DAYS = 14;
export const SNOOZE_DAYS = 7;
const DAY = 86_400_000;

export interface BackupState {
  favorites: number; recipes: number; planned: number;
  lastExport: string | null;
  /** Fingerprint of the data in the last export. Null if that export came from a version that did not save one. */
  exportMark: string | null;
  mark: string;
  remindAfter: string | null;
}

/** Short fingerprint of the user's data. Equal data gives an equal mark. */
export function fingerprint(data: unknown): string {
  const s = JSON.stringify(data);
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); }
  return `${s.length.toString(36)}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}

/** `never`: nothing was ever exported. `changed`: data changed since an old export. `old`: an old export, and no way to tell what changed. */
export function backupDue(s: BackupState, now: number): 'never' | 'changed' | 'old' | null {
  // More than a full snooze ahead means the phone's clock was wrong when it was set.
  const wait = s.remindAfter ? Date.parse(s.remindAfter) - now : 0;
  if (wait > 0 && wait <= SNOOZE_DAYS * DAY) return null;
  if (!s.lastExport) return s.recipes > 0 || s.favorites + s.planned >= 3 ? 'never' : null;
  if (s.exportMark === s.mark || now - Date.parse(s.lastExport) < REMIND_DAYS * DAY) return null;
  return s.exportMark ? 'changed' : 'old';
}
export const snoozeUntil = (now: number) => new Date(now + SNOOZE_DAYS * DAY).toISOString();

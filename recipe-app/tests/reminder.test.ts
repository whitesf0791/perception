import { describe, expect, it } from 'vitest';
import { backupDue, fingerprint, snoozeUntil, type BackupState } from '../src/core/reminder.ts';

const now = Date.parse('2027-02-01T12:00:00Z'), ago = (d: number) => new Date(now - d * 86_400_000).toISOString();
const st = (p: Partial<BackupState>): BackupState => ({ favorites: 0, recipes: 0, planned: 0, lastExport: null, exportMark: null, mark: 'b', remindAfter: null, ...p });

describe('backup reminder', () => {
  it('stays quiet until there is something to lose', () => {
    expect(backupDue(st({}), now)).toBeNull();
    expect(backupDue(st({ favorites: 2 }), now)).toBeNull();
    expect(backupDue(st({ favorites: 2, planned: 1 }), now)).toBe('never');
    expect(backupDue(st({ recipes: 1 }), now)).toBe('never');
  });
  it('after an export, waits two weeks and needs a change', () => {
    expect(backupDue(st({ lastExport: ago(13), exportMark: 'a' }), now)).toBeNull();
    expect(backupDue(st({ lastExport: ago(14), exportMark: 'a' }), now)).toBe('changed');
    expect(backupDue(st({ lastExport: ago(400), exportMark: 'b' }), now)).toBeNull();
  });
  it('handles exports made before marks were saved', () => {
    expect(backupDue(st({ lastExport: ago(1), recipes: 3 }), now)).toBeNull();
    expect(backupDue(st({ lastExport: ago(20), recipes: 3 }), now)).toBe('old');
  });
  it('can be put off for a week, but not by a wrong clock', () => {
    const s = st({ recipes: 1, remindAfter: snoozeUntil(now) });
    expect(backupDue(s, now)).toBeNull();
    expect(backupDue(s, now + 6.9 * 86_400_000)).toBeNull();
    expect(backupDue(s, now + 7 * 86_400_000)).toBe('never');
    expect(backupDue({ ...s, remindAfter: '2035-01-01T00:00:00Z' }, now)).toBe('never');
    expect(backupDue({ ...s, remindAfter: 'nonsense' }, now)).toBe('never');
  });
  it('fingerprints change with the data', () => {
    expect(fingerprint({ a: [1, 2] })).toBe(fingerprint({ a: [1, 2] }));
    expect(fingerprint({ a: [1, 2] })).not.toBe(fingerprint({ a: [2, 1] }));
  });
});

/**
 * Reads data/additions/*.txt: descriptions, estimated servings and times, unlisted ingredients, typical amounts, missing steps,
 * tips and corrections written for this app. They are stored apart from the author's text and never mixed into it.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Added, Recipe } from '../src/core/types.ts';
import { ROOT } from './sources.ts';

const DIR = path.join(ROOT, 'data/additions');
const LISTS = { i: 'ingredients', a: 'amounts', s: 'steps', n: 'tips', '!': 'corrections' } as const;
export const emptyAdded = (): Added => ({ description: null, servings: null, prepMinutes: null, cookMinutes: null, cuisines: [], ingredients: [], amounts: [], steps: [], tips: [], corrections: [] });

export function parseAdditions(text: string, file: string): Map<string, Added> {
  const out = new Map<string, Added>();
  let cur: Added | null = null;
  text.split('\n').forEach((raw, n) => {
    const line = raw.trim();
    if (!line) return;
    const fail = (why: string): never => { throw new Error(`${file}:${n + 1}: ${why}: ${line.slice(0, 80)}`); };
    const [, key, value] = /^(\S)\s+(.+)$/.exec(line) ?? fail('cannot read line');
    if (key === '#') { if (out.has(value!)) fail('listed twice'); out.set(value!, (cur = emptyAdded())); return; }
    if (!cur) return fail('no recipe above this line');
    if (/\bsafe(ly|r|st|ty)?\b/i.test(value!)) fail('uses the word the app never uses');
    if (key === 'd') { if (cur.description) fail('second description'); cur.description = value!; }
    else if (key === 'v') { if (!/^\d+$/.test(value!)) fail('servings must be one number'); cur.servings = +value!; }
    else if (key === 'c') cur.cuisines.push(...value!.split(' '));
    else if (key === 't') { const m = /^(\d+)\/(\d+)$/.exec(value!) ?? fail('time must be prep/cook'); cur.prepMinutes = +m[1]!; cur.cookMinutes = +m[2]!; }
    else if (key! in LISTS) cur[LISTS[key as keyof typeof LISTS]].push(value!);
    else fail('unknown kind of line');
  });
  return out;
}

export function loadAdditions(): Map<string, Added> {
  const all = new Map<string, Added>();
  for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.txt')).sort()) for (const [id, a] of parseAdditions(fs.readFileSync(path.join(DIR, f), 'utf8'), f)) {
    const old = all.get(id);
    if (!old) all.set(id, a);
    else if (f === 'cuisines.txt') old.cuisines = a.cuisines;
    else throw new Error(`${f}: ${id} is also in another file`);
  }
  return all;
}

/** Fills only what the source leaves open. Returns the names of additions that were dropped because the source has its own value. */
export function attach(r: Recipe, a: Added): string[] {
  const dropped: string[] = [];
  const added = { ...a };
  if (r.servings && a.servings) { added.servings = null; dropped.push('servings'); }
  if (a.prepMinutes !== null && r.prepMinutes !== null && r.cookMinutes !== null) { added.prepMinutes = added.cookMinutes = null; dropped.push('time'); }
  // A source that only says "asian" leaves the country open.
  if (r.cuisines.some((c) => c !== 'asian') && a.cuisines.length) { added.cuisines = []; dropped.push('cuisines'); }
  r.added = added;
  return dropped;
}

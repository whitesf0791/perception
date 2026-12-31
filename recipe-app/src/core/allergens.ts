import type { Added, Allergen, Field, Recipe, Status } from './types.ts';
import { ALLERGENS } from './types.ts';
import { ALLERGEN_WORDS, ENTRIES, MAX_PHRASE, NEUTRAL_STEMS, REAL_WORDS, type Entry } from './lexicon.ts';
import { judgeRaw, rawGroup } from './raw.ts';
import { editDistance, tokenize, type Token } from './text.ts';

export interface Trigger {
  /** INFO never affects the result: it shows, for example, which step cooks the onion. */
  status: Exclude<Status, 'NO MATCH FOUND'> | 'INFO';
  /** Empty means it applies to every allergen. */
  allergens: Allergen[];
  /** Exact words in the recipe that caused this. */
  text: string;
  /** The whole line, for context. */
  line: string;
  field: Field;
  why: string;
  compound?: boolean;
  via?: string;
}

export interface CustomTerm { name: string; synonyms: string[] }
export interface Selection { allergens: Allergen[]; custom: CustomTerm[] }

export const strip = (s: string) =>
  s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\]\([^)]*\)/g, '] ').replace(/https?:\/\/\S+/g, ' ').replace(/<[^>]+>/g, ' ');

const fuzzyMemo = new Map<string, Entry | null>();
function fuzzy(t: Token): Entry | null {
  let e = fuzzyMemo.get(t.stem);
  if (e === undefined) fuzzyMemo.set(t.stem, (e = findNear(t)));
  return e;
}

/** Set of letters as bits. One edit changes at most two letters, so very different sets can be skipped cheaply. */
const letters = (w: string) => { let b = 0; for (let i = 0; i < w.length; i++) b |= 1 << (w.charCodeAt(i) & 31); return b; };
const bits = (n: number) => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
let targets: { stem: string; entry: Entry; mask: number }[] | null = null;

function findNear(t: Token): Entry | null {
  if (t.stem.length < 5 || REAL_WORDS.has(t.stem)) return null;
  const max = t.stem.length >= 8 ? 2 : 1;
  targets ??= ALLERGEN_WORDS.filter((w) => w.stem.length >= 5).map((w) => ({ ...w, mask: letters(w.stem) }));
  const mask = letters(t.stem);
  for (const w of targets) if (Math.abs(w.stem.length - t.stem.length) <= max && bits(mask ^ w.mask) <= 2 * max && editDistance(t.stem, w.stem, max) <= max) return w.entry;
  return null;
}

/** Scans one line. Ingredient lines are strict: any word that is neither a known food nor a neutral word is reported. */
export function scanLine(input: string, field: Field): Trigger[] {
  const line = strip(input);
  const toks = tokenize(line);
  const out: Trigger[] = [];
  const list = field === 'ingredients';
  let foods = 0;
  for (let i = 0; i < toks.length; ) {
    let hit: Entry | undefined;
    let len = 0;
    for (let n = Math.min(MAX_PHRASE, toks.length - i); n > 0; n--) {
      const span = toks.slice(i, i + n);
      if (span.some((t, k) => k > 0 && !t.glued)) continue;
      hit = ENTRIES.get(span.map((t) => t.stem).join(' '));
      if (hit) { len = n; break; }
    }
    const t = toks[i]!;
    const text = line.slice(t.start, toks[i + Math.max(len, 1) - 1]!.end);
    if (hit) {
      foods++;
      const live = list || !hit.listOnly;
      const base = { text, line: line.trim(), field };
      if (live && hit.contains.length) out.push({ ...base, status: 'CONTAINS', allergens: hit.contains, why: hit.phrase, compound: hit.compound });
      if (live && hit.check.length) out.push({ ...base, status: 'CHECK LABEL', allergens: hit.check, why: `${hit.phrase}: ingredients vary by product`, compound: hit.compound });
      if (hit.vague && list) out.push({ ...base, status: 'UNVERIFIED', allergens: [], why: 'does not name a specific ingredient' });
      i += len;
      continue;
    }
    if (!NEUTRAL_STEMS.has(t.stem) && t.stem.length > 1) {
      const near = fuzzy(t);
      if (list) out.push({ status: 'UNVERIFIED', allergens: [], text, line: line.trim(), field, why: near ? `unrecognized; possibly "${near.phrase}"` : 'unrecognized word' });
      else if (near) out.push({ status: 'UNVERIFIED', allergens: near.contains, text, line: line.trim(), field, why: `possible misspelling of "${near.phrase}"` });
    }
    i++;
  }
  if (list && toks.length && !foods && !out.length) {
    out.push({ status: 'UNVERIFIED', allergens: [], text: line.trim(), line: line.trim(), field, why: 'no ingredient recognized in this line' });
  }
  return out;
}

export type Scannable = Pick<Recipe, 'title' | 'description' | 'ingredients' | 'directions' | 'notes'> & { added?: Added };

export function recipeLines(r: Scannable): { field: Field; text: string }[] {
  return [
    { field: 'title', text: r.title },
    ...r.description.split('\n').filter(Boolean).map((text) => ({ field: 'description' as const, text })),
    ...r.ingredients.flatMap((g) => [
      ...(g.name ? [{ field: 'notes' as const, text: g.name }] : []),
      ...g.items.map((text) => ({ field: 'ingredients' as const, text })),
    ]),
    ...r.directions.map((text) => ({ field: 'directions' as const, text })),
    ...r.notes.map((text) => ({ field: 'notes' as const, text })),
  ];
}

/** `strict` lines are ingredient lines, where every word must be known. */
export function addedLines(a: Added): { text: string; strict: boolean }[] {
  return [
    ...a.ingredients.map((text) => ({ text, strict: true })),
    ...[a.description, ...a.amounts, ...a.steps, ...a.tips, ...a.corrections].filter((x) => x !== null).map((text) => ({ text, strict: false })),
  ];
}

/**
 * The app's own additions are scanned like the recipe, but they can only make a result stricter.
 * Whether onion or garlic is cooked is decided by the author's directions alone; one that only an addition names is UNVERIFIED.
 */
function scanAdded(a: Added, known: Set<string>): Trigger[] {
  return addedLines(a).flatMap((l) => scanLine(l.text, l.strict ? 'ingredients' : 'notes').flatMap((t) => {
    const raw = t.allergens.filter((x) => x === 'rawonion' || x === 'rawgarlic'), rest = t.allergens.filter((x) => x !== 'rawonion' && x !== 'rawgarlic');
    if (!raw.length || t.status !== 'CONTAINS') return [{ ...t, field: 'added' as const }];
    const fresh = raw.filter((x) => l.strict || !known.has(rawGroup(x, t.text)));
    return [
      ...(rest.length ? [{ ...t, allergens: rest, field: 'added' as const }] : []),
      ...(fresh.length ? [{ ...t, allergens: fresh, status: 'UNVERIFIED' as const, field: 'added' as const, why: 'cannot tell whether it is cooked' }] : []),
    ];
  }));
}

export function scanRecipe(r: Scannable): Trigger[] {
  const out = recipeLines(r).flatMap((l) => scanLine(l.text, l.field));
  if (!r.ingredients.some((g) => g.items.length)) {
    out.push({ status: 'UNVERIFIED', allergens: [], text: r.title, line: r.title, field: 'ingredients', why: 'recipe has no ingredient list' });
  }
  const known = new Set(out.filter((t) => t.status === 'CONTAINS').flatMap((t) => t.allergens.flatMap((a) => (a === 'rawonion' || a === 'rawgarlic' ? [rawGroup(a, t.text)] : []))));
  const judged = judgeRaw(out, r.ingredients.flatMap((g) => g.items), r.directions);
  return r.added ? [...judged, ...scanAdded(r.added, known)] : judged;
}

/** Adds triggers inherited through links to other recipes, however deep. A link that cannot be resolved is UNVERIFIED. */
export function scanWithLinks(r: Recipe, byId: Map<string, Recipe>): Trigger[] {
  const out = scanRecipe(r);
  const seen = new Set([r.id]);
  const queue = [...r.links];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const linked = byId.get(id);
    if (!linked) {
      out.push({ status: 'UNVERIFIED', allergens: [], text: id, line: `linked recipe: ${id}`, field: 'ingredients', why: 'linked recipe is not available' });
      continue;
    }
    out.push(...scanRecipe(linked).map((t) => ({ ...t, via: linked.title })));
    queue.push(...linked.links);
  }
  return out;
}

function scanCustom(r: Scannable, term: CustomTerm): Trigger[] {
  const phrases = [term.name, ...term.synonyms].map((p) => tokenize(p).map((t) => t.stem)).filter((p) => p.length);
  const out: Trigger[] = [];
  for (const { field, text } of [...recipeLines(r), ...(r.added ? addedLines(r.added).map((l) => ({ field: 'added' as const, text: l.text })) : [])]) {
    const line = strip(text);
    const toks = tokenize(line);
    // Custom terms ignore masks on purpose: "coconut" must match "coconut milk".
    for (let i = 0; i < toks.length; i++) for (const p of phrases) {
      if (p.every((s, k) => toks[i + k]?.stem === s)) {
        out.push({ status: 'CONTAINS', allergens: [], text: line.slice(toks[i]!.start, toks[i + p.length - 1]!.end), line: line.trim(), field, why: `your term "${term.name}"` });
      }
    }
  }
  return out;
}

const RANK: Record<Trigger['status'] | 'NO MATCH FOUND', number> = { INFO: 0, 'NO MATCH FOUND': 0, UNVERIFIED: 1, 'CHECK LABEL': 2, CONTAINS: 3 };

/** Overall status is the worst one across everything selected. `triggers` holds only what is relevant to the selection. */
export function evaluate(all: Trigger[], sel: Selection, recipes: Scannable[]): { status: Status; triggers: Trigger[] } {
  if (!sel.allergens.length && !sel.custom.length) return { status: 'NO MATCH FOUND', triggers: [] };
  const triggers = all.filter((t) => (t.status === 'UNVERIFIED' && !t.allergens.length) || t.allergens.some((a) => sel.allergens.includes(a)) || (sel.custom.length > 0 && t.compound && t.status !== 'INFO'));
  const shown = triggers.map((t) =>
    t.status === 'CONTAINS' && !t.allergens.some((a) => sel.allergens.includes(a)) ? { ...t, status: 'CHECK LABEL' as const, why: `${t.why}: may contain your custom term` } : t);
  for (const term of sel.custom) for (const r of recipes) shown.push(...scanCustom(r, term));
  let status: Status = 'NO MATCH FOUND';
  for (const t of shown) if (t.status !== 'INFO' && RANK[t.status] > RANK[status]) status = t.status;
  return { status, triggers: shown };
}

export { ALLERGENS };

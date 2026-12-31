import { parse as yaml } from 'yaml';
import type { IngredientGroup, Kind, Recipe, RecipeSource } from '../src/core/types.ts';

/** Links that only mention another dish and are not part of the recipe. Reviewed by hand. */
const IGNORED_LINKS: Record<string, string[]> = { 'garam-masala': ['lamb-biriyani'] };

export interface ParseResult { recipe: Recipe; warnings: string[]; credits: string[] }

const CUISINES = new Set(`american argentinian asian australian austrian belgian brazilian british chinese cypriot danish dutch egyptian english ethiopian filipino finnish french german greek hungarian indian indonesian irish israeli italian jamaican japanese korean lebanese mediterranean mexican mughlai new-zealand nordic norwegian palestinian persian peruvian polish portuguese quebec romanian russian scottish serbian spanish swedish swiss thai tunisian turkish ukrainian uzbek venezuelan vietnamese yucatecan moroccan medieval cajun croatian bulgarian syrian georgian dominican caribbean`.split(/\s+/));
const MEALS: Record<string, string> = { breakfast: 'breakfast', lunch: 'lunch', supper: 'dinner', dinner: 'dinner', snack: 'snack' };

export function minutes(s: string): number | null {
  const t = s.toLowerCase().replace(/½/g, '.5').replace(/(\d+)\s*:\s*(\d\d)\s*h?/g, (_, h, m) => `${h} h ${m} min`);
  let total = 0;
  let found = false;
  // Upper end of a range, so a time filter never under-promises.
  const re = /(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|—|to|~)\s*(\d+(?:[.,]\d+)?))?\s*(days?|d\b|h(?:ou)?rs?|h\b|m(?:in(?:ute)?s?)?\b)/g;
  for (const m of t.matchAll(re)) {
    const v = parseFloat((m[2] ?? m[1]!).replace(',', '.'));
    total += v * (m[3]!.startsWith('d') ? 1440 : m[3]!.startsWith('h') ? 60 : 1);
    found = true;
  }
  return found ? Math.round(total) : null;
}

/** Only a bare count or range of people counts as servings. "2 loaves" or "varies" does not. */
export function servings(s: string): { min: number; max: number } | null {
  const m = /^\s*~?\s*(\d+)(?:\s*(?:-|–|—|to|~)\s*(\d+))?\s*(?:hearty )?(?:people|persons?|servings?|portions?|adults?)?\s*\.?\s*$/i.exec(s);
  if (!m) return null;
  const min = +m[1]!, max = +(m[2] ?? m[1]!);
  return min > 0 && max >= min ? { min, max } : null;
}

const OVERRIDES: Record<string, Kind> = {};
export function setKindOverrides(o: Record<string, Kind>) { Object.assign(OVERRIDES, o); }

function kindOf(id: string, tags: string[]): Kind {
  const has = (...t: string[]) => t.some((x) => tags.includes(x));
  if (OVERRIDES[id]) return OVERRIDES[id];
  if (has('drink', 'alcohol', 'liquor', 'cocktail', 'mead', 'wine-making', 'tea')) return 'drink';
  if (has('sauce', 'spread', 'jam', 'syrup', 'spice', 'dip', 'dressing', 'condiment', 'topping')) return 'condiment';
  if (has('dessert', 'cookies', 'cake', 'icecream', 'pudding', 'sweet', 'meringue', 'muffins')) return 'dessert';
  if (has('stock', 'dough')) return 'component';
  if (has('breakfast')) return 'breakfast';
  if (has('bread', 'sourdough')) return 'component';
  if (has('side')) return 'side';
  if (has('snack')) return 'snack';
  return 'meal';
}

const clean = (s: string) => s.replace(/\*\*|__|(?<!\w)[*_](?=\S)|(?<=\S)[*_](?!\w)/g, '').replace(/<br\s*\/?>/gi, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const delink = (s: string) => clean(s.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'));

/** List items, with wrapped and nested lines handled. Plain paragraphs become their own entry. */
function blocks(lines: string[]): { text: string; list: boolean }[] {
  const out: { text: string; list: boolean }[] = [];
  let open = false;
  for (const l of lines) {
    if (!l.trim()) { open = false; continue; }
    const m = /^\s*(?:[-*+•]|\d+[.)])\s+(.*)$/.exec(l) ?? /^\s*[-*•](?=[^\s*-])(.*)$/.exec(l);
    if (m) { if (m[1]!.trim()) out.push({ text: m[1]!, list: true }); open = true; }
    else if (/^\s*(\||---|<!--)/.test(l) && !/\w/.test(l)) open = false;
    else if (out.length && (open)) out[out.length - 1]!.text += ' ' + l.trim();
    else { out.push({ text: l.trim(), list: false }); open = true; }
  }
  return out;
}

export function parseRecipe(id: string, md: string, source: Omit<RecipeSource, 'author'>, authors: Map<string, string>): ParseResult {
  const warnings: string[] = [];
  const text = md.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const fmm = /^---\n([\s\S]*?)\n---[ \t]*\n?/.exec(text);
  if (!fmm) throw new Error('no front matter');
  const fm = yaml(fmm[1]!) as Record<string, unknown>;
  if (!fm.title) throw new Error('no title');
  if (/\uFFFD/.test(text)) warnings.push('broken character encoding');
  const tags = [...new Set((Array.isArray(fm.tags) ? fm.tags : []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))];

  type Section = 'pre' | 'ingredients' | 'directions' | 'notes';
  let section: Section = 'pre';
  let depth = 0;
  const groups: { name: string | null; lines: string[] }[] = [];
  const pre: string[] = [], notes: { head: string | null; lines: string[] }[] = [];
  const dir: { head: string | null; lines: string[] }[] = [];
  let sawDirections = false;
  for (const line of text.slice(fmm[0].length).split('\n')) {
    const h = /^(#{1,6})\s+(.*?)\s*:?\s*$/.exec(line);
    if (h) {
      const lvl = h[1]!.length, name = clean(h[2]!);
      const isIng = /^(based )?ingredients?\b|^spice blend|ingredients$/i.test(name) && !/snoot/i.test(name);
      const isDir = /\b(directions?|instructions?|method|preparation)\b|^(cooking|frying|serving)$/i.test(name);
      if (lvl <= 2 || section === 'pre' || lvl < depth) {
        depth = lvl;
        if (isIng) { section = 'ingredients'; groups.push({ name: /^ingredients$/i.test(name) ? null : name, lines: [] }); }
        else if (isDir) { section = 'directions'; sawDirections = true; dir.push({ head: /^directions$/i.test(name) ? null : name, lines: [] }); }
        else if (/^description$/i.test(name)) section = 'pre';
        else { section = 'notes'; notes.push({ head: name, lines: [] }); }
      } else if (/^notes?$|^a note/i.test(name)) notes.push({ head: name, lines: [] }), section = section === 'ingredients' ? 'notes' : section;
      else if (section === 'ingredients') groups.push({ name, lines: [] });
      else if (section === 'directions') dir.push({ head: name, lines: [] });
      else notes.push({ head: name, lines: [] });
      continue;
    }
    if (section === 'pre') pre.push(line);
    else if (section === 'ingredients') groups.at(-1)!.lines.push(line);
    else if (section === 'directions') dir.at(-1)!.lines.push(line);
    else notes.at(-1)!.lines.push(line);
  }

  let prep: string | null = null, cook: string | null = null, srv: string | null = null;
  const desc: string[] = [];
  for (const l of pre) {
    const t = l.replace(/^\s*[-*]\s*/, '').replace(/[\u{1F300}-\u{1FAFF}\u2300-\u23FF\uFE0F\u200D]/gu, '').trim();
    let m: RegExpExecArray | null;
    if ((m = /^\**prep(?:aration)?(?: time)?\**\s*:\s*(.*)$/i.exec(t))) prep = m[1]!;
    else if ((m = /^\**cook(?:ing)?(?: time)?\**\s*:\s*(.*)$/i.exec(t))) cook = m[1]!;
    else if ((m = /^\**(?:servings?|serves|yields?|portions?)\**\s*:\s*(.*)$/i.exec(t))) srv = m[1]!;
    else desc.push(l);
  }

  const raw = (ls: string[]) => blocks(ls);
  const extraNotes: string[] = [];
  const ingredients: IngredientGroup[] = [];
  const links = new Set<string>();
  const collect = (s: string) => { for (const m of s.matchAll(/(?<!!)\[[^\]]*\]\(\/(?!pix|tags|index)([\w-]+)\/?\)/g)) if (m[1] !== id && !IGNORED_LINKS[id]?.includes(m[1]!)) links.add(m[1]!); };
  for (const g of groups) {
    const items: string[] = [];
    let name = g.name;
    const flush = () => { if (items.length) ingredients.push({ name, items: items.splice(0) }); };
    for (const b of raw(g.lines)) {
      collect(b.text);
      const t = delink(b.text);
      if (!t) continue;
      if (b.list && ((t.length < 60 && /:$/.test(t)) || /^for the [a-z ]+$/i.test(t))) { flush(); name = t.replace(/:$/, ''); }
      else if (b.list) items.push(t);
      else if (t.length < 60 && /:$/.test(t)) { flush(); name = t.slice(0, -1); }
      else extraNotes.push(t);
    }
    flush();
  }
  const directions: string[] = [];
  for (const d of dir) {
    if (d.head) directions.push(`${d.head}:`);
    for (const b of raw(d.lines)) { collect(b.text); const t = delink(b.text); if (t) directions.push(t); }
  }
  const noteLines = [...extraNotes, ...notes.flatMap((n) => [...(n.head ? [`${n.head}:`] : []), ...raw(n.lines).map((b) => delink(b.text))])].filter(Boolean);

  if (!ingredients.length) warnings.push('no ingredients parsed');
  if (!sawDirections || !directions.length) warnings.push('no directions parsed');
  const sv = srv ? servings(srv) : null;
  if (srv && !sv) warnings.push(`servings not usable: "${srv}"`);
  if (srv === null) warnings.push('servings missing');
  if (prep && minutes(prep) === null) warnings.push(`prep time not usable: "${prep}"`);
  if (cook && minutes(cook) === null) warnings.push(`cook time not usable: "${cook}"`);

  const authorKey = fm.author ? String(fm.author) : '';
  // Anything crediting an outside publisher needs a rights decision before it ships.
  const credits = [...text.slice(fmm[0].length).matchAll(/[^\n.]*(?:https?:\/\/[^\s)]+|recipe (?:taken )?from|adapted from|originally published|credits? to|inspired by)[^\n]*/gi)].map((m) => clean(m[0]));

  const recipe: Recipe = {
    id, title: String(fm.title).trim(), description: desc.map(delink).join('\n').replace(/\n{2,}/g, '\n').trim(), tags,
    kind: kindOf(id, tags),
    cuisines: tags.map((t) => t.replace(/ /g, '-')).filter((t) => CUISINES.has(t)),
    meals: [...new Set(tags.flatMap((t) => MEALS[t] ?? []))],
    prepMinutes: prep ? minutes(prep) : null, cookMinutes: cook ? minutes(cook) : null,
    servings: sv, servingsRaw: srv, ingredients, directions, notes: noteLines, links: [...links],
    image: /!\[[^\]]*\]\(\/pix\/([^)\s]+)/.exec(text)?.[1] ?? null,
    source: { ...source, author: authors.get(authorKey) ?? (authorKey || 'Unknown (not credited in source)') },
  };
  return { recipe, warnings, credits };
}

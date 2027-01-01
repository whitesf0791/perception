/**
 * Splits pasted recipe text into the fields of the recipe form. It only sorts lines; it never rewrites or adds any.
 * A line it cannot place goes to the notes, which the allergy check also reads. Anything left out is listed in `skipped`.
 */
export interface Pasted {
  title: string; description: string; prep: number | null; cook: number | null; servings: number | null;
  ingredients: string[]; directions: string[]; notes: string[]; url: string;
  /** Lines left out: page buttons, and sections such as nutrition or comments. Shown to the user. */
  skipped: string[];
}

const H = (words: string) => new RegExp(String.raw`^(?:the\s+)?(?:${words})\s*(?:\([^)]*\))?\s*:?\s*$`, 'i');
const ING = H(String.raw`(?:recipe\s+)?ingredients?(?:\s+list)?|what you(?:'|’)?(?:ll)?\s+need|you will need|shopping list`);
const DIR = H(String.raw`directions?|instructions?|method|preparation|steps|how to (?:make|cook|prepare)(?: it| this)?|cooking (?:directions|instructions|steps)`);
const NOTE = H(String.raw`(?:recipe\s+|cook(?:'|’)?s\s+|chef(?:'|’)?s\s+)?(?:notes?|tips?)(?:\s+(?:and|&)\s+(?:notes?|tips?))?|storage|substitutions?|variations?`);
const STOP = H(String.raw`nutrition(?:al)?(?:\s+(?:facts?|information|info))?(?:\s+per serving)?|equipment|keywords?|comments?|reviews?|related recipes|you may also like|did you make this(?: recipe)?\??|share this(?: recipe)?|leave a (?:comment|reply)`);
/** Buttons and other page furniture that comes along when a web page is copied. */
const JUNK = /^(?:print(?: recipe)?|pin(?: recipe| it)?|save(?: recipe)?|share|jump to recipe|rate(?: this)?(?: recipe)?|advertisement|ad|cook mode.*|prevent your screen.*|(?:us customary|metric|u\.s\.)(?:\s*[-–|/]\s*(?:us customary|metric))?|[½\d]+x(?:\s+[½\d]+x)*|[★☆\s\d./]+|\d+(?:\.\d+)? from \d+ .*|image|photo|video)$/i;
const BULLET = /^\s*(?:[-*•▢☐□◦‣·]|\[\s?\]|(?:step\s*)?\d{1,2}\s*[.):](?!\d))\s*/i;
const STEP_ONLY = /^step\s*\d+\s*:?$/i;
const QTY = /^\s*(?:(?:about|approx\.?|~)\s*)?(?:\d|[½⅓⅔¼¾⅛⅜⅝⅞]|an? (?:pinch|dash|handful|splash|few|bunch|knob|can|clove|cup)\b|(?:one|two|three|four|five|six|half)\b|salt\b|pinch\b|handful\b)/i;
const VERB = /^(?:add|bake|beat|blend|boil|bring|broil|brown|brush|chop|combine|cook|cover|cut|divide|drain|drizzle|fold|fry|garnish|grease|grill|heat|in an?\b|knead|let|lower|marinate|melt|mix|place|pour|preheat|put|reduce|remove|return|rinse|roast|roll|saut[eé]|season|serve|set|simmer|slice|soak|spread|sprinkle|stir|strain|take|toss|transfer|turn|warm|wash|when|whisk|while)\b/i;

/** A line made only of times, servings and the words around them. */
const FACT_WORDS = /^(?:\W|\d|_|(?:prep(?:aration)?|cook(?:ing)?|total|time|d|days?|h|hrs?|hours?|m|mins?|minutes?|servings?|serves|yields?|makes|people|persons?|portions?|adults?|about|to|and)(?![a-z]))*$/i;

function minutes(s: string): number | null {
  let n = 0, hit = false;
  for (const m of s.matchAll(/(\d+(?:[.,]\d+)?)\s*(½|1\/2)?(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?\s*(d(?:ays?)?|h(?:ou)?rs?|h|m(?:in(?:ute)?s?)?)\b/gi)) {
    const v = parseFloat((m[3] ?? m[1]!).replace(',', '.')) + (m[2] ? 0.5 : 0);
    n += v * (/^d/i.test(m[4]!) ? 1440 : /^h/i.test(m[4]!) ? 60 : 1); hit = true;
  }
  return hit && n > 0 ? Math.round(n) : null;
}

export function parsePaste(raw: string): Pasted {
  const out: Pasted = { title: '', description: '', prep: null, cook: null, servings: null, ingredients: [], directions: [], notes: [], url: '', skipped: [] };
  const text = raw.replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '');
  out.url = /https?:\/\/[^\s<>"')\]]+/.exec(text)?.[0].replace(/[.,;]+$/, '') ?? '';
  type Part = 'top' | 'ingredients' | 'directions' | 'notes' | 'skip';
  let part: Part = 'top', seen = false, label: 'prep' | 'cook' | 'servings' | 'total' | null = null;
  const top: string[] = [];
  const rows = text.split('\n').map((l) => l.trim());
  /** Reads "Prep time: 10 min", also with the value on the next line. Returns what is left of the line. */
  const facts = (l: string): boolean => {
    if (label) {
      const k = label; label = null;
      if (k === 'servings') { const m = /^(\d+)/.exec(l); if (m && l.length < 30) { out.servings ??= +m[1]!; return true; } }
      else { const v = l.length < 40 ? minutes(l) : null; if (v !== null) { if (k !== 'total') out[k] ??= v; return true; } }
    }
    if (l.length > 160) return false;
    let hit = false;
    for (const [k, re] of [['prep', /\bprep(?:aration)?(?:\s*time)?\b\s*:?\s*/i], ['cook', /\bcook(?:ing)?\s*time\b\s*:?\s*|\bcook\s*:\s*/i]] as const) {
      const m = re.exec(l);
      if (!m || (k === 'prep' && !/^prep(?:aration)?\s*(?:time|:)/i.test(l.slice(m.index)))) continue;
      const rest = l.slice(m.index + m[0].length), v = minutes(rest.split(/\b(?:prep|cook|total|servings?|serves|yield)/i)[0]!);
      if (v !== null) { out[k] ??= v; hit = true; } else if (!rest.trim()) { label = k; hit = true; }
    }
    const S = String.raw`(?:servings?|serves|yields?|makes)\s*:?\s*(?:about\s*)?(\d+)?(.*)$`;
    const s = new RegExp('^' + S, 'i').exec(l) ?? (hit ? new RegExp(String.raw`\b` + S, 'i').exec(l) : null);
    if (s) {
      // "Makes 24 cookies" is not a number of people.
      if (s[1]) { if (/^\s*(?:$|[-–]|to\b|people|persons?|servings?|portions?|adults?|[|,.;])/i.test(s[2]!)) { out.servings ??= +s[1]; hit = true; } }
      else if (!s[2]!.trim()) { label = 'servings'; hit = true; }
    } else { const m = /^(\d+)(?:\s*(?:-|–|to)\s*\d+)?\s*(?:servings?|portions?|people)$/i.exec(l); if (m) { out.servings ??= +m[1]!; hit = true; } }
    if (/^total(?:\s*time)?\s*:?$/i.test(l)) { label = 'total'; hit = true; }
    return hit || /^total(?:\s*time)?\s*:?\s*\d/i.test(l);
  };

  for (const line of rows) {
    if (!line) { if (part === 'top') top.push(''); continue; }
    const head = line.replace(/^#+\s*/, '').replace(/^[*_]+|[*_]+$/g, '').trim();
    if (ING.test(head)) { part = 'ingredients'; seen = true; label = null; continue; }
    if (DIR.test(head)) { part = 'directions'; seen = true; label = null; continue; }
    if (NOTE.test(head)) { part = 'notes'; label = null; continue; }
    if (STOP.test(head)) { part = 'skip'; label = null; continue; }
    // "Ingredients: 2 eggs, 1 cup flour"
    const inline = /^(ingredients?|directions?|instructions?|method)\s*:\s*(.+)$/i.exec(head);
    if (inline) {
      part = /^ing/i.test(inline[1]!) ? 'ingredients' : 'directions'; seen = true;
      if (part === 'ingredients') out.ingredients.push(...(QTY.test(inline[2]!) && /,|;/.test(inline[2]!) ? inline[2]!.split(/;\s*|,\s+(?=\d|[½⅓⅔¼¾⅛]|salt|pepper)/i) : [inline[2]!]).map((x) => x.trim()).filter(Boolean));
      else out.directions.push(inline[2]!);
      continue;
    }
    if (out.url && line === out.url) continue;
    if (JUNK.test(head)) { out.skipped.push(head); continue; }
    if (part !== 'directions' && part !== 'notes' && facts(head)) {
      // "Prep: 10 min. Contains walnuts." Words beyond the facts themselves are kept.
      if (FACT_WORDS.test(head)) continue;
      out.notes.push(head); continue;
    }
    if (STEP_ONLY.test(head)) continue;
    const body = (part === 'top' ? head : head.replace(BULLET, '')).trim();
    if (!body) continue;
    if (part === 'skip') { out.skipped.push(body); continue; }
    if (part === 'top') top.push(line.replace(/^#+\s*/, '')); else out[part].push(body);
  }

  // A first line too long for a title is a paragraph. It stays whole with the other text.
  const first = top.findIndex((l) => l && l.length <= 120);
  if (first >= 0) out.title = top[first]!.replace(/^[*_]+|[*_]+$/g, '').replace(/\s+(?:recipe)$/i, '');
  const rest = top.filter((_, i) => i !== first);
  if (seen && out.ingredients.length) out.description = rest.filter(Boolean).join('\n');
  else {
    // No headings: amounts are ingredients, sentences are steps, the rest is kept as notes.
    let steps = false;
    for (const l of rest) {
      if (!l) continue;
      const b = l.replace(BULLET, ''), numbered = /^\s*(?:step\s*)?\d{1,2}\s*[.):](?!\d)/i.test(l);
      if (!steps && !numbered && QTY.test(b) && b.length < 110) out.ingredients.push(b);
      else if (numbered || VERB.test(b) || (steps && /[.!]$/.test(b))) { steps = true; out.directions.push(b); }
      else if (!steps && out.ingredients.length && b.length < 50 && !/[.!]$/.test(b)) out.ingredients.push(b);
      else out.notes.push(b);
    }
  }
  return out;
}

/**
 * Decides whether onion and garlic in a recipe are cooked. The bar is deliberately one-sided:
 * "cooked" needs positive evidence in the directions, "raw" needs explicit wording, and everything else is UNVERIFIED.
 */
import type { Trigger } from './allergens.ts';
import type { Allergen } from './types.ts';
import { fold } from './text.ts';

type RawAllergen = Extract<Allergen, 'rawonion' | 'rawgarlic'>;

const GROUPS: { a: RawAllergen; name: string; re: RegExp }[] = [
  { a: 'rawonion', name: 'spring onion', re: /\b(?:spring|green|welsh) onions?\b|\bscallions?\b|\bramps?\b/ },
  { a: 'rawonion', name: 'shallot', re: /\bshallots?\b/ },
  { a: 'rawonion', name: 'chives', re: /\bchives?\b/ },
  { a: 'rawonion', name: 'leek', re: /\bleeks?\b/ },
  { a: 'rawonion', name: 'onion', re: /\bonions?\b|\bcebollas?\b/ },
  { a: 'rawgarlic', name: 'garlic', re: /\bgarlic\b/ },
];

/** Onion, shallot, leek and so on are judged one by one. */
export const rawGroup = (a: RawAllergen, text: string) => `${a}:${GROUPS.find((x) => x.a === a && x.re.test(fold(text)))?.name ?? (a === 'rawonion' ? 'onion' : 'garlic')}`;

const COOK = String.raw`(?:(?:deep|stir|pan)[- ]?)?(?:fry|fries|fried|frying|saute|sauteed|sauteing|simmer|simmered|simmering|boil|boiled|boiling|bake|baked|baking|roast|roasted|roasting|brown|browned|browning|cook|cooked|cooking|stew|braise|braised|grill|grilled|sear|seared|sweat|sweated|caramelize|caramelise|caramelized|caramelised|steam|steamed|soften|toast)`;
/** Between a cooking verb and the onion, these mean the onion belongs to a different action. */
const OTHER = /\b(prepare|plate|bowl|dish|arrange|but|except|without|not|excluding|mix|toss|combine|serve|top|garnish|sprinkle|blend|chop|slice|dice|mince|peel|cut|whisk|marinate|drizzle|remove|meanwhile|while|then|after|before|when|once|raw|fresh)\b/;
const DONE = /\buntil\b[^.;]*\b(translucent|transparent|soft|softened|softens|tender|golden|brown|browned|fragrant|glassy|caramelized|caramelised|aromatic|cooked)\b/;
const HOT = /\b(?:to|in|into)\s+(?:the|a|your)?\s*(?:same|hot|large|heated|big|medium)?\s*(?:hot|frying|sauce)?\s*(?:pan|skillet|pot|wok|saucepan|oil|butter|dutch oven|frying pan)\b/;
const RAW = /\b(raw|uncooked|garnish\w*|sprinkle\w*|top(?:ped)? with|on top|serve\w*\s+(?:it |them |hot |cold |warm |immediately )?with|to serve|for serving|dressing|salad)\b/;
const PREP = /\b(chop|slice|dice|mince|peel|cut|crush|grate|press|prepare|wash|set aside|julienne|quarter|halve|smash|trim|clean)\w*\b/;
const PARTIAL = /\b(remaining|rest of|reserved?|half (?:of )?the|other half|leftover)\b/;
const SELF = /^\s*(?:it|them|this|these|everything|all|until|for|in|on|over|gently|slowly|lightly|together|at|with|,|\.|;|$|about|well|again|a (?:few|couple|bit|little)|\d)/;

const GLOBAL_COOK = new RegExp(String.raw`\b${COOK}\b`, 'g');

function cookedIn(s: string, re: RegExp, next: string): boolean {
  const m = re.exec(s);
  if (!m) return false;
  const before = s.slice(0, m.index), after = s.slice(m.index + m[0].length);
  // "all spices (but vinegar and garlic) in the pot"
  if (/\b(but|except|without|excluding|not|minus)\b[^.;)]*$/.test(before)) return false;
  // "fry the onions and garlic"
  const verbs = [...before.matchAll(GLOBAL_COOK)];
  const last = verbs.at(-1);
  if (last && !OTHER.test(before.slice(last.index! + last[0].length)) && !/^\s*(?:chicken|rice|pasta|potato|meat|beef)/.test(before.slice(last.index! + last[0].length))) {
    // "cooked rice, onion": an adjective in front of another food is not an action on the onion.
    if (!/^(?:fried|cooked|boiled|baked|roasted|browned|grilled|toasted|steamed)$/.test(last[0])) return true;
  }
  // "add the onions and cook until soft", "onions ... until translucent"
  for (const v of after.matchAll(GLOBAL_COOK)) if (SELF.test(after.slice(v.index! + v[0].length)) && !/\b(serve|meanwhile|separate|another)\b/.test(after.slice(0, v.index))) return true;
  if (DONE.test(after)) return true;
  if (HOT.test(after) && !/\b(off the heat|remove[ds]? from (?:the )?heat|turn off)\b/.test(s)) return true;
  // "Add the garlic. Simmer for ten minutes."
  if (/\b(add|stir in|throw in|put)\b/.test(before) && new RegExp(String.raw`^\s*(?:let (?:it )?|and |then |stir and |bring to a |cover and )?${COOK}\b(?=\s*(?:it|them|until|for|on|over|,|\.|gently|about|everything|a few|\d))`).test(next)) return true;
  return false;
}

/** Replaces the bare "onion is here" triggers with a verdict. `ingredientLines` are the raw recipe lines. */
export function judgeRaw(triggers: Trigger[], ingredients: string[], directions: string[]): Trigger[] {
  const out: Trigger[] = [];
  const steps = directions.flatMap((d) => d.split(/(?<=[.;!?])\s+/).map((text) => ({ text, f: fold(text) })));
  const anyCooking = steps.some((s) => new RegExp(String.raw`\b${COOK}\b|\boven\b|\bcooker\b`).test(s.f));

  for (const t of triggers) {
    const rest = t.allergens.filter((a) => a !== 'rawonion' && a !== 'rawgarlic');
    if (t.status !== 'CONTAINS' || rest.length === t.allergens.length) { out.push(t); continue; }
    if (rest.length) out.push({ ...t, allergens: rest });
  }
  const mentioned = new Map<string, { a: RawAllergen; text: string; line: string; field: Trigger['field'] }>();
  for (const t of triggers) {
    if (t.status !== 'CONTAINS') continue;
    for (const a of ['rawonion', 'rawgarlic'] as const) if (t.allergens.includes(a)) {
      const k = rawGroup(a, t.text);
      if (!mentioned.has(k) || (mentioned.get(k)!.field !== 'ingredients' && t.field === 'ingredients')) mentioned.set(k, { a, text: t.text, line: t.line, field: t.field });
    }
  }

  for (const [k, m] of mentioned) {
    const name = k.split(':')[1]!;
    const base = { allergens: [m.a] as Allergen[], text: m.text, line: m.line, field: m.field };
    const g = GROUPS.find((x) => x.a === m.a && x.name === name);
    // "green onion" must not be read as evidence about plain "onion".
    const re = g?.re ?? new RegExp(String.raw`\b${fold(m.text)}\b`);
    const isPlain = name === 'onion';
    const clean = (s: string) => (isPlain ? s.replace(/\b(?:spring|green|welsh) onions?\b/g, 'scallionx') : s);

    const rawLine = ingredients.find((l) => re.test(clean(fold(l))) && /\b(raw|for garnish|garnish|to serve|for serving|topping)\b/.test(fold(l)));
    if (rawLine) { out.push({ ...base, status: 'CONTAINS', line: rawLine, field: 'ingredients', why: `${name} listed raw or as a topping` }); continue; }

    const hits = steps.map((s, i) => ({ ...s, i, f: clean(s.f), next: clean(steps[i + 1]?.f ?? '') })).filter((s) => re.test(s.f));
    let cooked: string | null = null;
    let raw: string | null = null;
    let unclear: string | null = null;
    for (const s of hits) {
      if (cookedIn(s.f, re, s.next) && !PARTIAL.test(s.f)) { cooked ??= s.text; if (!/\b(raw|garnish\w*)\b/.test(s.f)) continue; }
      if (RAW.test(s.f)) { raw ??= s.text; continue; }
      if (PARTIAL.test(s.f)) { unclear ??= s.text; continue; }
      if (cooked || PREP.test(s.f)) continue;
      unclear ??= s.text;
    }
    const listedTwice = ingredients.filter((l) => re.test(clean(fold(l)))).length > 1;
    if (raw) out.push({ ...base, status: 'CONTAINS', line: raw, field: 'directions', why: `${name} appears to be used raw` });
    else if (!anyCooking) out.push({ ...base, status: 'CONTAINS', why: `${name} in a recipe with no cooking step` });
    else if (cooked && !unclear && !listedTwice) out.push({ ...base, status: 'INFO', line: cooked, field: 'directions', why: `${name} is present, and this step cooks it` });
    else out.push({ ...base, status: 'UNVERIFIED', line: unclear ?? m.line, why: listedTwice && cooked ? `${name} is listed more than once, and only one use is clearly cooked` : `cannot tell whether the ${name} is cooked` });
  }
  return out;
}

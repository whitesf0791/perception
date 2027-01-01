/**
 * Reads a recipe from a web page the user saved. Two ways, in this order:
 * 1. The structured copy (schema.org JSON-LD) that many recipe sites put in the page.
 * 2. The visible recipe card. Chrome on Android saves .mhtml files, which drop all scripts and with them the structured copy.
 * Nothing is fetched. Nothing is rewritten: text is only split into fields, and the user checks it before saving.
 */
import { parsePaste } from './paste.ts';

export interface Imported {
  title: string; description: string; prep: number | null; cook: number | null; servings: number | null;
  /** Group headings end with a colon, as in the recipe form. */
  ingredients: string[]; directions: string[]; notes: string[];
  url: string; author: string; cuisine: string; category: string; skipped: string[];
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', eacute: 'é', egrave: 'è', ntilde: 'ñ' };
const entities = (s: string) => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, h, n) => { const c = d ? +d : h ? parseInt(h, 16) : 0; return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : NAMED[n] ?? all; });
/** Sites often escape twice, so entities are decoded twice. */
export const plain = (x: unknown): string => (typeof x === 'string' || typeof x === 'number' ? entities(entities(String(x).replace(/<br\s*\/?>|<\/(?:p|li|div)>/gi, '\n').replace(/<[^>]+>/g, ' '))).replace(/[\u00a0\u2009\u202f]/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim() : '');
const rows = (x: unknown) => plain(x).split('\n').map((l) => l.replace(/^(?:[-*•▢☐□]\s*)+/, '').trim()).filter(Boolean);

/** The HTML inside an .mhtml file, or the text itself if it is a plain page. */
export function unpack(text: string): { html: string; url: string } {
  const top = text.slice(0, 4000), boundary = /boundary="?([^"\r\n;]+)"?/i.exec(top)?.[1];
  if (!/^(?:from|mime-version|snapshot-content-location|subject|date|content-type):/im.test(top) || !boundary) return { html: text, url: '' };
  const url = /^Snapshot-Content-Location:\s*(\S+)/im.exec(top)?.[1] ?? '';
  for (const part of text.split(`--${boundary}`).slice(1)) {
    const body = part.replace(/^\s+/, ''), gap = /\r?\n\r?\n/.exec(body);
    if (!gap) continue;
    const head = body.slice(0, gap.index), raw = body.slice(gap.index + gap[0].length);
    if (!/content-type:\s*text\/html/i.test(head)) continue;
    const enc = /content-transfer-encoding:\s*([\w-]+)/i.exec(head)?.[1]?.toLowerCase();
    const bytes = enc === 'base64' ? atob(raw.replace(/\s+/g, '')) : enc === 'quoted-printable' ? raw.replace(/=\r?\n/g, '').replace(/=([\dA-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) : null;
    if (bytes === null) return { html: raw, url };
    // A saved page is ASCII here. If anything else slipped in, leave the text as it is.
    return { html: /[^\x00-\xff]/.test(bytes) ? bytes : new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0))), url };
  }
  return { html: '', url };
}

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);
const typed = (o: Json, t: string) => arr(o['@type']).some((x) => String(x).replace(/^.*[/:#]/, '') === t);

function findRecipe(x: unknown, depth = 0): Json | null {
  if (depth > 8) return null;
  if (Array.isArray(x)) { for (const y of x) { const r = findRecipe(y, depth + 1); if (r) return r; } return null; }
  if (!isObj(x)) return null;
  if (typed(x, 'Recipe') && arr(x.recipeIngredient ?? x.ingredients).length) return x;
  for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) { const r = findRecipe(x[k], depth + 1); if (r) return r; }
  return null;
}
/** PT1H30M, P0DT45M */
export function isoMinutes(x: unknown): number | null {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/i.exec(plain(x));
  const n = m ? +(m[1] ?? 0) * 1440 + +(m[2] ?? 0) * 60 + +(m[3] ?? 0) : 0;
  return n > 0 ? n : null;
}
function steps(x: unknown): string[] {
  return arr(x).flatMap((s): string[] => {
    if (!isObj(s)) return rows(s);
    if (typed(s, 'HowToSection') || s.itemListElement) { const name = plain(s.name); return [...(name ? [`${name.replace(/:$/, '')}:`] : []), ...steps(s.itemListElement)]; }
    return rows(s.text ?? s.name);
  });
}
const people = (x: unknown): number | null => { for (const y of arr(x)) { const m = /^(?:serves|servings?|makes|yields?)?:?\s*(\d+)\s*(?:$|[-–]|to\b|servings?|people|persons?|portions?)/i.exec(plain(y)); if (m && +m[1]! > 0) return +m[1]!; } return null; };
const names = (x: unknown) => [...new Set(arr(x).map((y) => plain(isObj(y) ? y.name : y)).filter(Boolean))].join(', ');

const LABEL: [string, string, string][] = [['calories', 'calories', ''], ['carbohydrateContent', 'carbs', 'g'], ['fiberContent', 'fiber', 'g'], ['proteinContent', 'protein', 'g'], ['fatContent', 'fat', 'g'], ['sodiumContent', 'sodium', 'mg']];
/** The site's own figures go to the notes as text. The app's estimate and filters never use them. */
const siteNutrition = (l: string[], size: string) => (l.length ? [`Nutrition per serving according to the website${size ? ` (${size})` : ''}: ${l.join(', ')}.`] : []);

export function fromJsonLd(html: string): Imported | null {
  for (const m of html.matchAll(/<script\b[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1]!.replace(/^\s*(?:<!--|\/\/<!\[CDATA\[)|(?:-->|\/\/\]\]>)\s*$/g, '').replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; }
    const r = findRecipe(data);
    if (!r) continue;
    const nut = isObj(r.nutrition) ? r.nutrition : {};
    const figures = LABEL.flatMap(([k, label, unit]) => { const v = /\d+(?:[.,]\d+)?/.exec(plain(nut[k]))?.[0]; return v ? [`${label} ${v}${unit && ` ${unit}`}`] : []; });
    return {
      title: plain(r.name), description: plain(r.description), prep: isoMinutes(r.prepTime), cook: isoMinutes(r.cookTime), servings: people(r.recipeYield),
      ingredients: arr(r.recipeIngredient ?? r.ingredients).flatMap(rows), directions: steps(r.recipeInstructions), notes: siteNutrition(figures, plain(nut.servingSize)),
      url: /^https?:/.test(plain(r.url)) ? plain(r.url) : '', author: names(r.author), cuisine: names(r.recipeCuisine), category: names(r.recipeCategory), skipped: [],
    };
  }
  return null;
}

const BLOCK = new Set('ADDRESS ARTICLE ASIDE BLOCKQUOTE BR DD DIV DL DT FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION TABLE TD TH TR UL'.split(' '));
const DROP = new Set('SCRIPT STYLE NOSCRIPT TEMPLATE SVG BUTTON SELECT INPUT TEXTAREA IFRAME VIDEO NAV FORM'.split(' '));
/** Text with one line per block, as it reads on the page. */
function lines(el: Element): string {
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === 3) { out += n.nodeValue!.replace(/\s+/g, ' '); return; }
    if (n.nodeType !== 1) return;
    const e = n as Element, t = e.tagName.toUpperCase();
    if (DROP.has(t)) return;
    const b = BLOCK.has(t);
    if (b) out += '\n';
    if (t === 'LI') out += '• ';
    e.childNodes.forEach(walk);
    if (b) out += '\n';
  };
  walk(el);
  return out.split('\n').map((l) => l.replace(/[ \u00a0]+/g, ' ').trim()).filter((l) => l && l !== '•').join('\n');
}
const ING = /^(?:recipe )?ingredients?(?: list)?:?$/i, DIR = /^(?:recipe )?(?:instructions?|directions?|method|steps|preparation):?$/i;

/** The recipe card on a page without a structured copy. */
export function fromCard(doc: Document): Imported | null {
  const one = (s: string, root: ParentNode = doc) => { const e = root.querySelector(s); return e ? lines(e).replace(/\n/g, ' ').replace(/^• /, '') : ''; };
  const meta = (k: string) => doc.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content')?.trim() ?? '';
  const pageTitle = one('h1') || plain(meta('og:title')) || plain(doc.title);
  const url = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? meta('og:url');
  const w = doc.querySelector('.wprm-recipe-container, .wprm-recipe');
  if (w && w.querySelector('.wprm-recipe-ingredient')) {
    // WP Recipe Maker, a common recipe plugin. Its class names mark every part.
    const groups = (g: string, item: string) => { const out: string[] = []; const gs = [...w.querySelectorAll(g)]; for (const x of gs.length ? gs : [w]) { const h = one('.wprm-recipe-group-name', x); if (h) out.push(`${h.replace(/:$/, '')}:`); x.querySelectorAll(item).forEach((i) => { const t = lines(i).replace(/\n/g, ' ').replace(/^(?:[•▢☐□]\s*)+/, '').trim(); if (t) out.push(t); }); } return out; };
    const num = (s: string) => parseInt(one(s).replace(/^\D+/, ''), 10) || 0;
    const time = (k: string) => num(`.wprm-recipe-${k}_time-days`) * 1440 + num(`.wprm-recipe-${k}_time-hours`) * 60 + num(`.wprm-recipe-${k}_time-minutes`) || null;
    const nut = [...w.querySelectorAll('.wprm-nutrition-label-text-nutrition-container')].map((x) => lines(x).replace(/\n/g, ' ').replace(/^serving\b.*/i, '').replace(/\s*:\s*/, ' ').toLowerCase()).filter(Boolean);
    const notes = w.querySelector('.wprm-recipe-notes');
    return {
      title: one('.wprm-recipe-name', w) || pageTitle, description: one('.wprm-recipe-summary', w), prep: time('prep'), cook: time('cook'), servings: num('.wprm-recipe-servings') || null,
      ingredients: groups('.wprm-recipe-ingredient-group', '.wprm-recipe-ingredient'), directions: groups('.wprm-recipe-instruction-group', '.wprm-recipe-instruction-text'),
      notes: [...(notes ? lines(notes).split('\n').map((l) => l.replace(/^• /, '')) : []), ...siteNutrition(nut, '')],
      url, author: one('.wprm-recipe-author', w), cuisine: one('.wprm-recipe-cuisine', w), category: one('.wprm-recipe-course', w), skipped: [],
    };
  }
  // Any other site: the smallest part of the page that holds both headings. Its text is sorted like pasted text.
  const heads = [...doc.querySelectorAll('h1,h2,h3,h4,h5,h6,p,strong,b,div,span,dt')].filter((e) => e.children.length < 3 && (e.textContent ?? '').length < 40);
  const clean = (e: Element) => (e.textContent ?? '').replace(/\s+/g, ' ').trim();
  for (const h of heads.filter((e) => ING.test(clean(e)))) {
    let box: Element | null = h;
    while (box && !heads.some((e) => DIR.test(clean(e)) && box!.contains(e))) box = box.parentElement;
    if (!box) continue;
    // The heading line that names the recipe usually sits just above, inside the card.
    const card = box.parentElement && lines(box.parentElement).length < lines(box).length * 1.5 && box.parentElement.tagName !== 'BODY' ? box.parentElement : box;
    const text = lines(card), i = text.split('\n').findIndex((l) => ING.test(l.replace(/^• /, '')));
    const p = parsePaste(`${pageTitle}\n${text.split('\n').slice(Math.max(0, i - 25)).filter((l) => l !== pageTitle).join('\n')}`);
    if (p.ingredients.length && p.directions.length) return { title: pageTitle || p.title, description: p.description, prep: p.prep, cook: p.cook, servings: p.servings, ingredients: p.ingredients, directions: p.directions, notes: p.notes, url: url || p.url, author: meta('author'), cuisine: '', category: '', skipped: p.skipped };
  }
  return null;
}

/** `dom` turns HTML into a document. It is passed in because tests run without a browser. */
export function parsePage(file: string, dom: (html: string) => Document): Imported | null {
  const { html, url } = unpack(file);
  const ld = fromJsonLd(html), doc = dom(html), card = fromCard(doc);
  // The structured copy has no notes or ingredient groups, so those come from the card when both exist.
  const r = ld ?? card;
  if (!r) return null;
  if (ld && card) {
    if (card.ingredients.some((l) => l.endsWith(':')) && card.ingredients.filter((l) => !l.endsWith(':')).length >= ld.ingredients.length) r.ingredients = card.ingredients;
    r.notes = [...card.notes.filter((n) => !n.startsWith('Nutrition per serving according')), ...ld.notes];
    r.skipped = card.skipped;
  }
  if (!r.directions.length && card) r.directions = card.directions;
  r.url = r.url || url || doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
  return r.ingredients.length ? r : null;
}

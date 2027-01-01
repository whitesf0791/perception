// Drives the built app (dist/) in a phone-sized browser. Usage: node e2e/app.mjs [screenshot dir]. Needs Playwright.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = path.resolve(import.meta.dirname, '../dist'), shots = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
const server = http.createServer((q, s) => {
  const f = path.join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(dist) || !fs.existsSync(f)) return s.writeHead(404).end();
  s.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }).end(fs.readFileSync(f));
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
page.setDefaultTimeout(4000);
const errors = [], outside = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('request', (r) => { if (!r.url().startsWith(base) && !/^(blob|data):/.test(r.url())) outside.push(r.url()); });
const shot = async (n) => {
  if (await page.locator('dialog').count()) await page.waitForTimeout(300);
  const wide = await page.evaluate(() => [...document.querySelectorAll('main:not([hidden])')].some((m) => m.scrollWidth > m.clientWidth));
  assert(!wide, `${n} scrolls sideways`);
  if (shots) await page.screenshot({ path: path.join(shots, `${n}.png`) });
};
const main = page.locator('main:not([hidden])');
const nav = (n) => page.locator('nav').getByText(n, { exact: true }).click();
const sheet = page.getByRole('dialog');
const filters = async () => { await main.getByRole('button', { name: /^Filters/ }).click(); await sheet.getByRole('heading', { name: 'Filters' }).waitFor(); };
const shut = async () => { await sheet.getByRole('button', { name: 'Close' }).click(); await sheet.waitFor({ state: 'detached' }); };
const profile = async (n) => { await nav('Profile'); await main.getByRole('link', { name: new RegExp(`^${n}`) }).click(); await main.getByRole('heading', { name: n, exact: true }).waitFor(); };
const step = async (n, f) => { try { await f(); console.log('ok  ', n); } catch (e) { console.log('FAIL', n, String(e).slice(0, 700)); if (shots) await page.screenshot({ path: path.join(shots, 'fail.png') }); process.exit(1); } };

await page.goto(base);
await step('first run asks for allergies, no recipes yet', async () => {
  await page.getByText('What do you need to avoid?').waitFor();
  assert.equal(await page.locator('nav').count(), 0);
  await shot('1-first-run');
  for (const a of ['Milk', 'Egg', 'Sesame']) await page.getByRole('checkbox', { name: new RegExp(`^${a}`) }).check();
  await page.getByRole('button', { name: /Hide these and show/ }).click();
  await page.getByRole('heading', { name: 'Recipes' }).waitFor();
});
await step('fast taps are all saved', async () => {
  await profile('Allergies');
  await page.getByRole('heading', { name: 'Allergies' }).waitFor();
  await page.evaluate(() => { for (const l of document.querySelectorAll('main:not([hidden]) label')) if (/^(Fish|Peanut|Soy|Tree nuts)/.test(l.innerText)) l.click(); });
  await page.waitForTimeout(300); await page.reload();
  for (const a of ['Milk', 'Fish', 'Peanut', 'Soy', 'Tree nuts']) assert(await page.getByRole('checkbox', { name: new RegExp(`^${a}`) }).isChecked(), a);
  for (const a of ['Fish', 'Peanut', 'Soy', 'Tree nuts']) await page.getByRole('checkbox', { name: new RegExp(`^${a}`) }).uncheck();
  await nav('Browse');
});
await step('hidden recipes stay out of search', async () => {
  await page.fill('#search', 'arroz chaufa');
  await main.getByText('Every match is hidden').waitFor();
  await page.fill('#search', '');
  await shot('2-browse');
});
await step('filters', async () => {
  await filters();
  await page.selectOption('#time', '30');
  await page.fill('#ingredient', 'garlic');
  await page.waitForTimeout(200);
  assert(await main.locator('li').count() > 0);
  await shot('3-filters');
  await sheet.getByRole('button', { name: /^Show \d+ recipes?$/ }).click(); await sheet.waitFor({ state: 'detached' });
  await main.getByRole('button', { name: 'Filters (2)' }).click();
  await sheet.getByRole('button', { name: 'Clear all' }).click();
  await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
  await main.getByRole('button', { name: 'Filters', exact: true }).waitFor();
  // The scrim closes it too, and leaving the screen never leaves a sheet blocking the next one.
  await filters(); await page.mouse.click(195, 20); await sheet.waitFor({ state: 'detached' });
  await filters(); await page.evaluate(() => { location.hash = '/plan'; }); await nav('Browse'); await main.getByRole('heading', { name: 'Recipes' }).waitFor(); assert.equal(await sheet.count(), 0);
});
await step('allergy result folds only when nothing was found, app bar stays', async () => {
  await page.goto(`${base}#/recipe/beef-goulash`);
  const box = main.locator('details[aria-label="Allergy check"]');
  await box.getByText('Not a guarantee. Read every label.').waitFor();
  assert.equal(await main.getByText('cannot detect cross-contamination').isVisible(), false);
  await shot('18-detail-clean');
  await box.locator('summary').click(); await main.getByText('cannot detect cross-contamination').waitFor();
  await main.evaluate((m) => { m.scrollTop = 900; }); await page.waitForTimeout(200);
  const bar = await page.getByRole('button', { name: 'Add to favorites' }).boundingBox(); assert(bar.y >= 0 && bar.y < 20, `bar at ${bar.y}`);
  await shot('18-detail-scrolled');
  for (const id of ['arroz-chaufa', 'caldo-de-pollo', 'soleier']) { await page.goto(`${base}#/recipe/${id}`); await main.locator('[aria-label="Allergy check"]').waitFor(); const t = await main.locator('[aria-label="Allergy check"] p').first().innerText(); assert.equal(await main.locator('details[aria-label="Allergy check"]').count(), t === 'NO MATCH FOUND' ? 1 : 0, id); }
});
await step('detail opened directly shows status and trigger text', async () => {
  await page.goto(`${base}#/recipe/arroz-chaufa`);
  await main.getByText('CONTAINS', { exact: true }).first().waitFor();
  await main.getByText('Your filter hides this recipe').waitFor();
  assert.match(await main.locator('mark').allInnerTexts().then((x) => x.join('|')), /sesame oil/i);
  await main.getByText('cannot detect cross-contamination').first().waitFor();
  await shot('4-detail');
});
await step('favorite of a hidden recipe is counted, not listed', async () => {
  await page.getByRole('button', { name: 'Add to favorites' }).click();
  await nav('Favorites');
  await main.getByText('1 favorite is hidden').waitFor();
  assert.equal(await main.locator('li').count(), 0);
});
await step('opt-in toggles mark recipes', async () => {
  await profile('Allergies');
  await page.getByRole('checkbox', { name: /Show CONTAINS/ }).check();
  await main.getByText('Lists now include recipes').waitFor();
  await shot('5-allergies');
  await nav('Favorites');
  await main.locator('li').getByText('CONTAINS').waitFor();
  await shot('6-favorites');
  await profile('Allergies');
  await page.getByRole('checkbox', { name: /Show CONTAINS/ }).uncheck();
});
await step('custom term with synonym hides recipes', async () => {
  await nav('Browse'); await page.fill('#search', 'chicken wings'); await main.locator('li').getByText('Chicken Wings').waitFor(); await page.fill('#search', '');
  await profile('Allergies');
  await page.fill('#term', 'chicken'); await page.fill('#synonyms', 'hen, poultry');
  await page.getByRole('button', { name: 'Add term' }).click();
  await main.getByText('also hen, poultry').waitFor();
  await nav('Browse');
  await page.fill('#search', 'chicken wings');
  await main.getByText('Every match is hidden').waitFor();
  await page.fill('#search', '');
  await profile('Allergies'); await page.getByRole('button', { name: 'Remove chicken' }).click(); await main.getByText('also hen, poultry').waitFor({ state: 'detached' });
});
await step('own recipe goes through the same scan', async () => {
  await nav('Browse'); await page.getByRole('link', { name: 'Add recipe' }).click();
  await page.fill('#title', 'Test rice'); await page.fill('#ingredients', '200 g rice\n1 tbsp olive oil'); await page.fill('#serves', '2');
  await page.fill('#directions', 'Boil the rice.\nFinish with butter.');
  await main.getByText('CONTAINS', { exact: true }).waitFor();
  await shot('7-add');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await main.getByText('Your filter hides this recipe').waitFor();
  await nav('Browse'); await page.fill('#search', 'test rice');
  await main.getByText('Every match is hidden').waitFor();
  await page.fill('#search', '');
});
await step('a pasted recipe is sorted, checked and saved', async () => {
  await nav('Browse'); await page.getByRole('link', { name: 'Add recipe' }).click();
  await page.getByRole('link', { name: 'Import or paste a recipe' }).click();
  await page.fill('#paste', 'Pasted Lemon Chicken\nhttps://example.com/lemon\nPrep Time: 10 mins\nCook Time: 25 mins\nServes 4\n\nIngredients\n\n• 600 g chicken thighs\n• 2 tbsp butter\n\nInstructions\n1. Melt the butter.\n2. Fry the chicken for 20 minutes.\n\nNotes\nGood with rice.');
  await main.getByText('Found 2 ingredients and 2 steps.').waitFor();
  await shot('7-paste');
  await page.getByRole('button', { name: 'Check and edit' }).click();
  await main.getByText('Compare this with the original').waitFor();
  const got = await page.evaluate(() => ['title', 'prep', 'cook', 'serves', 'ingredients', 'directions', 'notes', 'url'].map((i) => document.getElementById(i).value).join('|'));
  if (got !== 'Pasted Lemon Chicken|10|25|4|600 g chicken thighs\n2 tbsp butter|Melt the butter.\nFry the chicken for 20 minutes.|Good with rice.|https://example.com/lemon') throw new Error(got);
  await main.getByText('CONTAINS', { exact: true }).waitFor();
  await shot('7-paste-check');
  await page.getByRole('button', { name: 'Save recipe' }).click();
  await main.getByText('From: https://example.com/lemon').waitFor();
});
await step('a saved page is imported, with and without its structured copy', async () => {
  const card = `<div class="wprm-recipe-container"><h2 class="wprm-recipe-name">Saved Bean Bake</h2><span class="wprm-recipe-author">Test Author</span><div class="wprm-recipe-summary">Beans &amp; rice.</div>
    <span class="wprm-recipe-prep_time-minutes">15<span class="sr-only"> minutes</span></span><span class="wprm-recipe-cook_time-hours">1</span><span class="wprm-recipe-cook_time-minutes">5</span><span class="wprm-recipe-servings">6</span><span class="wprm-recipe-cuisine">American</span>
    <div class="wprm-recipe-ingredient-group"><h4 class="wprm-recipe-group-name">Topping</h4><ul><li class="wprm-recipe-ingredient"><span>▢ </span><span>½</span> <span>cup</span> <span>cheddar</span></li><li class="wprm-recipe-ingredient"><span>2</span> <span>cans</span> <span>black beans</span></li></ul></div>
    <div class="wprm-recipe-instruction-group"><ul><li><div class="wprm-recipe-instruction-text">Heat the oven to 375°F.</div></li><li><div class="wprm-recipe-instruction-text">Bake the beans for 1 hour.</div></li></ul></div>
    <div class="wprm-recipe-notes">Garnish with chopped walnuts.</div><span class="wprm-nutrition-label-text-nutrition-container"><span>Calories: </span><span>310</span><span>kcal</span></span></div>`;
  const other = '<nav>Ingredients</nav><h1>Plain Site Stew</h1><p>A long story about autumn.</p><div class="card"><h2>Ingredients</h2><ul><li>1 lb beef</li><li>2 carrots</li></ul><h2>Instructions</h2><ol><li>Brown the beef.</li><li>Simmer with the carrots.</li></ol></div><h2>Comments</h2><p>Loved it with cashews!</p>';
  const ld = '<script type="application/ld+json">{"@type":"Recipe","name":"Structured Soup","recipeIngredient":["1 egg"],"recipeInstructions":"Boil the egg.","author":{"name":"Someone"}}</script>';
  // The .mhtml files come from Chromium itself, as saved on a phone.
  const mhtml = async (html) => { const p = await ctx.newPage(); await p.route('https://example.com/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: `<html><body>${html}</body></html>` })); await p.goto('https://example.com/saved'); const c = await ctx.newCDPSession(p); const { data } = await c.send('Page.captureSnapshot', { format: 'mhtml' }); await p.close(); return data; };
  const load = async (name, text) => {
    await page.goto(`${base}#/paste`); await main.getByRole('heading', { name: 'Import a recipe' }).waitFor();
    await page.setInputFiles('#page-file', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
    await main.getByText('Compare this with the original').waitFor();
    return page.evaluate(() => ['title', 'author', 'prep', 'cook', 'serves', 'cuisine-in', 'ingredients', 'directions', 'notes', 'url'].map((i) => document.getElementById(i).value).join('|'));
  };
  const m = await mhtml(ld + card); assert(!m.includes('ld+json'));
  assert.equal(await load('a.mhtml', m), 'Saved Bean Bake|Test Author|15|65|6|american|Topping:\n½ cup cheddar\n2 cans black beans|Heat the oven to 375°F.\nBake the beans for 1 hour.|Garnish with chopped walnuts.\nNutrition per serving according to the website: calories 310kcal.|https://example.com/saved');
  await shot('23-import');
  assert.equal(await load('b.mhtml', await mhtml(other)), 'Plain Site Stew||||||1 lb beef\n2 carrots|Brown the beef.\nSimmer with the carrots.||https://example.com/saved');
  assert.equal(await load('c.html', `<html>${ld}<body><h1>x</h1></body></html>`), 'Structured Soup|Someone|||||1 egg|Boil the egg.||');
  await page.goto(`${base}#/paste`); await main.getByRole('heading', { name: 'Import a recipe' }).waitFor();
  await page.setInputFiles('#page-file', { name: 'd.html', mimeType: 'text/html', buffer: Buffer.from('<p>Nothing here</p>') }); await main.getByText('No recipe was found').waitFor(); await shot('23-import-none');
});
await step('recipes written for the app say so', async () => {
  await page.goto(`${base}#/recipe/gyudon`);
  await main.getByText('Written by AI for this app. Nobody has cooked it').waitFor();
  await shot('7-original');
});
await step('stars mark favorites in every list and can be undone', async () => {
  await nav('Browse');
  const star = main.getByRole('button', { name: /^Favorite: / }).first(), name = await star.getAttribute('aria-label');
  const mine = main.getByRole('button', { name, exact: true });
  assert.equal(await star.getAttribute('aria-pressed'), 'false');
  const box = await star.boundingBox(); assert.ok(box.width >= 48 && box.height >= 48);
  const at = page.url(); await star.click();
  await page.waitForFunction((n) => document.querySelector(`main:not([hidden]) [aria-label="${CSS.escape(n)}"]`)?.ariaPressed === 'true', name).catch(() => { throw new Error('star not filled'); });
  assert.equal(page.url(), at);
  await shot('2-browse-star');
  await nav('Favorites'); await main.getByRole('heading', { name: 'Favorites' }).waitFor(); await mine.click(); await main.locator('button[aria-pressed=false]').waitFor();
  await shot('6-star-removed');
  await mine.click(); await mine.and(page.locator('[aria-pressed=true]')).waitFor();
  await mine.click(); await mine.and(page.locator('[aria-pressed=false]')).waitFor();
  await nav('Plan'); await nav('Favorites'); await main.getByRole('heading', { name: 'Favorites' }).waitFor(); assert.equal(await mine.count(), 0);
});
await step('nutrition: fill in amounts', async () => {
  await page.goto(`${base}#/nutrition/roesti`);
  await main.getByText('Not enough data yet').waitFor();
  await page.fill('#servings', '4');
  for (let i = 0; i < 20; i++) { const b = main.getByRole('button', { name: 'Leave out' }).first(); if (!(await b.count())) break; await b.click(); }
  await page.getByRole('button', { name: 'Add something the list leaves out' }).click();
  await main.getByLabel('Find the food in USDA data').fill('butter salted');
  await main.locator('ul ul button, .bg-panel ul button').first().click();
  await main.getByLabel('Total grams').fill('50');
  await page.getByRole('button', { name: 'Use 50 g' }).click();
  const done = main.getByRole('checkbox', { name: /everything else/ });
  if (await done.count()) await done.check();
  await main.getByText('per serving').waitFor();
  await shot('8-nutrition');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await main.getByRole('heading', { name: /^Amounts for/ }).waitFor({ state: 'detached' });
  await page.goto(`${base}#/recipe/roesti`);
  await main.getByText(/ncludes amounts you entered/).waitFor();
});
await step('plan: add from recipe, pick from day, change, hidden cannot be planned', async () => {
  await page.goto(`${base}#/recipe/arroz-chaufa`);
  await main.getByText('cannot be planned').waitFor();
  await page.goto(`${base}#/recipe/bebek-mropol`);
  await page.getByRole('button', { name: 'Add to plan' }).click();
  await sheet.getByLabel('Amount').selectOption('2'); await shot('11-plan-sheet');
  await sheet.getByRole('button', { name: 'Add to plan' }).click();
  await sheet.getByText('Planned for Today').waitFor(); await sheet.getByRole('button', { name: 'Done' }).click(); await sheet.waitFor({ state: 'detached' });
  await nav('Plan'); await main.getByRole('heading', { name: 'Plan', exact: true }).waitFor();
  await main.getByText('Bebek Mropol').waitFor();
  await main.getByText('Dinner 2 times').waitFor();
  await page.getByRole('link', { name: 'Add a meal on Today' }).click();
  await page.fill('#pick-search', 'arroz chaufa');
  await main.getByText('No recipe that passes').waitFor();
  await page.fill('#pick-search', 'beef goulash');
  await main.getByText('Beef Goulash').first().click();
  await shot('11-pick');
  await page.getByRole('button', { name: 'Add to plan' }).click();
  await main.getByRole('heading', { name: 'Plan', exact: true }).waitFor();
  await main.getByText('Beef Goulash').waitFor();
  await shot('12-plan');
});
await step('shopping: ticks survive, own items are scanned', async () => {
  await page.getByRole('link', { name: 'Shopping list' }).click();
  const garlic = main.getByRole('checkbox', { name: /^Garlic/i });
  await garlic.waitFor();
  await shot('13-shopping');
  await garlic.check(); await page.waitForTimeout(300); await page.reload();
  assert(await main.getByRole('checkbox', { name: /^Garlic/i }).isChecked());
  await page.fill('#extra', 'butter'); await page.getByRole('button', { name: 'Add', exact: true }).click();
  await main.getByText('CONTAINS: butter').waitFor();
  await page.fill('#extra', 'kitchen paper'); await page.getByRole('button', { name: 'Add', exact: true }).click();
  await shot('14-extras');
});
await step('a new allergy removes a planned recipe from plan and list', async () => {
  await profile('Allergies');
  await page.fill('#term', 'duck'); await page.getByRole('button', { name: 'Add term' }).click(); await page.getByRole('button', { name: 'Remove duck' }).waitFor();
  await nav('Plan');
  await main.getByText('a planned recipe is hidden').first().waitFor();
  assert.equal(await main.getByText('Bebek').count(), 0);
  await shot('15-plan-hidden');
  await page.getByRole('link', { name: 'Shopping list' }).click();
  await main.getByText(/planned recipes? (is|are) left out/).waitFor();
  assert.equal(await main.getByText(/duck|coconut milk/i).count(), 0);
  await profile('Allergies'); await page.getByRole('button', { name: 'Remove duck' }).click();
});
let backup, unlimited;
await step('limits have no default, then filter', async () => {
  await profile('Nutrition limits');
  assert.equal(await page.inputValue('#carbs'), ''); assert.equal(await page.inputValue('#protein'), '');
  await page.fill('#carbs', '60');
  await shot('9-settings');
  await nav('Browse');
  await filters();
  unlimited = parseInt(await main.getByRole('status').first().innerText());
  await page.getByRole('checkbox', { name: /At most 60 g carbs/ }).check();
  await main.getByText('Within your 60 g carb limit').first().waitFor();
});
await step('cuisine buttons and the exact list share one choice', async () => {
  const count = async () => +(await main.getByRole('status').first().innerText()).match(/^\d+/)[0];
  const until = async (ok) => { for (let i = 0; i < 40; i++) { const n = await count(); if (ok(n)) return n; await page.waitForTimeout(100); } throw new Error(`count stayed at ${await count()}`); };
  const chip = (n) => sheet.getByRole('button', { name: n, exact: true });
  const limited = await until((n) => n < unlimited);
  await page.getByRole('checkbox', { name: /At most 60 g carbs/ }).uncheck();
  const before = await until((n) => n > limited);
  await chip('All Asian').click(); const it = await until((n) => n > 0 && n < before);
  await chip('Latin American').click(); const both = await until((n) => n > it);
  await shut(); await main.getByRole('button', { name: /^Show \d+ desserts/ }).click(); await until((n) => n > both); await filters();
  await page.getByRole('checkbox', { name: /^Include desserts/ }).uncheck(); await until((n) => n === both);
  await shot('14-cuisines'); await shut(); await shot('14-cuisines-list'); await filters();
  await page.selectOption('#cuisine', 'peruvian'); await until((n) => n > 0 && n < it);
  assert.equal(await chip('All Asian').getAttribute('aria-pressed'), 'false');
  assert.equal(await chip('Peruvian').getAttribute('aria-pressed'), 'true');
  await chip('Clear cuisine').click();
  await until((n) => n === before);
  await page.getByRole('checkbox', { name: /At most 60 g carbs/ }).check(); await shut();
});
await step('dietary styles narrow the list and never show a hidden recipe', async () => {
  await filters(); await page.getByRole('checkbox', { name: /At most 60 g carbs/ }).uncheck(); await shut();
  const count = async () => +(await main.getByRole('status').first().innerText()).match(/^\d+/)[0];
  const chip = (n) => main.getByRole('button', { name: n, exact: true });
  const before = await count();
  await chip('Vegetarian').click();
  await page.waitForFunction((b) => +document.querySelector('main:not([hidden]) [role=status]').textContent.match(/^\d+/)[0] < b, before);
  assert(await count() > 0);
  await shot('11-styles');
  await chip('Vegetarian').click(); await chip('Low carb').click();
  await main.getByRole('button', { name: /^\d+ more need checking/ }).click(); await main.getByRole('checkbox', { name: /that need checking/ }).waitFor();
  const veg = await count();
  await main.getByRole('checkbox', { name: /that need checking/ }).check();
  await page.waitForFunction((b) => +document.querySelector('main:not([hidden]) [role=status]').textContent.match(/^\d+/)[0] > b, veg);
  await chip('Clear dietary style').click(); await shut();
  await chip('Low calorie').click();
  await sheet.getByText('Enter your own number.').waitFor(); await shot('12-number');
  await main.getByText('Open Filters and enter your own number').waitFor();
  await page.fill('#diet-kcal', '700'); await shut();
  await main.locator('h3').first().waitFor();
  for (const t of await main.locator('li a p').allInnerTexts()) { const m = t.match(/, (\d+) calories/); if (m) assert(+m[1] <= 700); }
  await shot('12-low-calorie');
  await main.locator('li a').first().click();
  await main.getByRole('heading', { name: 'Dietary styles' }).scrollIntoViewIfNeeded();
  await shot('13-detail-styles');
  await page.goBack();
  assert.equal(await chip('Low calorie').getAttribute('aria-pressed'), 'true');
  await chip('Low calorie').click();
});
await step('profile shows what is set and back returns to it', async () => {
  await nav('Profile');
  await main.getByText(/^Hiding .*Milk.* recipes shown\.$/).waitFor();
  await main.getByText(/at most 700 calories/).waitFor();
  await shot('15-profile');
  await main.getByRole('link', { name: /^About/ }).click(); await main.getByText('Unlicense').first().waitFor();
  await main.getByRole('button', { name: 'Back' }).click(); await main.getByRole('heading', { name: 'Profile' }).waitFor();
});
await step('backup reminder shows, waits, and ends with an export', async () => {
  await nav('Browse'); const card = main.getByRole('region', { name: 'Backup reminder' });
  await card.getByText(/^Only on this phone: .*2 own recipes/).waitFor(); await shot('21-reminder');
  assert.equal(await page.locator('nav').getByText('Backup due').count(), 1);
  await card.getByRole('button', { name: 'Not now' }).click(); await card.waitFor({ state: 'detached' });
  assert.equal(await page.locator('nav').getByText('Backup due').count(), 0);
  await page.evaluate(() => new Promise((r) => { const q = indexedDB.open('plain-recipes'); q.onsuccess = () => { const t = q.result.transaction('settings', 'readwrite'), o = t.objectStore('settings'); o.get('main').onsuccess = (e) => o.put({ ...e.target.result, remindAfter: '2020-01-01T00:00:00Z' }); t.oncomplete = () => { q.result.close(); r(); }; }; }));
  await page.reload(); await card.getByRole('link', { name: 'Back up' }).click();
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  await main.getByText('Backup created.').waitFor(); await nav('Browse'); await main.getByRole('heading', { name: 'Recipes' }).waitFor(); await card.waitFor({ state: 'detached' });
});
await step('removing a planned meal or a typed item can be undone, ticks included', async () => {
  const rows = () => page.evaluate(() => new Promise((r) => { const q = indexedDB.open('plain-recipes'); q.onsuccess = () => { const t = q.result.transaction(['plan', 'got', 'extras']), out = {}; for (const n of ['plan', 'got', 'extras']) t.objectStore(n).getAll().onsuccess = (e) => { out[n] = e.target.result; }; t.oncomplete = () => { q.result.close(); r(JSON.stringify(out)); }; }; }));
  const undo = page.getByRole('button', { name: 'Undo' });
  await nav('Plan'); await main.getByRole('heading', { name: 'Plan', exact: true }).waitFor();
  const before = await rows(), meal = main.locator('li').filter({ hasText: 'Beef Goulash' });
  await meal.getByRole('button', { name: 'Remove' }).click(); await meal.waitFor({ state: 'detached' });
  await page.getByText('Beef Goulash removed from').waitFor(); await shot('22-undo'); assert.notEqual(await rows(), before);
  await undo.click(); await meal.waitFor(); await undo.waitFor({ state: 'detached' }); assert.equal(await rows(), before);
  await page.getByRole('link', { name: 'Shopping list' }).click();
  const item = main.getByRole('button', { name: /^Remove / }).first(); await item.click(); await undo.click(); await item.waitFor(); assert.equal(await rows(), before);
  await item.click(); await undo.waitFor(); await undo.waitFor({ state: 'detached', timeout: 10000 }); assert.notEqual(await rows(), before);
  await page.evaluate((x) => new Promise((r) => { const q = indexedDB.open('plain-recipes'); q.onsuccess = () => { const t = q.result.transaction('extras', 'readwrite'); for (const e of x) t.objectStore('extras').put(e); t.oncomplete = () => { q.result.close(); r(); }; }; }), JSON.parse(before).extras);
});
await step('export, bad import, wipe, import', async () => {
  await profile('Backup and restore');
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export backup' }).click()]);
  backup = fs.readFileSync(await d.path(), 'utf8');
  const b = JSON.parse(backup);
  assert.deepEqual([b.recipes.length, b.favorites.length, b.nutrition.length, b.settings.allergens.length, b.plan.length, b.extras.length, b.version], [2, 1, 1, 3, 2, 2, 2]);
  assert(b.got.length >= 1);
  const up = (text) => page.setInputFiles('#import', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await up(JSON.stringify({ ...b, settings: { ...b.settings, allergens: ['milk', 'bogus'] } }));
  await main.getByText('Nothing was imported').waitFor();
  const wipe = async () => {
    await page.evaluate(() => new Promise((r) => { const q = indexedDB.open('plain-recipes'); q.onsuccess = () => { const t = q.result.transaction([...q.result.objectStoreNames], 'readwrite'); for (const n of q.result.objectStoreNames) t.objectStore(n).clear(); t.oncomplete = () => { q.result.close(); r(); }; }; }));
    await page.reload();
  };
  await wipe();
  // First screen: a damaged file changes nothing, a good one brings everything back and opens the allergy list.
  await up('{"app":"plain-recipes","version":9}'); await main.getByText('is not supported').waitFor();
  await up(backup); await main.getByText('brings back your allergy list').waitFor(); await shot('20-first-restore');
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await main.getByRole('heading', { name: 'Allergies' }).waitFor(); await page.getByText('Backup restored. Check your allergy list.').waitFor();
  assert(await page.getByRole('checkbox', { name: /^Milk/ }).isChecked()); await shot('20-restored');
  await nav('Browse'); await main.getByRole('heading', { name: 'Recipes' }).waitFor(); assert.equal(await main.getByText('Back up your data').count(), 0);
  // A file without an allergy list never skips that question.
  await wipe(); await up(JSON.stringify({ ...b, settings: null })); await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await main.getByText('It has no allergy list, so choose yours below').waitFor(); assert.equal(await page.locator('nav').count(), 0);
  await page.getByRole('button', { name: 'I have nothing to avoid' }).click();
  await profile('Backup and restore');
  // Files from before version 1.4 have no calorie limit.
  const { maxKcal: _, ...older } = b.settings;
  await up(JSON.stringify({ ...b, settings: older }));
  await page.getByRole('button', { name: 'Replace my data' }).click();
  await page.getByText('Backup restored').waitFor();
  await nav('Plan'); await main.getByText('Beef Goulash').waitFor();
  await profile('Allergies');
  assert(await page.getByRole('checkbox', { name: /^Milk/ }).isChecked());
});
await step('selection survives a restart', async () => {
  await page.goto('about:blank'); await page.goto(base);
  await page.fill('#search', 'arroz chaufa');
  await main.getByText('Every match is hidden').waitFor();
});
await step('scrolled pages stay below the status bar', async () => {
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-area-inset-top', '48px'));
  for (const r of ['', 'plan', 'shopping', 'allergies']) {
    await page.goto(`${base}#/${r}`); await main.locator('h1').waitFor();
    assert(await main.evaluate((m) => { m.scrollTop = 40; return m.getBoundingClientRect().top; }) >= 48, r);
  }
  await shot('16-inset');
});
await step('added text is marked and scanned', async () => {
  await page.goto(`${base}#/recipe/turkish-yogurt-soup`);
  await main.getByText('Missing from the ingredient list').waitFor(); await main.getByText('Typical amounts').waitFor();
  assert(await main.getByText('Added by this app, not by the author.').count() >= 3);
  await page.goto(`${base}#/recipe/soleier`); await main.getByText('Check before you cook').waitFor();
  await shot('17-added');
  await page.goto(`${base}#/recipe/two-ingredient-pancakes`); await main.getByText(/in the text this app added/).first().waitFor();
});
await step('dark theme', async () => { await page.emulateMedia({ colorScheme: 'dark' }); await page.goto(`${base}#/recipe/arroz-chaufa`); await main.getByText('Swaps', { exact: true }).waitFor(); assert(await main.locator('mark').first().evaluate((m) => getComputedStyle(m).color === getComputedStyle(m.parentElement).color)); await shot('10-dark'); });
await step('no outside requests, no errors', async () => { assert.deepEqual(outside, []); assert.deepEqual(errors, []); });
await browser.close(); server.close();

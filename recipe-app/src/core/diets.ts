/**
 * Dietary styles. These are preferences, not the allergy filter: they never change an allergy result.
 * Most styles are judged from the named ingredients. Nothing here estimates nutrition; calories and protein use the
 * existing estimates against a limit the user sets, and a recipe without an estimate never passes.
 *
 * A food in an ingredient list decides. One named only in the title or directions, an optional one, or one of several alternatives is CHECK.
 */
import { evaluate, type Trigger } from './allergens.ts';
import type { Settings } from './filter.ts';
import { ENTRIES, type Entry } from './lexicon.ts';
import { quantities } from './quantity.ts';
import { tokenize } from './text.ts';
import type { Allergen, Recipe } from './types.ts';

export const DIETS = ['vegetarian', 'vegan', 'lowcal', 'lowcarb', 'keto', 'protein', 'mediterranean', 'histamine', 'pescatarian', 'nogluten', 'nodairy'] as const;
export type Diet = (typeof DIETS)[number];
export type Fit = 'FITS' | 'CHECK' | 'NO';
export interface Reason { fit: Exclude<Fit, 'FITS'>; text: string; why: string }
export interface Verdict { fit: Fit; reasons: Reason[] }

const GROUPS = {
  redmeat: `beef; beef sirloin; pork tenderloin; lean ground beef; ground beef; minced beef; mince; stew beef; beef chuck; chuck; brisket; steak; skirt steak; flank steak; sirloin; ribeye; tenderloin; roast beef; oxtail; veal; tongue; tripe; kidney; liver; marrow; bone marrow; bone; pork; ground pork; pork belly; pork loin; pork shoulder; pork butt; pork chop; porkchop; pork rib; pig; pig's; pig feet; trotter; lamb; ground lamb; minced lamb; mutton; hogget; goat; kid; venison; rabbit; hare; boar; bison; meat; ground meat; minced meat; stew meat; gelatinous stock bone; giblet; offal; organ; rib; sparerib; spare rib; short rib; loin; shank; blood; pork skin; casing; hog casing; sweetbread; ground beef patty; beef stock; beef broth; veal stock; bone broth; meat broth; meat stock; pork stock; lamb stock; demi glace; steak tartare`,
  processed: `sausage; andouille; andouille sausage; chorizo; chirozo; chourico; linguica; bratwurst; kielbasa; rookworst; falukorv; salsiccia; italian sausage; breakfast sausage; hot dog; frank; frankfurter; wiener; chipolata; morcilla; black pudding; blood sausage; mortadella; bologna; merguez; mettwurst; liverwurst; pate; haggis; ham; salami; pepperoni; deli meat; deli chicken; deli turkey; deli; lunch meat; lunchmeat; cold cut; luncheon meat; spam; cured meat; smoked meat; corned beef; pastrami; bacon; bacon bit; speck; lardon; pancetta; guanciale; prosciutto; serrano ham; jamon; rasher; turkey bacon; canadian bacon; back bacon; smoked bacon; speklapjes; capocollo; bresaola; ham stock; charcuterie; charcutery; chicken nugget`,
  poultry: `chicken; ground chicken; minced chicken; ckicken; chicken breast; chicken thigh; chicken wing; chicken leg; chicken drumstick; whole chicken; chicken liver; hen; rooster; poultry; turkey; turkey breast; ground turkey; duck; goose; quail; pheasant; chicken stock; chicken broth; turkey stock; cream of chicken; cream of chicken soup`,
  /** Names of dishes, not ingredients: "Mushroom Stroganoff" names no meat. They count only in an ingredient list. */
  meatdish: `meatball; meat ball; meatloaf; frikadelle; burger; hamburger; cheeseburger; schnitzel; gyro; ragu; bolognese; bolognese sauce; carbonara; stroganoff; potpy; pot pie; potpie; vareniki; pelmeni`,
  meatfat: `lard; tallow; suet; dripping; drippings; fatback; duck fat; goose fat; chicken fat; beef fat; pork fat; animal fat; gelatin; gelatine; marshmallow`,
  maybemeat: `stock; broth; bouillon; bullion; bulion; bouillon cube; stock cube; bouillon granule; stock powder; broth powder; consomme; goya; knorr; maggi; maggi cube; oxo; better than bouillon; better than bullion; gravy; gravy mix; gravy powder; gravy granule; brown gravy; fat; grease; rennet; baked bean; refried bean; canned chili; canned soup; soup packet; soup mix; onion soup mix; cream of mushroom; cream of mushroom soup; cream of celery; cream of celery soup; campbell's; stuffing; stuffing mix; filling; ravioli; tortellini; tortelloni; empanada; egg roll; spring roll; dumpling; gyoza; wonton; pierogi; candy; chowder; bisque; farofa; delicatessen; delicatessen product; sandwich`,
  mollusc: `clam; mussel; oyster; scallop; squid; calamari; octopus; cuttlefish; snail; escargot; abalone; conch; whelk; cockle; clam juice; periwinkle; mollusc; mollusk; vieira; tripang; clamato; oyster sauce`,
  honey: `honey; honey mustard; mead`,
  starch: `rice; white rice; brown rice; basmati; basmati rice; jasmine rice; arborio; arborio rice; carnaroli; vialone; vialone nano; bomba; bomba rice; risotto rice; risotto; sushi rice; long grain rice; wild rice; glutinous rice; rice cake; rice cracker; rice paper; rice noodle; rice vermicelli; glass noodle; cellophane noodle; mung bean noodle; bean thread noodle; sweet potato noodle; vermicelli rice noodle; rice stick; quinoa; millet; amaranth; sorghum; teff; oat; oats; rolled oat; oatmeal; oat flour; oat bran; porridge; porridge oat; steel cut oat; oat milk; rice milk; granola; muesli; buckwheat; buckwheat flour; buckwheat groat; kasha; soba; soba noodle; buckwheat noodle; rice flour; brown rice flour; glutinous rice flour; sticky rice flour; corn flour; cornflour; maize flour; masa flour; masa; masa harina; harina pan; potato flour; tapioca flour; chickpea flour; gram flour; besan; gluten free flour; gluten free flour blend; glutenfree flour; gluten free bread; gluten free pasta; cornstarch; corn starch; starch; potato starch; tapioca; tapioca starch; tapioca pearl; arrowroot; custard powder; pudding mix; potato; potatoe; pototoe; pototo; sweet potato; yam; russet; russet potato; yukon gold; yukon gold potato; mashed potato; cassava; manioc; yuca; taro; plantain; corn; sweetcorn; corn kernel; baby corn; corn on the cob; hominy; cornmeal; corn meal; corn grit; grit; polenta; popcorn; popping corn; popcorn kernel; cornbread; corn bread; cornbread mix; baking mix; bisquick; tortilla; tortilla wrap; corn tortilla; flour tortilla; taco shell; corn taco shell; tostada; totopos; tortilla chip; corn chip; potato chip; chip; crisps; french fry; frozen fry; frozen french fry; tater tot; hash brown; farofa; dough; batter; maque choux; potato salad; gnocchi; chestnut; breadfruit; water chestnut; barley; rye; beer; kvass`,
  sugar: `sugar; brown sugar; white sugar; caster sugar; castor sugar; powdered sugar; icing sugar; confectioner's sugar; granulated sugar; cane sugar; vanilla sugar; pearl sugar; coconut sugar; honey; molasses; treacle; maple syrup; maple; syrup; simple syrup; corn syrup; golden syrup; agave; grenadine; condensed milk; sweetened condensed milk; dulce de leche; jam; jelly; marmalade; apricot jam; fruit preserve; applesauce; apple sauce; cranberry sauce; candied fruit; caramel; caramel sauce; toffee; butterscotch; fudge; candy; candy bar; marshmallow; ice cream; icecream; milkshake; sprinkles; sprinkle; icing; frosting; ganache; ganish; chocolate; dark chocolate; milk chocolate; white chocolate; chocolate chip; chocolate bar; chocolate powder; coverture chocolate; chocolate syrup; chocolate sauce; hot chocolate; nutella; cola; coke; lemonade; ginger ale; ginger beer; tonic; nectar; orange juice; apple juice; pineapple juice; juice; raisin; sultana; currant; date; prune; dried fruit; liqueur; orange liqueur; cointreau; triple sec; cassis; creme de cassis; limoncello; irish cream; baileys; amaretto; port; mead; pomegranate molasses; smoothie; kombucha; pudding; instant pudding; lemon curd`,
  sweetsauce: `ketchup; catsup; bbq sauce; barbecue sauce; barbeque sauce; steak sauce; brown sauce; hp sauce; sweet chili sauce; sweet chilli sauce; plum sauce; sweet and sour sauce; cocktail sauce; hoisin; hoisin sauce; teriyaki; teriyaki sauce; kecap manis; sweet soy sauce; tonkatsu sauce; bulldog sauce; oyster sauce; honey mustard; sweet relish; pickle relish; relish; chutney; mango chutney; pasta sauce; spaghetti sauce; pizza sauce; enchilada sauce; gochujang; sriracha; sriacha; sriracha sauce; mirin; peanut sauce; satay; dressing; salad dressing; coleslaw; gravy; gravy mix; gravy granule; soup; tomato soup; baked bean; protein powder; sauce; stuffing; wrap; filling; curry sauce; thousand island; marinade; glaze; coating; coating mix; meatball; meat ball; meatloaf; sweetener`,
  legume: `bean; kidney bean; black bean; pinto; pinto bean; navy bean; white bean; cannellini; cannellini bean; cannelini; cannelini bean; borlotti; broad bean; fava bean; lima bean; butter bean; butterbean; mung bean; adzuki; azuki; azuki bean; black eyed pea; chickpea; chick pea; garbanzo; garbanzo bean; lentil; red lentil; pea; split pea; green pea; legume; dal; dhal; lupin; haricot; baked bean; refried bean; hummus; houmous; garrofo`,
  fruit: `apple; green apple; pear; quince; peach; nectarine; apricot; plum; cherry; sour cherry; grape; cranberry; blueberry; mulberry; elderberry; johannesbeer; gooseberry; banana; bannana; pineapple; mango; papaya; kiwi; kiwifruit; passionfruit; passion fruit; pomegranate; melon; cantaloupe; watermelon; fig; orange; naranja; seville orange; bitter orange; mandarin; clementine; tangerine; grapefruit; fruit; jackfruit; guava; lychee; persimmon; dragonfruit; tamarind; tamarind paste; tamarind concentrate; berry; citrus`,
  starchyveg: `parsnip; beet; beetroot; rutabaga; swede; pumpkin; pumpkin puree; butternut; butternut squash; butternut pumpkin`,
  /** For low carb these matter only in larger amounts. */
  milky: `milk; whole milk; skim milk; skimmed milk; evaporated milk; buttermilk; kefir; yogurt; yoghurt`,
  rootveg: `carrot; celeriac; celery root; wine; red wine; white wine; sherry; marsala; sake; cashew; pistachio; strawberry; raspberry; blackberry; rhubarb`,
  agedcheese: `cheese; cheddar; cheddar cheese; parmesan; parmesan cheese; parmesean; parmasan; parmigiano; parmigiano reggiano; reggiano; pecorino; pecorino romano; romano; romano cheese; gouda; edam; edamer; emmental; emmentaler; emental; emmenthal; gruyere; appenzeller; tilsitter; mimolette; comte; brie; camembert; roquefort; gorgonzola; stilton; blue cheese; provolone; monterey jack; montery jack; monterey; montery; pepper jack; jack cheese; colby; havarti; fontina; asiago; grana padano; grana; swiss cheese; raclette; manchego; kashkaval; scamorza; velveeta; american cheese; cacio; queijo; kase; kaese; fromage; formaggio; fondue; cheesy; cheeze; oaxaca; oaxaca cheese; quesillo; cotija; queso; au gratin; mac'n'cheese; mac and cheese; macaroni and cheese; mac n cheese; alfredo; alfredo sauce; pesto; pesto sauce; basil pesto; green pesto; red pesto; cheesecake; pizza; quesadilla; quiche`,
  histamine: `wine; red wine; white wine; port; sherry; marsala; madeira; champagne; prosecco; zinfandel; primitivo; muskat; pinot; pinot grigio; pinot noir; negro; sauvignon; sauvignon blanc; blanc; chardonnay; gluhwein; vermouth; brandy; cognac; whisky; whiskey; bourbon; scotch; rum; vodka; gin; tequila; mezcal; cachaca; kirsch; grappa; mistra; limoncello; liqueur; orange liqueur; cointreau; triple sec; cassis; creme de cassis; sake; mirin; rice wine; shaoxing; shaoxing wine; spirit; alcohol; ethanol; cider; mead; moonshine; beer; bier; ale; stout; porter; lager; wheat beer; weißbier; guinness; kvass; irish cream; baileys; bitters; kombucha; scoby; amaretto; pama;
    vinegar; white vinegar; wine vinegar; red wine vinegar; white wine vinegar; cider vinegar; apple cider vinegar; balsamic; balsamic vinegar; rice vinegar; rice wine vinegar; malt vinegar; pickle; gherkin; gerkin; cornichon; pickled cucumber; pickled gherkin; pickled jalapeno; pickled onion; pickled pepper; caper; capers; sauerkraut; kimchi; pickle relish; relish; sweet relish; olive; black olive; green olive; kalamata; kalamon; gaeta;
    tomato; tomatos; tomatoe; cherry tomato; plum tomato; san marzano; san marzano tomato; roma tomato; canned tomato; tinned tomato; sun dried tomato; tomato paste; tomato puree; tomato passata; passata; tomato concentrate; tomato juice; tomato vegetable juice cocktail; sugo; tomatillo; pureed tomato; crushed tomato; diced tomato; chiltomate; tomato sauce; tomato pasta sauce; pasta sauce; spaghetti sauce; pizza sauce; marinara; marinara sauce; fradiavolo sauce; tomato soup; salsa; salsa verde; pico de gallo; ketchup; catsup; bbq sauce; barbecue sauce; barbeque sauce; enchilada sauce; taco sauce; cocktail sauce; bolognese; bolognese sauce; ragu; harissa; harissa paste;
    spinach; baby spinach; spinach leaf; spinache; florentine; saag; palak; eggplant; eggplants; aubergine; avocado; guacamole; mushroom; shroom; button mushroom; champignon; cremini; crimini; portobello; portabello; shiitake; shitake; maitake; porcini; chanterelle; morel; enoki; truffle; wood ear; oyster mushroom; king oyster mushroom; cream of mushroom; cream of mushroom soup;
    lemon; lime; citrus; orange; naranja; seville orange; bitter orange; mandarin; clementine; tangerine; grapefruit; lemon juice; lime juice; orange juice; zest; lemon zest; lime zest; orange zest; orange peel; lemon peel; lemonade; lemon curd; strawberry; banana; bannana; pineapple; pineapple juice; kiwi; kiwifruit; papaya; raspberry;
    cocoa; cocoa powder; cacao; chocolate; dark chocolate; milk chocolate; white chocolate; chocolate chip; chocolate bar; chocolate powder; coverture chocolate; chocolate syrup; chocolate sauce; hot chocolate; nutella; ganache; ganish; walnut; cashew; seaweed; nori; kombu; wakame; kelp; msg; monosodium glutamate; marmite; vegemite; liquorice; licorice; tamari; miso; miso paste; miso soup; coconut aminos;
    stock; broth; bouillon; bullion; bulion; bouillon cube; stock cube; bouillon granule; stock powder; broth powder; consomme; chicken stock; beef stock; vegetable stock; vegetable broth; chicken broth; beef broth; veal stock; bone broth; meat broth; meat stock; pork stock; turkey stock; lamb stock; ham stock; vegetable bouillon; demi glace; goya; knorr; maggi; maggi cube; oxo; better than bouillon; better than bullion; gravy; gravy mix; gravy powder; gravy granule; brown gravy; worcestershire; worcestershire sauce; worchestershire; worchestershire sauce; worcester sauce; oyster sauce; mayonnaise; mayo; mayonaise; mayonnese; aioli; mustard; yellow mustard; dijon; dijon mustard; grain mustard; whole grain mustard; english mustard; brown mustard; honey mustard; prepared mustard; mustard sauce; hot sauce; pepper sauce; frank's redhot; tabasco; tabasco sauce; sriracha; sriacha; sriracha sauce; chili sauce; sweet chili sauce; chili garlic sauce; chipotle pepper in adobo; adobo sauce; brown sauce; steak sauce; vinaigrette; dressing; salad dressing; caesar; caesar dressing; ranch; ranch dressing; thousand island; coleslaw; potato salad; curry paste; red curry paste; green curry paste; massaman curry paste; yacai; yibin chili oil; tom yam; tom yam kung; chutney; horseradish sauce; prepared horseradish; pizza; lemon extract`,
  /** Items that published low-histamine lists disagree on most. */
  histaminemaybe: `yeast; dry yeast; active dry yeast; instant yeast; fresh yeast; baker's yeast; brewer's yeast; sourdough; sourdough bread; sourdough starter; levain; starter; yogurt; yoghurt; greek yogurt; sour cream; creme fraiche; buttermilk; kefir; ayran; labneh; feta; halloumi; paneer; tzatziki; raita; raitha; egg white; ground beef; ground pork; ground turkey; ground meat; minced beef; minced meat; minced lamb; ground lamb; mince; meatball; burger; hamburger; meatloaf; liver; kidney; heart; offal; organ; coffee; espresso; coffee bean; tea; black tea; green tea; tea bag; teabag; matcha; chili; chilli; chile; chilies; chillies; chilli powder; chili powder; chile powder; chili flake; chilli flake; red pepper flake; red paper flake; pepper flake; cayenne; cayenne pepper; jalapeno; jalepeno; habanero; serrano; serrano pepper; scotch bonnet; chili pepper; chilli pepper; hot pepper; red chili; green chili; red chilli; green chilli; piquin; chili paste; curry powder; curry; garam masala; masala; tikka masala; almond; almond meal; hazelnut; pecan; pistachio; nut; chopped nut; sunflower seed; sunflower; plum; prune; pear; raisin; dried fruit; date; fig; citric acid; cranberry; rhubarb; buckwheat; malt; malt extract; sausage; adobo; adobo seasoning; sazon; taco seasoning; seasoning mix; seasoning packet; fajita seasoning; cajun seasoning; seasoning; soup; sauce; soup mix; marinade; dip; condiment; horseradish; bread; filling; fruit; juice; berry; vegetable; mixed vegetable; green; zaatar; za'atar; jam; fruit preserve; marmalade; white bread; baguette; pita; pita bread; bun; brioche; ciabatta; toast`,
  butterfat: `butter; buttered; ghee; clarified butter; margarine; margerine; cream; heavy cream; whipping cream; whipped cream; double cream; single cream; clotted cream; sour cream; creme; creme fraiche; half and half; shortening; crisco; vegetable shortening; lard; tallow; suet; fatback; dripping; drippings; puff pastry; shortcrust pastry; cookie; cake; muffin; biscuit; alfredo; alfredo sauce; bechamel; bechamel sauce; croissant; coconut oil; mayonnaise; mayo; ice cream; coconut milk; coconut cream; cream of coconut`,
  soysauce: `soy sauce; soya sauce; shoyu; dark soy sauce; light soy sauce; low sodium soy sauce; tamari; hoisin; hoisin sauce; teriyaki; teriyaki sauce; miso; miso paste; fish sauce; oyster sauce`,
  oliveoil: `olive oil; extra virgin olive oil`,
  unnamedoil: `oil; cooking oil; neutral oil; frying oil; cooking spray; oil spray`,
  plants: `tomato; tomatos; cherry tomato; plum tomato; san marzano; san marzano tomato; roma tomato; canned tomato; crushed tomato; diced tomato; tomato passata; passata; tomato puree; tomato sauce; zucchini; zuccini; courgette; eggplant; eggplants; aubergine; bell pepper; red pepper; green pepper; sweet pepper; capsicum; cucumber; spinach; baby spinach; spinach leaf; kale; chard; swiss chard; lettuce; romaine; arugula; escarole; endive; chicory; collard green; broccoli; broccli; cauliflower; cabbage; brussel sprout; brussels sprout; asparagus; artichoke; artichoke heart; olive; black olive; green olive; kalamata; kalamon; gaeta; carrot; celery; leek; fennel; beet; beetroot; radish; mushroom; champignon; button mushroom; cremini; crimini; squash; butternut squash; pumpkin; okra; green bean; vegetable; mixed vegetable; veggie; green; avocado; quinoa; bulgur; bulghur; farro; spelt; barley; whole wheat; whole wheat flour; wholemeal; brown rice; almond; walnut; hazelnut; pistachio; pine nut`,
  sweeteners: `stevia; erythritol; monk fruit; xylitol`,
} as const;
type Group = keyof typeof GROUPS;

/** Wheat and gluten foods count as starch unless the food is used by the spoon or is mostly protein. */
const NOT_STARCH = /soy|soya|shoyu|hoisin|teriyaki|ponzu|kecap|douban|bean paste|gochujang|bulldog|tonkatsu|miso|tamari|doenjang|amino|douchi|seitan|gluten|yeast|malt vinegar|worcest|surimi|marmite|vegemite/;

interface Word { groups: Set<Group>; entry: Entry | undefined; phrase: string }
const WORDS = new Map<string, Word>();
let MAX = 1;
const keyOf = (p: string) => tokenize(p).map((t) => t.stem).join(' ');
for (const [k, entry] of ENTRIES) {
  const w: Word = { groups: new Set(), entry, phrase: entry.phrase };
  if ((entry.contains.includes('wheat') || entry.contains.includes('gluten')) && !NOT_STARCH.test(entry.phrase)) w.groups.add('starch');
  WORDS.set(k, w);
  MAX = Math.max(MAX, k.split(' ').length);
}
for (const [g, list] of Object.entries(GROUPS) as [Group, string][]) for (const p of list.split(';')) {
  const phrase = p.trim(), k = keyOf(phrase);
  if (!k) continue;
  if (!WORDS.has(k)) WORDS.set(k, { groups: new Set(), entry: undefined, phrase });
  WORDS.get(k)!.groups.add(g);
  MAX = Math.max(MAX, k.split(' ').length);
}
/** Phrases in the lists above that the lexicon does not know. Kept empty by a test, so a typo cannot hide. */
export const STRAY = [...WORDS.values()].filter((w) => !w.entry).map((w) => w.phrase);

interface Food { text: string; word: Word; where: 'list' | 'text'; soft: string | null; grams: number | null; measured: boolean; line: Food[] }
const CHOICE = 'one of several choices';

function foodsIn(line: string, where: Food['where']): Food[] {
  const toks = tokenize(line.replace(/https?:\/\/\S+|\]\([^)]*\)/g, (m) => ' '.repeat(m.length)));
  const out: Food[] = [];
  const q = where === 'list' ? quantities(line) : [];
  const first = q.find((x) => x.unit !== 'count') ?? q[0];
  const grams = !first ? null : first.unit !== 'count' ? first.max : /^(pinch|dash|drop)/.test(first.measure ?? '') ? 1 : null;
  for (let i = 0; i < toks.length; ) {
    let n = Math.min(MAX, toks.length - i), word: Word | undefined;
    for (; n > 0; n--) {
      const span = toks.slice(i, i + n);
      if (span.some((t, k) => k > 0 && !t.glued)) continue;
      word = WORDS.get(span.map((t) => t.stem).join(' '));
      if (word) break;
    }
    if (word) {
      const before = line.slice(Math.max(0, toks[i]!.start - 14), toks[i]!.start);
      const soft = /(vegan|vegetarian|veggie|plant.based|meatless|mock)\W*$/i.test(before) ? 'may be a plant-based version' : null;
      out.push({ text: line.slice(toks[i]!.start, toks[i + n - 1]!.end), word, where, soft, grams, measured: !!first, line: out });
    }
    i += Math.max(n, 1);
  }
  if (where === 'list') {
    if (/\boptional/i.test(line)) for (const f of out) f.soft ??= 'optional';
    // "butter or oil", "chicken/vegetable stock"
    if (/\bor\b|\w\/[a-z]/i.test(line) && new Set(out.map((f) => f.word)).size > 1) for (const f of out) f.soft ??= CHOICE;
  }
  return out;
}

const phrasesOf = (t: string) => foodsIn(t, 'text').map((f) => f.word);

interface Facts { foods: Food[]; empty: boolean }
/** Linked recipes count as ingredients. */
function collect(r: Recipe, byId: (id: string) => Recipe | undefined): Facts {
  const foods: Food[] = [], seen = new Set<string>(), queue: Recipe[] = [r];
  let empty = true;
  while (queue.length) {
    const x = queue.shift()!;
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    for (const g of x.ingredients) for (const l of g.items) { empty = false; foods.push(...foodsIn(l, 'list')); }
    for (const l of x.added?.ingredients ?? []) foods.push(...foodsIn(l, 'list'));
    for (const l of [x.title, ...x.directions, ...(x.added?.steps ?? [])]) foods.push(...foodsIn(l, 'text').filter((f) => !f.word.entry?.listOnly && !f.word.groups.has('meatdish')));
    for (const id of x.links) { const l = byId(id); if (l) queue.push(l); }
  }
  return { foods, empty };
}
const memo = new WeakMap<Recipe, Facts>();
const facts = (r: Recipe, byId: (id: string) => Recipe | undefined) => { let f = memo.get(r); if (!f) memo.set(r, (f = collect(r, byId))); return f; };

type Rule = { no: Group[]; maybe?: Group[]; contains?: Allergen[]; check?: Allergen[]; why: string };
const MEAT: Group[] = ['redmeat', 'processed', 'poultry', 'meatdish', 'meatfat'];
const RULES: Partial<Record<Diet, Rule>> = {
  vegetarian: { no: [...MEAT, 'mollusc'], maybe: ['maybemeat'], contains: ['fish', 'shellfish'], check: ['fish', 'shellfish'], why: 'meat, fish or an animal product' },
  pescatarian: { no: MEAT, maybe: ['maybemeat'], why: 'meat or an animal product' },
  vegan: { no: [...MEAT, 'mollusc', 'honey'], maybe: ['maybemeat'], contains: ['fish', 'shellfish', 'milk', 'egg'], check: ['fish', 'shellfish', 'milk', 'egg'], why: 'an animal product' },
  mediterranean: { no: ['redmeat', 'processed', 'meatfat', 'butterfat', 'sugar'], maybe: ['meatdish', 'maybemeat', 'soysauce'], why: 'red or processed meat, butter, cream or sugar' },
  lowcarb: { no: ['starch', 'sugar', 'legume'], maybe: ['fruit', 'sweetsauce', 'starchyveg', 'milky'], why: 'starch, sugar or beans' },
  keto: { no: ['starch', 'sugar', 'legume', 'fruit'], maybe: ['sweetsauce', 'rootveg', 'starchyveg', 'milky'], why: 'starch, sugar, beans or sweet fruit' },
  histamine: { no: ['histamine', 'agedcheese', 'processed', 'mollusc', 'legume'], maybe: ['histaminemaybe'], contains: ['fish', 'shellfish', 'soy', 'peanut'], why: 'listed as high in histamine or as a trigger' },
};
const CARBS: ReadonlySet<Group> = new Set<Group>(['starch', 'sugar', 'legume', 'fruit']);
/** In a sentence these are verbs or what comes out of the pan: "grease the tin", "mince the garlic", "drain the fat". */
const NOT_IN_TEXT = /^(grease|greased|mince|fat|stuffing|bone|drippings?|heart|rib|tongue|organ|blood|starter|juice|syrup|peel|glaze|filling|casing)$/;
const STOCK = /stock|broth|bouillon|bullion|bulion/;
/** The allergen lexicon asks for a label check here, but the ordinary product is plant-based: dried pasta and vegetable stock. */
const PLANT_BASED = /^(pasta|spaghetti|penne|penne rigate|fusilli|macaroni|macaroni pasta|elbow macaroni|elbow pasta|linguine|fettuccine|fettucine|rigatoni|rigati|orzo|farfalle|bucatini|angel hair|mostaccioli|vermicelli|vegetable (stock|broth|bouillon)|serrano)$/;
/** Grams or millilitres in the whole recipe. At most this much starch and sugar together is ignored for low carb and Mediterranean. */
export const SMALL = 15;

const byLimit = (limit: number | null, value: number | undefined, most: boolean, name: string): Verdict => {
  if (limit === null) return { fit: 'NO', reasons: [{ fit: 'NO', text: name, why: 'you have not set a number yet' }] };
  if (value === undefined) return { fit: 'NO', reasons: [{ fit: 'NO', text: name, why: 'not enough data for an estimate' }] };
  const ok = most ? value <= limit : value >= limit;
  return ok ? { fit: 'FITS', reasons: [] } : { fit: 'NO', reasons: [{ fit: 'NO', text: name, why: `about ${value}, your limit is ${limit}` }] };
};

export function judgeDiet(d: Diet, r: Recipe, scan: Trigger[], byId: (id: string) => Recipe | undefined, s: Pick<Settings, 'maxCarbs' | 'minProtein' | 'maxKcal'>): Verdict {
  const n = r.nutrition?.perServing ?? undefined;
  if (d === 'lowcal') return byLimit(s.maxKcal, n?.kcal, true, 'Calories');
  if (d === 'protein') return byLimit(s.minProtein, n?.protein, false, 'Protein');
  if (d === 'nogluten' || d === 'nodairy') {
    const { status, triggers } = evaluate(scan, { allergens: [d === 'nogluten' ? 'gluten' : 'milk'], custom: [] }, []);
    const fit = status === 'NO MATCH FOUND' ? 'FITS' : status === 'CONTAINS' ? 'NO' : 'CHECK';
    return { fit, reasons: unique(triggers.filter((t) => t.status !== 'INFO').map((t) => ({ fit: t.status === 'CONTAINS' ? 'NO' : 'CHECK', text: t.text, why: t.why }))) };
  }
  // With the user's own carb limit and an estimate, the number decides for low carb and can rule out keto.
  if ((d === 'lowcarb' || d === 'keto') && s.maxCarbs !== null && n) {
    const v = byLimit(s.maxCarbs, n.carbs, true, 'Carbs');
    if (v.fit === 'NO' || d === 'lowcarb') return v;
  }
  const rule = RULES[d]!, { foods, empty } = facts(r, byId);
  const reasons: Reason[] = [];
  const listed = new Set(foods.filter((f) => f.where === 'list').map((f) => f.word.phrase));
  const small: Food[] = [];
  const offends = (f: Food) => rule.no.some((g) => f.word.groups.has(g)) || !!rule.contains?.some((a) => f.word.entry?.contains.includes(a));
  const inTitle = phrasesOf(r.title).some((w) => rule.no.some((g) => !CARBS.has(g) && w.groups.has(g)) || rule.contains?.some((a) => w.entry?.contains.includes(a)));
  if (d === 'histamine') for (const w of phrasesOf(r.title)) if (w.groups.has('histaminemaybe')) reasons.push({ fit: 'CHECK', text: w.phrase, why: 'lists disagree, or depends on the product' });
  const stockListed = [...listed].some((p) => STOCK.test(p));
  for (const f of foods) {
    const { groups, entry } = f.word;
    const no = offends(f);
    const maybe = !no && (rule.maybe?.some((g) => groups.has(g)) || (rule.check?.some((a) => entry?.check.includes(a)) && !(PLANT_BASED.test(f.word.phrase))));
    if (!no && !maybe) continue;
    if (d === 'lowcarb' && maybe && groups.has('milky') && f.grams !== null && f.grams <= 250) continue;
    if (f.where === 'text' && (NOT_IN_TEXT.test(f.word.phrase) || (STOCK.test(f.word.phrase) ? stockListed : maybe))) continue;
    if (f.where === 'text') { if (!listed.has(f.word.phrase)) reasons.push({ fit: 'CHECK', text: f.text, why: 'named in the title or directions only' }); continue; }
    if (maybe) { reasons.push({ fit: 'CHECK', text: f.text, why: d === 'histamine' ? 'lists disagree, or depends on the product' : 'depends on the product or the amount' }); continue; }
    // "beef or turkey" leaves no choice without meat, and a dish named after it is not one without it.
    const choice = f.soft !== CHOICE || (!inTitle && f.line.some((x) => !offends(x) && !x.word.groups.has('meatfat') && !x.word.groups.has('maybemeat')));
    if (f.soft && choice) { reasons.push({ fit: 'CHECK', text: f.text, why: f.soft }); continue; }
    const carbOnly = (d === 'lowcarb' || d === 'keto' || d === 'mediterranean') && rule.no.every((g) => !groups.has(g) || CARBS.has(g));
    if (carbOnly && !f.measured) { reasons.push({ fit: 'CHECK', text: f.text, why: 'no amount given' }); continue; }
    if (carbOnly && f.grams !== null && f.grams <= SMALL && r.kind !== 'drink') { small.push(f); continue; }
    reasons.push({ fit: 'NO', text: f.text, why: rule.why });
  }
  if (small.length && (d === 'keto' || small.reduce((a, f) => a + f.grams!, 0) > SMALL)) reasons.push(...small.map((f) => ({ fit: 'CHECK' as const, text: f.text, why: 'small amount' })));
  if (d === 'mediterranean') {
    const has = (g: Group) => foods.some((f) => f.where === 'list' && f.word.groups.has(g));
    if (!has('oliveoil')) reasons.push(has('unnamedoil') ? { fit: 'CHECK', text: 'Oil', why: 'the type of oil is not named' } : { fit: 'NO', text: 'Olive oil', why: 'not listed' });
    if (!has('plants') && !has('legume') && !foods.some((f) => f.where === 'list' && (f.word.groups.has('mollusc') || f.word.entry?.contains.includes('fish')))) reasons.push({ fit: 'NO', text: 'Vegetables, beans, whole grains, nuts or fish', why: 'none listed' });
  }
  if (empty) reasons.push({ fit: 'CHECK', text: r.title, why: 'no ingredient list' });
  for (const t of scan) if (t.status === 'UNVERIFIED' && !t.allergens.length) reasons.push({ fit: 'CHECK', text: t.text, why: t.why });
  return { fit: reasons.some((x) => x.fit === 'NO') ? 'NO' : reasons.length ? 'CHECK' : 'FITS', reasons: unique(reasons) };
}

function unique(l: Reason[]): Reason[] {
  const seen = new Set<string>();
  return l.sort((a, b) => +(b.fit === 'NO') - +(a.fit === 'NO')).filter((x) => { const k = x.fit + x.text.toLowerCase(); return seen.has(k) ? false : !!seen.add(k); });
}

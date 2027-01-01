/**
 * phrases | exact USDA description | grams per unit ("each=110 large=150 clove=3 stick=113 slice=28")
 * "cup=" overrides the density derived from USDA household portions.
 * A leading ~ marks an assumption about the product (fat level, brand, cut), which caps confidence at "low".
 * Foods whose nutrition cannot be pinned down ("cheese", "beef", "sauce") are deliberately absent.
 */
export const FOOD_TABLE = `
butter; unsalted butter; clarified butter | Butter, salted | stick=113 each=113
ghee | Butter, Clarified butter (ghee)
margarine | ~Margarine, regular, 80% fat, composite, stick, with salt | stick=113
lard | Lard
tallow; suet | Fat, beef tallow
olive oil; extra virgin olive oil | Oil, olive, salad or cooking
oil; vegetable oil; canola oil; canola; sunflower oil; neutral oil; cooking oil; rapeseed oil; corn oil; frying oil | Oil, canola
sesame oil; toasted sesame oil | Oil, sesame, salad or cooking
peanut oil | Oil, peanut, salad or cooking
coconut oil | Oil, coconut
egg | Egg, whole, raw, fresh | each=50 whole=50 small=38 medium=44 large=50
egg yolk; yolk | Egg, yolk, raw, fresh | each=17
egg white | Egg, white, raw, fresh | each=33
milk; whole milk | Milk, whole, 3.25% milkfat, with added vitamin D
skim milk; skimmed milk | Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)
buttermilk | ~Milk, buttermilk, fluid, cultured, lowfat
evaporated milk | Milk, canned, evaporated, with added vitamin D and without added vitamin A | can=354
condensed milk; sweetened condensed milk | Milk, canned, condensed, sweetened
coconut milk | ~Nuts, coconut milk, canned (liquid expressed from grated meat and water) | fiber=0 can=400 cans=400
heavy cream; whipping cream; heavy whipping cream; double cream | Cream, fluid, heavy whipping
sour cream | Cream, sour, cultured
creme fraiche | ~Cream, fluid, heavy whipping
half and half | Cream, fluid, half and half
yogurt; yoghurt; plain yogurt | ~Yogurt, plain, whole milk
greek yogurt | ~Yogurt, Greek, plain, whole milk | cup=245
cream cheese | Cheese, cream
mascarpone | ~Cheese, cream
cheddar; cheddar cheese | Cheese, cheddar | cup=113 slice=28
mozzarella; mozzarella cheese | ~Cheese, mozzarella, whole milk | cup=113 slice=28
parmesan; parmesan cheese; parmigiano; parmigiano reggiano | Cheese, parmesan, grated | cup=100
pecorino romano; pecorino; romano cheese | Cheese, romano | cup=100
feta; feta cheese | Cheese, feta
ricotta; ricotta cheese | ~Cheese, ricotta, whole milk
gruyere; comte | Cheese, gruyere | cup=108 slice=28
swiss cheese; emmental; emmentaler; emental | Cheese, swiss | cup=108 slice=28
gouda | Cheese, gouda | cup=113 slice=28
edam; edamer | Cheese, edam | cup=113 slice=28
monterey jack; montery jack | Cheese, monterey | cup=113 slice=28
sugar; white sugar; granulated sugar; caster sugar | Sugars, granulated
brown sugar | Sugars, brown | cup=213
powdered sugar; icing sugar | Sugars, powdered
honey | Honey
maple syrup | Syrups, maple
flour; all purpose flour; plain flour; white flour | Wheat flour, white, all-purpose, enriched, unbleached
wheat flour | ~Wheat flour, white, all-purpose, enriched, unbleached
bread flour | Wheat flour, white, bread, enriched
self raising flour | Wheat flour, white, all-purpose, self-rising, enriched
whole wheat flour; wholemeal flour; wholemeal wheat flour | Wheat flour, whole-grain
rice flour | Rice flour, white, unenriched
coconut flour | Flour, coconut
almond meal; almond flour; ground almond | Flour, almond
cornstarch; corn starch; cornflour; potato starch | Cornstarch
polenta; cornmeal; grit | Cornmeal, degermed, unenriched, yellow
oat; rolled oat; oatmeal | Oats
breadcrumb; bread crumb | ~Bread, crumbs, dry, grated, plain
panko breadcrumb; panko | ~Bread, crumbs, dry, grated, plain | cup=55
white bread; toast | ~Bread, white, commercially prepared (includes soft bread crumbs) | slice=28 each=28
bulgur; bulghur | Bulgur, dry
couscous | Couscous, dry
quinoa | Quinoa, uncooked
barley; pearl barley | Barley, pearled, raw
rice; white rice; long grain rice | Rice, white, long-grain, regular, raw, enriched
basmati rice; jasmine rice; basmati | Rice, white, long-grain, regular, raw, enriched
risotto rice; arborio rice; arborio; carnaroli; vialone nano; bomba rice | Rice, white, short-grain, enriched, uncooked
brown rice | Rice, brown, long-grain, raw
pasta; spaghetti; penne; penne rigate; fusilli; macaroni; elbow macaroni; elbow pasta; linguine; fettuccine; lasagna; vermicelli; rigatoni; ziti; mostaccioli | Pasta, dry, enriched | lasagna=20
egg noodle | Noodles, egg, dry, enriched
cooked udon noodle; cooked udon | ~Noodles, japanese, somen, cooked
sake | Alcoholic beverage, rice (sake)
dashi | ~Fish broth
miso; white miso; miso paste | Miso
napa cabbage | Cabbage, chinese (pe-tsai), raw
shiitake; shiitake mushroom | Mushrooms, shiitake, raw
poblano; poblano pepper | Peppers, poblano, seeded, raw
tomatillo | Tomatillos, raw | each=34 medium=34
green olive | Olives, pickled, canned or bottled, green
queso fresco | Cheese, fresh, queso fresco
corn kernel | Corn, sweet, yellow, raw
lettuce | ~Lettuce, green leaf, raw
beef sirloin; sirloin | ~Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, raw
pork tenderloin | Pork, fresh, loin, tenderloin, separable lean and fat, raw
ground chicken | Chicken, ground, raw
lean ground beef | ~Beef, ground, 90% lean meat / 10% fat, raw
rice noodle | Rice noodles, dry
flour tortilla | ~Tortillas, ready-to-bake or -fry, flour, refrigerated | each=45
corn tortilla | ~Tortillas, ready-to-bake or -fry, corn | each=26
onion; white onion; yellow onion; red onion | Onions, raw | each=110 small=70 medium=110 large=150 cup=160
shallot | Shallots, raw | each=25 small=15 large=40
leek | Leeks, (bulb and lower leaf-portion), raw | each=89
green onion; spring onion; scallion; welsh onion | Onions, spring or scallions (includes tops and bulb), raw | each=15 stalk=15 bunch=100
garlic; garlic clove | Garlic, raw | each=3 clove=3 small=3 large=5 medium=3 head=40
ginger; gingerroot; ginger root; giner | Ginger root, raw | each=10 piece=10 knob=15
potato; yukon gold potato; russet potato; yukon gold; potatoe; pototo | Potatoes, flesh and skin, raw | each=213 small=170 medium=213 large=369
sweet potato | Sweet potato, raw, unprepared | each=130 medium=130 large=200 small=100
carrot | Carrots, raw | each=61 small=50 medium=61 large=72
celery; celery rib; celery stalk; celery stick; rib of celery | Celery, raw | each=40 stalk=40 stick=40 rib=40 large=64 small=17 medium=40
celeriac | Celeriac, raw
parsnip | Parsnips, raw | each=110
turnip | Turnips, raw | each=122
beet; beetroot | Beets, raw | each=82 medium=82 large=136
tomato; plum tomato; roma tomato | Tomatoes, red, ripe, raw, year round average | each=123 small=91 medium=123 large=182
cherry tomato | Tomatoes, red, ripe, raw, year round average | each=17
diced tomato; crushed tomato; canned tomato; tinned tomato; san marzano tomato; san marzano | Tomatoes, red, ripe, canned, packed in tomato juice | can=400 tin=400
tomato paste; tomato concentrate | Tomato products, canned, paste, without salt added | can=170
tomato puree; tomato passata; passata; pureed tomato; sugo | Tomato products, canned, puree, without salt added
tomato sauce | ~Tomato products, canned, sauce
bell pepper; red pepper; sweet pepper; green pepper; capsicum | Peppers, sweet, red, raw | each=119 small=74 medium=119 large=164
broccoli | Broccoli, raw | head=350
cauliflower | Cauliflower, raw | head=575 each=575 medium=575
cabbage; white cabbage | Cabbage, raw | head=908 each=908 small=714 medium=908 large=1248
spinach | Spinach, raw | bunch=340
kale | Kale, raw
romaine | Lettuce, cos or romaine, raw | head=626
arugula | Arugula, raw
swiss chard | Chard, swiss, raw
asparagus | Asparagus, raw | each=16
green bean | Beans, snap, green, raw
zucchini; courgette; zuccini | Squash, summer, zucchini, includes skin, raw | each=196 small=118 medium=196 large=323
butternut squash | Squash, winter, butternut, raw
pumpkin | Pumpkin, raw
eggplant; aubergine | Eggplant, raw | each=458
cucumber | Cucumber, with peel, raw | each=301
mushroom; button mushroom; cremini; crimini; champignon | Mushrooms, white, raw | each=18 large=23 medium=18
bean sprout | Mung beans, mature seeds, sprouted, raw
sweetcorn; corn | Corn, sweet, yellow, raw | ear=90
pea; green pea; frozen pea | Peas, green, frozen, unprepared
avocado | Avocados, raw, all commercial varieties | each=201
apple; green apple | Apples, raw, with skin (Includes foods for USDA's Food Distribution Program) | each=182 small=149 medium=182 large=223
banana | Bananas, raw | each=118 small=101 medium=118 large=136
lemon | Lemons, raw, without peel | each=58
lime | Limes, raw | each=67
orange | Oranges, raw, all commercial varieties | each=131
lemon juice | Lemon juice, raw
lime juice | Lime juice, raw
orange juice | Orange juice, raw (Includes foods for USDA's Food Distribution Program)
pineapple | Pineapple, raw, all varieties
blueberry | Blueberries, raw
strawberry | Strawberries, raw
raspberry | Raspberries, raw
cranberry | Cranberries, raw
raisin | Raisins, dark, seedless (Includes foods for USDA's Food Distribution Program)
olive; black olive | Olives, ripe, canned (small-extra large) | each=4
caper | Capers, canned
almond | Nuts, almonds
walnut | Nuts, walnuts, english
pecan | Nuts, pecans
cashew | Nuts, cashew nuts, raw
hazelnut | Nuts, hazelnuts or filberts
peanut | Peanuts, all types, raw
peanut butter | ~Peanut butter, smooth style, without salt
sesame seed | Seeds, sesame seeds, whole, dried
sunflower seed | Seeds, sunflower seed kernels, dried
flax seed | Seeds, flaxseed
tahini | Seeds, sesame butter, tahini, from roasted and toasted kernels (most common type)
lentil; red lentil | Lentils, raw
firm tofu; tofu | ~Tofu, raw, firm, prepared with calcium sulfate
chicken breast | Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw | each=174 breast=174 large=230
chicken thigh | Chicken, broilers or fryers, dark meat, thigh, meat only, raw | each=110 thigh=110
ground beef; minced beef | ~Beef, ground, 80% lean meat / 20% fat, raw
ground pork | ~Pork, fresh, ground, raw
ground turkey | ~Turkey, Ground, raw
pork loin; porkchop; pork chop | ~Pork, fresh, loin, whole, separable lean and fat, raw
pork shoulder | ~Pork, fresh, shoulder, whole, separable lean and fat, raw
pork belly | Pork, fresh, belly, raw
bacon; smoked bacon; pancetta; lardon | ~Pork, cured, bacon, unprepared | slice=28 strip=28 rasher=28 each=28
ham | ~Ham, sliced, regular (approximately 11% fat) | slice=28
italian sausage | ~Sausage, Italian, pork, mild, raw
salmon | ~Fish, salmon, Atlantic, farmed, raw | fillet=170
cod | Fish, cod, Atlantic, raw
tuna | ~Fish, tuna, light, canned in water, drained solids | can=142
shrimp | Crustaceans, shrimp, raw
chicken broth; chicken stock; vegetable broth; vegetable stock; broth; stock; beef broth; beef stock | ~Soup, chicken broth, ready-to-serve
soy sauce; soya sauce; low sodium soy sauce; light soy sauce; dark soy sauce; tamari | ~Soy sauce made from soy and wheat (shoyu)
hoisin sauce | ~Sauce, hoisin, ready-to-serve
oyster sauce | ~Sauce, oyster, ready-to-serve
fish sauce | ~Sauce, fish, ready-to-serve
worcestershire sauce; worcestershire | ~Sauce, worcestershire
ketchup | ~Catsup
mayonnaise; mayo | ~Salad dressing, mayonnaise, regular
mustard; dijon mustard; yellow mustard | ~Mustard, prepared, yellow
balsamic vinegar | Vinegar, balsamic | fiber=0
poppy seed | Spices, poppy seed
pumpkin seed | Seeds, pumpkin and squash seed kernels, dried
saltine cracker | ~Crackers, saltines (includes oyster, soda, soup) | each=3
sriracha; sriracha sauce | ~Sauce, hot chile, sriracha
veal | ~Veal, ground, raw
ground lamb; minced lamb | ~Lamb, ground, raw
pineapple juice | Pineapple juice, canned or bottled, unsweetened, without added ascorbic acid
oat flour | Oat flour, partially debranned
snow pea; sugar snap; snap pea | Peas, edible-podded, raw
fennel | Fennel, bulb, raw | each=234
cantaloupe | Melons, cantaloupe, raw
crab meat | ~Crustaceans, crab, blue, cooked, moist heat
prosciutto | ~Ham, sliced, regular (approximately 11% fat) | slice=15
pickle relish; sweet relish | ~Pickle relish, sweet
date | Dates, medjool | each=24
fig | Figs, dried, uncooked
strawberry jam; jam; marmalade; apricot jam | ~Jams and preserves
white wine | Alcoholic beverage, wine, table, white | bottle=750
wine; red wine | Alcoholic beverage, wine, table, red | bottle=750
beer | ~Alcoholic beverage, beer, regular, all | bottle=355 can=355
cocoa powder; cocoa | Cocoa, dry powder, unsweetened
dark chocolate | ~Chocolate, dark, 60-69% cacao solids
chocolate chip | ~Candies, semisweet chocolate
milk chocolate | ~Candies, milk chocolate
`;

/** Used when the line says "cooked" or names a can. Without either, a bean line is ambiguous and is not estimated. */
export const COOKED: Record<string, string> = {
  'Rice, white, long-grain, regular, raw, enriched': 'Rice, white, long-grain, regular, enriched, cooked',
  'Rice, brown, long-grain, raw': 'Rice, brown, long-grain, cooked',
  'Pasta, dry, enriched': 'Pasta, cooked, enriched, without added salt',
  'Quinoa, uncooked': 'Quinoa, cooked',
  'Lentils, raw': 'Lentils, mature seeds, cooked, boiled, without salt',
};
export const BEANS: Record<string, { dry: string; cooked: string }> = {
  'kidney bean': { dry: 'Beans, kidney, all types, mature seeds, raw', cooked: 'Beans, kidney, all types, mature seeds, cooked, boiled, without salt' },
  'black bean': { dry: 'Beans, black, mature seeds, raw', cooked: 'Beans, black, mature seeds, cooked, boiled, without salt' },
  'pinto bean': { dry: 'Beans, pinto, mature seeds, raw', cooked: 'Beans, pinto, mature seeds, cooked, boiled, without salt' },
  'white bean': { dry: 'Beans, white, mature seeds, raw', cooked: 'Beans, white, mature seeds, cooked, boiled, without salt' },
  'cannellini bean': { dry: 'Beans, white, mature seeds, raw', cooked: 'Beans, white, mature seeds, cooked, boiled, without salt' },
  'chickpea': { dry: 'Chickpeas (garbanzo beans, bengal gram), mature seeds, raw', cooked: 'Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt' },
  'garbanzo bean': { dry: 'Chickpeas (garbanzo beans, bengal gram), mature seeds, raw', cooked: 'Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt' },
};

/** Too little energy at recipe amounts to matter, so no quantity is needed. */
export const NEGLIGIBLE = `tea; coffee; espresso; creole; creole kick; curry; masala; water; ice; ice cube; pasta water; salt; sea salt; kosher salt; table salt; garlic salt; celery salt; onion salt; seasoned salt; pepper; black pepper; white pepper; peppercorn; pink peppercorn; sichuan peppercorn; szechuan pepper; sichuan pepper;
cayenne; cayenne pepper; paprika; paprica; sweet paprika; smoked paprika; chili powder; chilli powder; chile powder; chili flake; chilli flake; red pepper flake; red paper flake; chili; chilli; chilies; chillies; chile; red chili; green chili; red chilli; green chilli; chili pepper; hot pepper; jalapeno; habanero; scotch bonnet; piquin; achiote; annatto;
clove; cinnamon; cinnamon stick; cinamon; cinnamom; cinammon; nutmeg; ground nutmeg; nuez moscada; mace; allspice; cardamom; star anise; anise; cumin; cumin seed; coriander; coriander seed; turmeric; tumeric; saffron; sumac; caraway; caraway seed; fennel seed; celery seed; mustard seed; mustard powder; dry mustard; fenugreek; fenugreek leaf; juniper berry; garam masala; masala; curry powder; chinese five spice; za'atar; spice; seasoning; italian seasoning; adobo seasoning; cajun seasoning; creole seasoning; cajun or creole seasoning; old bay; sazon; rub; samidu; suhutinnu;
garlic powder; onion powder; ginger powder; basil; oregano; origan; thyme; rosemary; sage; parsley; parsely; cilantro; dill; dill weed; mint; marjoram; majoran; chive; tarragon; savoury; savory; lovage; herb; italian herb; mixed herb; herbes de provence; herbs de provence; epazote; bay leaf; bayleaf; bayleave; loorber; kaffir lime leaf; lemongrass; pandan; galangal; ribwort; provence;
baking powder; baking soda; yeast; dry yeast; instant yeast; active dry yeast; fresh yeast; baker's yeast; cream of tartar; xanthan gum; alum; vanilla; vanilla extract; vanilla essence; vanilla bean; essence; extract; lemon peel; orange peel; zest; lemon zest; peel; liquid smoke; bitters;
vinegar; white vinegar; red wine vinegar; white wine vinegar; apple cider vinegar; cider vinegar; rice vinegar; malt vinegar; wine vinegar; hot sauce; tabasco; tabasco sauce; tea bag; teabag; black tea; stevia; erythritol; monk fruit;
bouillon cube; bouillon; stock cube; bullion; better than bullion; baking paper; parchment paper; aluminum foil; tin foil; foil; thermometer; nori; seed; juice; brine; loaf; grease; green; meat; bone; creamy; chipotle in adobo; shirataki; shirataki noodle; guajillo; guajillo chile; chile de arbol; chiles de arbol; thai chile; capers; caper; holy basil; thai basil`;

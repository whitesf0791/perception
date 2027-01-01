# Plain Recipes

Offline Android recipe app with an allergy filter. No account, no tracking, no network permission.

| Command | Does |
| --- | --- |
| `npm ci` | Installs dependencies |
| `npm run fetch` | Downloads the pinned recipe and USDA sources into `.cache` |
| `npm run pipeline` | Rebuilds `data/`, the report and the photos in `public/pix` |
| `npm test` | Unit tests |
| `npm run build` | Type check and web build into `dist` |
| `node e2e/app.mjs` | Drives the built app in a phone-sized browser (needs Playwright) |

## Release build

Needs JDK 21 and the Android SDK (platform 36). `public/pix` is not in git, so run the fetch and pipeline steps first.

```
npm run build && npx cap sync android
cd android && PLAIN_RECIPES_KEYSTORE=/path/to/keystore.properties ./gradlew assembleRelease
```

`keystore.properties` holds `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Keep it and the `.jks` file out of git. Raise `versionCode` in `android/app/build.gradle` for every update. An update signed with another key will not install over the old app.

## How the filter works

- `src/core/lexicon.ts`: every food phrase the app knows and what it means for each allergen.
- `src/core/allergens.ts`: scans title, description, ingredients, directions, notes and linked recipes.
- `src/core/raw.ts`: decides whether onion and garlic are clearly cooked.
- `data/additions/*.txt`: what this app adds to recipes (amounts, steps, tips, corrections). `pipeline/additions.ts` explains the format. Scanned like the recipe; can only make a result stricter.
- `data/originals.md`: 60 recipes (30 Mexican, Thai and Japanese, 30 low-cost meals tagged `budget`) written by AI for this app. Not kitchen-tested; the app says so on each page.
- `src/core/page.ts`: reads one recipe from a web page the user saved (.mhtml or .html). It fetches nothing.
- `src/core/paste.ts`: sorts pasted recipe text into the form. Everything it leaves out is listed on the screen.
- `data/photos.json`: photos from Wikimedia Commons with author, license, page and checksum, for recipes without their own.
- `src/core/filter.ts`: the single gate used by every list, the planner and the shopping list.
- `src/core/diets.ts`: dietary styles (vegan, low carb and so on), judged from ingredients. They only narrow a list; they never loosen the allergy filter.
- `src/core/cuisines.ts`: cuisine buttons and which smaller cuisines each one covers.
- `src/core/shopping.ts`: builds the shopping list and adds up amounts only when units clearly match.
- `data/REPORT.md` and `data/MANUAL-REVIEW.md`: pipeline report and manual review results.

Recipes come from public-domain-recipes and based.cooking (Unlicense), plus the app's own (CC0). Nutrient data: USDA FoodData Central (CC0).

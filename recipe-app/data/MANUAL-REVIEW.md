# Manual allergen review

40 recipes, random with a fixed seed: `npx tsx pipeline/sample.ts 40 20261231`. Each was read in full and compared with the scanner's verdict for all 13 built-in entries.

- **Missed allergens: 0.**
- **Over-cautious: 4.**
  - roesti: wheat, from "put the whole cake back in the pan".
  - corn-polenta: milk and wheat, from serving ideas in the description.
  - fume-sauce: wheat, because the description says it goes on pasta.
  - long-cooked-chuck-steak: onion called raw because "long cooker" was not read as cooking. Fixed: now UNVERIFIED.
- Zero misses in 40 does not prove zero misses overall. Statistically, a true miss rate of up to about 7% could still give this result.

Separate checks on all 446 recipes:

- Every "onion/garlic is cooked" verdict (about 145) was read. Two were wrong (hangover-eggs, soleier). Both fixed and covered by tests.
- Every word outside the ingredient lists that the dictionary did not know was read. This found candlenuts in mee-soto, plus about 40 further terms that were added.

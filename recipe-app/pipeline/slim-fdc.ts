/** Reduces the USDA bulk files to the four nutrients and household portions used here. */
import fs from 'node:fs';
import path from 'node:path';
import { CACHE } from './sources.ts';

export interface FdcFood { id: number; d: string; src: 'SR Legacy' | 'Foundation'; kcal: number; carbs: number; fiber: number | null; protein: number; portions: [amount: number, label: string, grams: number][] }

export function slim(dir: string) {
  const out: FdcFood[] = [];
  for (const [folder, key, src] of [
    ['FoodData_Central_sr_legacy_food_json_2018-04', 'SRLegacyFoods', 'SR Legacy'],
    ['FoodData_Central_foundation_food_json_2026-10-29', 'FoundationFoods', 'Foundation'],
  ] as const) {
    const f = path.join(dir, folder, `${folder}.json`);
    for (const x of JSON.parse(fs.readFileSync(f, 'utf8'))[key]) {
      const n = (...nums: string[]) => { for (const k of nums) { const v = x.foodNutrients.find((y: any) => y.nutrient?.number === k)?.amount; if (typeof v === 'number') return v; } return null; };
      // 208 = kcal; 957/958 = Atwater energy, which Foundation foods use instead.
      const kcal = n('208', '958', '957'), carbs = n('205'), protein = n('203');
      if (kcal === null || carbs === null || protein === null) continue;
      out.push({ id: x.fdcId, d: x.description, src, kcal, carbs, fiber: n('291'), protein,
        portions: (x.foodPortions ?? []).map((p: any) => [p.amount ?? p.value ?? 1, [p.measureUnit?.name !== 'undetermined' ? p.measureUnit?.name : '', p.modifier].filter(Boolean).join(' '), p.gramWeight]) });
    }
  }
  fs.writeFileSync(path.join(CACHE, 'fdc-slim.json'), JSON.stringify(out));
  return out.length;
}

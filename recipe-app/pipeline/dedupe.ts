import type { Recipe } from '../src/core/types.ts';
import { tokenize } from '../src/core/text.ts';

const words = (s: string) => new Set(tokenize(s).map((t) => t.stem).filter((w) => w.length > 2));
const jac = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return n / (a.size + b.size - n || 1);
};

export interface Pair { a: string; b: string; ingredients: number; body: number }

/** Compares every pair on ingredient words and on the full text. */
export function similarPairs(recipes: Recipe[], min: number): Pair[] {
  const v = recipes.map((r) => ({
    id: r.id,
    ing: words(r.ingredients.flatMap((g) => g.items).join('\n')),
    body: words([r.title, ...r.ingredients.flatMap((g) => g.items), ...r.directions].join('\n')),
  }));
  const out: Pair[] = [];
  for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
    const body = jac(v[i]!.body, v[j]!.body);
    if (body >= min) out.push({ a: v[i]!.id, b: v[j]!.id, ingredients: jac(v[i]!.ing, v[j]!.ing), body });
  }
  return out.sort((x, y) => y.body - x.body);
}

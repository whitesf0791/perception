import { CUISINE_GROUPS } from './cuisines.ts';
/** Decoration only. Red, amber and indigo are kept for allergy marks. Green is left out: beside an allergy result it would read as an all-clear. */
export const HUES = ['rose', 'teal', 'blue', 'plum'] as const;
export type Hue = (typeof HUES)[number];
export const hueAt = (i: number): Hue => HUES[i % HUES.length]!;
/** One fixed hue per cuisine button. A small cuisine takes the hue of its first group. */
export function cuisineHue(c: string | undefined): Hue {
  if (!c) return 'rose';
  const own = CUISINE_GROUPS.findIndex(([k]) => k === c);
  const i = own >= 0 ? own : CUISINE_GROUPS.findIndex(([, , also]) => also.includes(c));
  return i < 0 ? 'rose' : hueAt(i);
}

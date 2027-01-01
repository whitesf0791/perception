import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cuisineHue, HUES } from '../src/core/hue.ts';

const css = readFileSync('src/app/style.css', 'utf8');
const [light, dark] = css.split('@media (prefers-color-scheme: dark)') as [string, string];
const vars = (s: string, sel: string) => Object.fromEntries([...(s.split(`${sel} {`)[1] ?? '').split('}')[0]!.matchAll(/--([\w-]+): (#\w{6})/g)].map((m) => [m[1]!, m[2]!]));
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as [number, number, number]; return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + 0.05) / (y + 0.05); };

describe('colors', () => {
  for (const [theme, text] of [['light', light], ['dark', dark]] as const) for (const hue of HUES) it(`${hue} is readable in the ${theme} theme`, () => {
    const v = { ...vars(text, ':root'), ...vars(text, `[data-hue='${hue}']`) } as Record<string, string>;
    for (const [fg, bg] of [['beet', 'bg'], ['beet', 'pill'], ['beet', 'head'], ['onbeet', 'beet'], ['ink', 'pill'], ['ink', 'head'], ['ink', 'bg'], ['dim', 'pill'], ['dim', 'bg'], ['dim', 'panel']] as const) expect(ratio(v[fg]!, v[bg]!), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(v.star!, v.head!), 'star on head').toBeGreaterThanOrEqual(3);
  });
  it('gives every cuisine a fixed hue', () => {
    expect(cuisineHue('mexican')).toBe(cuisineHue('mexican'));
    expect(cuisineHue('hungarian')).toBe(cuisineHue('eastern-european'));
    expect(cuisineHue(undefined)).toBe('rose');
    expect(cuisineHue('unknown')).toBe('rose');
  });
});

/** Draws the launcher icon and splash screen into the Android project. */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOT } from './sources.ts';

const res = path.join(ROOT, 'android/app/src/main/res');
const BEET = '#8c1c46';
// A pot, seen from the side, on a 108 x 108 grid with the outer 18 units kept clear.
const pot = `<g fill="#fff"><rect x="49" y="31" width="10" height="7" rx="3"/><rect x="32" y="37" width="44" height="7" rx="3.5"/><path d="M34 48h40v18a10 10 0 0 1-10 10H44a10 10 0 0 1-10-10z"/><rect x="25" y="50" width="12" height="6" rx="3"/><rect x="71" y="50" width="12" height="6" rx="3"/></g>`;
const svg = (body: string, box = '0 0 108 108') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="1024" height="1024">${body}</svg>`);
const png = (s: Buffer, size: number, f: string) => sharp(s).resize(size, size).png().toFile(path.join(res, f));

for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  await png(svg(pot), 108 * k, `mipmap-${d}/ic_launcher_foreground.png`);
  await png(svg(`<rect x="18" y="18" width="72" height="72" rx="14" fill="${BEET}"/>${pot}`, '18 18 72 72'), 48 * k, `mipmap-${d}/ic_launcher.png`);
  await png(svg(`<circle cx="54" cy="54" r="36" fill="${BEET}"/>${pot}`, '18 18 72 72'), 48 * k, `mipmap-${d}/ic_launcher_round.png`);
}
fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BEET}</color>\n</resources>\n`);
for (const d of fs.readdirSync(res)) {
  const f = path.join(res, d, 'splash.png');
  if (!fs.existsSync(f)) continue;
  const { width, height } = await sharp(f).metadata();
  const buf = await sharp({ create: { width, height, channels: 3, background: BEET } }).composite([{ input: await sharp(svg(pot)).resize(Math.round(Math.min(width, height) * 0.6)).png().toBuffer() }]).png().toBuffer();
  fs.writeFileSync(f, buf);
}

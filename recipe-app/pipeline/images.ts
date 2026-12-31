/** Shrinks the source photos for the app. Output is generated, not committed. */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { Recipe } from '../src/core/types.ts';
import { CACHE, REPOS, ROOT } from './sources.ts';

const out = path.join(ROOT, 'public/pix');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const list: Recipe[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/recipes.json'), 'utf8'));
const have: string[] = [];
let bytes = 0;
await Promise.all(list.map(async (r) => {
  if (!r.image) return;
  const src = REPOS.map((x) => path.join(CACHE, x.key, 'static/pix', r.image!)).find((f) => fs.existsSync(f));
  if (!src) { console.warn(`no image file: ${r.image}`); return; }
  const info = await sharp(src).rotate().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 62 }).toFile(path.join(out, `${r.id}.webp`));
  bytes += info.size;
  have.push(r.id);
}));
fs.writeFileSync(path.join(ROOT, 'data/images.json'), JSON.stringify(have.sort()));
console.log(`${have.length} images, ${(bytes / 1e6).toFixed(1)} MB`);

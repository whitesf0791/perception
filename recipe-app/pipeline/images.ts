/** Shrinks the source photos for the app. Recipes without one use a photo from data/photos.json. Output is generated, not committed. */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { PhotoEntry, Recipe } from '../src/core/types.ts';
import { CACHE, REPOS, ROOT } from './sources.ts';

const out = path.join(ROOT, 'public/pix'), commons = path.join(CACHE, 'commons');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(commons, { recursive: true });
const list: Recipe[] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/recipes.json'), 'utf8'));
const photos: Record<string, PhotoEntry> = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/photos.json'), 'utf8'));
const have: string[] = [];
let bytes = 0;

const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
/** One at a time and at the pace the server asks for. A file that differs from the reviewed one is refused. */
async function photo(id: string, p: PhotoEntry): Promise<string> {
  const f = path.join(commons, `${p.sha256}.jpg`);
  if (fs.existsSync(f) && hash(fs.readFileSync(f)) === p.sha256) return f;
  for (let i = 0; i < 8; i++) {
    const res = await fetch(p.download, { headers: { 'user-agent': 'recipe-app-build/1.0' } });
    if (res.status === 429 || res.status >= 500) { await wait(Number(res.headers.get('retry-after')) || 10); continue; }
    if (!res.ok) throw new Error(`${id}: ${res.status} for ${p.download}`);
    const b = Buffer.from(await res.arrayBuffer());
    if (hash(b) !== p.sha256) throw new Error(`${id}: ${p.title} is not the file that was reviewed`);
    fs.writeFileSync(f, b);
    await wait(1);
    return f;
  }
  throw new Error(`${id}: the server kept refusing ${p.download}`);
}
async function shrink(id: string, src: string, stock: boolean) {
  const img = sharp(src).rotate();
  const sized = stock ? img.resize({ width: 640, height: 480, fit: 'cover', position: 'centre' }) : img.resize({ width: 800, withoutEnlargement: true });
  const { size } = await sized.webp({ quality: stock ? 55 : 62 }).toFile(path.join(out, `${id}.webp`));
  bytes += size;
  have.push(id);
}

await Promise.all(list.map(async (r) => {
  if (!r.image) return;
  const src = REPOS.map((x) => path.join(CACHE, x.key, 'static/pix', r.image!)).find((f) => fs.existsSync(f));
  if (!src) { console.warn(`no image file: ${r.image}`); return; }
  await shrink(r.id, src, false);
}));
const ids = new Set(list.map((r) => r.id));
for (const [id, p] of Object.entries(photos)) {
  if (!ids.has(id)) throw new Error(`photos.json names an unknown recipe: ${id}`);
  if (have.includes(id)) throw new Error(`${id} has its own photo`);
  await shrink(id, await photo(id, p), true);
}
fs.writeFileSync(path.join(ROOT, 'data/images.json'), JSON.stringify(have.sort()));
console.log(`${have.length} images (${Object.keys(photos).length} from Wikimedia Commons), ${(bytes / 1e6).toFixed(1)} MB`);

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CACHE, FDC_FILES, REPOS } from './sources.ts';
import { slim } from './slim-fdc.ts';

fs.mkdirSync(CACHE, { recursive: true });
const git = (dir: string, ...a: string[]) => execFileSync('git', ['-C', dir, ...a], { stdio: 'inherit' });
for (const r of REPOS) {
  const dir = path.join(CACHE, r.key);
  if (!fs.existsSync(path.join(dir, '.git'))) {
    fs.mkdirSync(dir, { recursive: true });
    git(dir, 'init', '-q');
    git(dir, 'remote', 'add', 'origin', `https://github.com/${r.repo}`);
  }
  git(dir, 'fetch', '-q', '--depth', '1', 'origin', r.commit);
  git(dir, 'checkout', '-q', '--force', r.commit);
  console.log(`${r.repo} @ ${r.commit.slice(0, 8)}`);
}

const fdc = path.join(CACHE, 'fdc');
fs.mkdirSync(fdc, { recursive: true });
for (const { name, sha256 } of FDC_FILES) {
  const zip = path.join(fdc, `${name}.zip`);
  if (!fs.existsSync(zip)) execFileSync('curl', ['-fsSL', '-o', zip, `https://fdc.nal.usda.gov/fdc-datasets/${name}.zip`], { stdio: 'inherit' });
  const got = createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
  if (got !== sha256) throw new Error(`${name}.zip: checksum ${got} does not match`);
  if (!fs.existsSync(path.join(fdc, name))) execFileSync('unzip', ['-qo', zip, '-d', path.join(fdc, name)]);
}
console.log(`${slim(fdc)} USDA foods`);

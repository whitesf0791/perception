import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CACHE = path.join(ROOT, '.cache');

/** Pinned so a rebuild gives the same result. Bump the commit to take upstream changes, then review the report again. */
export const REPOS = [
  { key: 'pdr', repo: 'ronaldl29/public-domain-recipes', commit: 'cf36838fc221e70331652ca145e9c193bfaaca52', license: 'Unlicense' },
  { key: 'bc', repo: 'LukeSmithxyz/based.cooking', commit: 'a3eca801de59267d54e982a7f7a0e8e043a5532e', license: 'Unlicense (public domain)' },
] as const;

export const FDC_FILES = [
  { name: 'FoodData_Central_sr_legacy_food_json_2018-04', sha256: '0fe8ae486a2c8eb42cb96413f058deb51863a46c8fb8eeb4b1fb45006dd338ef' },
  { name: 'FoodData_Central_foundation_food_json_2026-10-29', sha256: 'dd414cc9f1a132626bad354ef6655972c78b44aff14f16114dc899708663c579' },
];

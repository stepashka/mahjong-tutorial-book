/**
 * Node-only loader for the tile artwork (build pipeline & tests).
 * Lives outside `src/tiles/` and `src/svg/` on purpose: those folders must stay browser-safe.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_TILE_CODES, type FaceTileCode, TILE_ASSET_MAP } from '../tiles/index.js';
import { type TileFaceMap, extractTileFaceMarkup } from '../svg/index.js';

export const DEFAULT_TILES_RAW_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../assets/tiles-raw');

const cache = new Map<string, TileFaceMap>();

/** Reads all 37 raw tile SVGs and extracts their face markup (cached per directory). */
export function loadTileFaces(dir: string = DEFAULT_TILES_RAW_DIR): TileFaceMap {
  const cached = cache.get(dir);
  if (cached) return cached;
  const faces = {} as TileFaceMap;
  for (const code of ALL_TILE_CODES) {
    faces[code as FaceTileCode] = extractTileFaceMarkup(readFileSync(join(dir, TILE_ASSET_MAP[code]), 'utf8'));
  }
  cache.set(dir, faces);
  return faces;
}

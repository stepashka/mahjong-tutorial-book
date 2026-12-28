/**
 * 34-kind tile index helpers (0..8 man, 9..17 pin, 18..26 sou, 27..33 honors E S W N White Green Red).
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, tileNumber, tileSuit } from '../tiles/index.js';

export const KIND_COUNT = 34;

const SUIT_OFFSET = { m: 0, p: 9, s: 18, z: 27 } as const;

/** The 34 normalized tile kinds in canonical order. */
export const KIND_CODES: readonly FaceTileCode[] = (() => {
  const out: FaceTileCode[] = [];
  for (const s of ['m', 'p', 's'] as const) for (let n = 1; n <= 9; n++) out.push(`${n}${s}` as FaceTileCode);
  for (let n = 1; n <= 7; n++) out.push(`${n}z` as FaceTileCode);
  return out;
})();

/** Terminal & honor kinds (kokushi set). */
export const YAOCHU_INDICES: readonly number[] = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

export function kindIndex(code: FaceTileCode): number {
  const suit = tileSuit(code);
  if (suit === 'b') throw new Error('kindIndex: face-down tile has no kind');
  return SUIT_OFFSET[suit] + tileNumber(code) - 1;
}

export function kindCode(index: number): FaceTileCode {
  const code = KIND_CODES[index];
  if (code === undefined) throw new Error(`kindCode: index ${index} out of range`);
  return code;
}

export function emptyCounts(): number[] {
  return new Array<number>(KIND_COUNT).fill(0);
}

export function countKinds(tiles: readonly FaceTileCode[]): number[] {
  const counts = emptyCounts();
  for (const t of tiles) {
    const i = kindIndex(t);
    counts[i] = (counts[i] ?? 0) + 1;
  }
  return counts;
}

export const isHonorIndex = (i: number): boolean => i >= 27;
export const isDragonIndex = (i: number): boolean => i >= 31;
export const isWindIndex = (i: number): boolean => i >= 27 && i <= 30;
export const isTerminalIndex = (i: number): boolean => i < 27 && (i % 9 === 0 || i % 9 === 8);
export const isYaochuIndex = (i: number): boolean => isHonorIndex(i) || isTerminalIndex(i);
export const isSimpleIndex = (i: number): boolean => !isYaochuIndex(i);
/** 0 man, 1 pin, 2 sou, 3 honors. */
export const suitOfIndex = (i: number): number => Math.floor(i / 9);
/** 1..9 for numbered tiles. */
export const numberOfIndex = (i: number): number => (i % 9) + 1;

export const GREEN_INDICES: ReadonlySet<number> = new Set([19, 20, 21, 23, 25, 32]); // 2s 3s 4s 6s 8s 6z

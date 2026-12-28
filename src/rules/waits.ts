/**
 * Tenpai waits finder and furiten check.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, normalizeTile } from '../tiles/index.js';
import { effectiveSize, toHandModel } from './hand.js';
import { KIND_COUNT, countKinds, kindCode, kindIndex } from './tiles34.js';
import { decomposeWinningHand } from './decompose.js';
import type { HandInput } from './types.js';

const VALID_WAITING_SIZES = new Set([4, 7, 10, 13]);

/**
 * Given a concealed-only hand of size 3N+1 (4, 7, 10, or 13 tiles, plus melds),
 * finds every FaceTileCode that completes a valid winning hand.
 */
export function findWaits(input: HandInput): FaceTileCode[] {
  const hand = toHandModel(input);
  // Merge concealed + winningTile into one list (treat as "not yet won").
  const allConcealed: FaceTileCode[] = [...hand.concealed];
  if (hand.winningTile) allConcealed.push(hand.winningTile);

  const waitingSize = allConcealed.length + 3 * hand.melds.length;
  if (!VALID_WAITING_SIZES.has(waitingSize)) {
    throw new Error(`findWaits: waiting hand size is ${waitingSize}, expected 4, 7, 10, or 13`);
  }

  // Count all physical tiles (concealed + melds) to find fully-exhausted kinds.
  const physicalTiles: FaceTileCode[] = [...allConcealed.map((t) => normalizeTile(t) as FaceTileCode)];
  for (const m of hand.melds) {
    for (const t of m.tiles) physicalTiles.push(normalizeTile(t) as FaceTileCode);
  }
  const physicalCounts = countKinds(physicalTiles);

  const waits: FaceTileCode[] = [];
  for (let i = 0; i < KIND_COUNT; i++) {
    if ((physicalCounts[i] ?? 0) >= 4) continue; // All 4 copies already used.
    const candidateTile = kindCode(i);

    const testHand = {
      concealed: allConcealed,
      winningTile: candidateTile,
      melds: hand.melds,
      kita: hand.kita,
    };
    try {
      const decomps = decomposeWinningHand(testHand);
      if (decomps.length > 0) waits.push(candidateTile);
    } catch {
      // Not a valid hand shape.
    }
  }
  return waits;
}

/**
 * Returns true if any tile in `waits` appears in `ownDiscards` after normalization.
 */
export function isFuriten(waits: FaceTileCode[], ownDiscards: FaceTileCode[]): boolean {
  const waitSet = new Set(waits.map((t) => normalizeTile(t)));
  return ownDiscards.some((d) => waitSet.has(normalizeTile(d)));
}

export function isTenpai(input: HandInput): boolean {
  return findWaits(input).length > 0;
}

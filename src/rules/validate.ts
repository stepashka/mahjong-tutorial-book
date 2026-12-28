/**
 * Validation: tile-count integrity, red-five uniqueness, hand size.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, isRedFive, normalizeTile } from '../tiles/index.js';
import { effectiveSize, toHandModel } from './hand.js';
import { KIND_CODES, kindIndex } from './tiles34.js';
import type { HandInput, HandSizeMode, TableSnapshot, ValidateOptions, ValidationIssue, ValidationResult } from './types.js';

function isSimpleSuit34(idx: number): boolean {
  const suit = Math.floor(idx / 9);
  if (suit === 3) return false; // honors
  const pos = idx % 9; // 0=1 tile, 8=9 tile
  return pos > 0 && pos < 8;
}

function isSanmaTile(tile: FaceTileCode): boolean {
  // 2m..8m are absent in sanma.
  const suit = tile[1];
  if (suit !== 'm') return false;
  const n = Number(tile[0]);
  return n >= 2 && n <= 8;
}

const VALID_COMPLETE_SIZES = new Set([5, 8, 11, 14]);
const VALID_WAITING_SIZES = new Set([4, 7, 10, 13]);

export function validateTileCounts(snapshot: TableSnapshot, opts: ValidateOptions = {}): ValidationResult {
  const issues: ValidationIssue[] = [];
  const counts: Partial<Record<FaceTileCode, number>> = {};
  const redFives = { m: 0, p: 0, s: 0 };
  let effectiveHandSize: number | null = null;

  // Collect all tiles from every source.
  const allTiles: FaceTileCode[] = [];

  // Hand
  if (snapshot.hand !== undefined) {
    let handModel;
    try {
      handModel = toHandModel(snapshot.hand);
    } catch (err) {
      issues.push({ code: 'invalid_hand', message: err instanceof Error ? err.message : String(err) });
    }
    if (handModel) {
      effectiveHandSize = effectiveSize(handModel);
      const rawTiles: FaceTileCode[] = [...handModel.concealed];
      if (handModel.winningTile) rawTiles.push(handModel.winningTile);
      for (const m of handModel.melds) rawTiles.push(...m.tiles);
      allTiles.push(...rawTiles);
    }
  }

  // Extra melds
  if (snapshot.melds) {
    for (const m of snapshot.melds) {
      allTiles.push(...m.tiles);
    }
  }

  // Dora indicators
  if (snapshot.doraIndicators) allTiles.push(...snapshot.doraIndicators);
  if (snapshot.uraDoraIndicators) allTiles.push(...snapshot.uraDoraIndicators);

  // Discards
  if (snapshot.discards) allTiles.push(...snapshot.discards);

  // Kita (tracked separately — physical tiles but not part of hand shape).
  const kitaCount = snapshot.kita ?? 0;
  for (let i = 0; i < kitaCount; i++) allTiles.push('4z' as FaceTileCode);

  // Count physical copies.
  const rawCounts = new Array<number>(34).fill(0);
  for (const t of allTiles) {
    if (isRedFive(t)) {
      const suit = t[1] as 'm' | 'p' | 's';
      redFives[suit]++;
    }
    const normalT = normalizeTile(t);
    const idx = kindIndex(normalT);
    rawCounts[idx] = (rawCounts[idx] ?? 0) + 1;
    counts[normalT] = rawCounts[idx]!;
  }

  // Check max 4 copies.
  for (let i = 0; i < 34; i++) {
    if ((rawCounts[i] ?? 0) > 4) {
      const tile = KIND_CODES[i]!;
      issues.push({ code: 'too_many_copies', message: `Tile ${tile} appears ${rawCounts[i]} times (max 4)`, tile });
    }
  }

  // Check red five uniqueness.
  for (const suit of ['m', 'p', 's'] as const) {
    if (redFives[suit] > 1) {
      const tile = `0${suit}` as FaceTileCode;
      issues.push({ code: 'duplicate_red_five', message: `Red five 0${suit} appears ${redFives[suit]} times (max 1 per suit)`, tile });
    }
  }

  // Hand size check.
  if (effectiveHandSize !== null && opts.handSize !== 'none') {
    const mode = opts.handSize ?? 'any';
    if (mode === 'complete' && !VALID_COMPLETE_SIZES.has(effectiveHandSize)) {
      issues.push({ code: 'invalid_hand_size', message: `Hand size is ${effectiveHandSize}, expected 5, 8, 11, or 14` });
    } else if (mode === 'waiting' && !VALID_WAITING_SIZES.has(effectiveHandSize)) {
      issues.push({ code: 'invalid_hand_size', message: `Waiting hand size is ${effectiveHandSize}, expected 4, 7, 10, or 13` });
    } else if (mode === 'any' && !VALID_COMPLETE_SIZES.has(effectiveHandSize) && !VALID_WAITING_SIZES.has(effectiveHandSize)) {
      issues.push({ code: 'invalid_hand_size', message: `Hand size is ${effectiveHandSize}, expected 4–14 (multiples of 3+1 or 3+2)` });
    }
  }

  // Sanma tile check.
  if (opts.isSanma) {
    for (const t of allTiles) {
      if (isSanmaTile(t)) {
        issues.push({ code: 'sanma_tile', message: `Tile ${t} is not used in 3-player (sanma) mahjong`, tile: t });
      }
    }
  }

  return {
    valid: issues.length === 0,
    issues,
    counts,
    redFives,
    effectiveHandSize,
    totalPhysicalTiles: allTiles.length,
  };
}

/**
 * Dora counting: regular dora (via indicators), ura-dora (riichi only),
 * aka-dora (red fives), and sanma kita.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, isRedFive, nextDoraTile, normalizeTile } from '../tiles/index.js';
import type { DoraCount, WinContext } from './types.js';

/**
 * Counts all dora in the hand tiles.
 *
 * @param handTiles  Every physical tile in the hand (concealed + winning + meld tiles, NOT kita).
 * @param ctx        Win context (doraIndicators, uraDoraIndicators, isRiichi, etc.)
 * @param kita       Number of peeled North tiles.
 */
export function countDora(
  handTiles: readonly FaceTileCode[],
  ctx: WinContext,
  kita: number,
): DoraCount {
  const indicators = ctx.doraIndicators ?? [];
  const uraIndicators = ctx.uraDoraIndicators ?? [];
  const isRiichi = ctx.isRiichi || ctx.isDoubleRiichi || false;
  const countAka = ctx.akaDora !== false; // default true

  // Build set of dora tile kinds from indicators.
  const doraTiles = indicators.map(nextDoraTile).map(normalizeTile);
  const uraTiles = uraIndicators.map(nextDoraTile).map(normalizeTile);

  let dora = 0;
  let uraDora = 0;
  let akaDora = 0;

  for (const t of handTiles) {
    const normed = normalizeTile(t);
    for (const d of doraTiles) {
      if (normed === d) dora++;
    }
    if (isRiichi) {
      for (const u of uraTiles) {
        if (normed === u) uraDora++;
      }
    }
    if (countAka && isRedFive(t)) akaDora++;
  }

  // Kita dora (each peeled North tile = 1 dora in modern Tenhou/Mahjong Soul Sanma rules).
  const kitaDora = kita;

  return {
    dora,
    uraDora: isRiichi ? uraDora : 0,
    akaDora,
    kita: kitaDora,
    total: dora + (isRiichi ? uraDora : 0) + akaDora + kitaDora,
  };
}

/**
 * Top-level evaluator: validation + decomposition + yaku + fu + score in one call.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, normalizeTile } from '../tiles/index.js';
import { effectiveSize, handTilesRaw, isClosedHand, toHandModel } from './hand.js';
import { decomposeWinningHand } from './decompose.js';
import { countDora } from './dora.js';
import { calculateFu } from './fu.js';
import { calculateScore } from './score.js';
import { validateTileCounts } from './validate.js';
import { detectYakuForDecomp } from './yaku.js';
import type {
  Decomposition,
  EvaluateOptions,
  FuPart,
  HandEvaluation,
  HandInput,
  ScoreResult,
  WinType,
  YakuDetection,
  YakuEntry,
} from './types.js';

function resolveWinType(
  handWinType: WinType | undefined,
  ctxWinType: WinType | undefined,
): WinType {
  return ctxWinType ?? handWinType ?? 'ron';
}

/** Scores a single decomposition candidate — returns [han, fuResult, yakuList, yakumanCount]. */
function scoreCandidate(
  d: Decomposition,
  ctx: EvaluateOptions,
  winType: WinType,
  handTiles: FaceTileCode[],
  kita: number,
): { yakuList: YakuEntry[]; yakumanCount: number; yakuHan: number; fu: number; fuBreakdown: FuPart[] } {
  const yakuList = detectYakuForDecomp(d, ctx, winType);
  const yakumanCount = yakuList.filter((y) => y.yakuman).length;
  const yakuHan = yakuList.reduce((s, y) => s + y.han, 0);
  const fuResult = calculateFu(d, ctx, winType);
  return { yakuList, yakumanCount, yakuHan, fu: fuResult.fu, fuBreakdown: fuResult.breakdown };
}

/**
 * Full hand evaluation: validation, decomposition, yaku detection, fu, dora, and scoring.
 */
export function evaluateHand(input: HandInput, ctx: EvaluateOptions): HandEvaluation {
  // --- Normalize ---
  let hand;
  try {
    hand = toHandModel(input);
  } catch (err) {
    return {
      valid: false,
      issues: [{ code: 'invalid_hand', message: err instanceof Error ? err.message : String(err) }],
      isWinningShape: false,
      decomposition: null,
      decompositions: [],
      yaku: [],
      yakuHan: 0,
      yakumanCount: 0,
      dora: { dora: 0, uraDora: 0, akaDora: 0, kita: 0, total: 0 },
      han: 0,
      fu: 0,
      fuBreakdown: [],
      hasYaku: false,
      winType: resolveWinType(undefined, ctx.winType),
      isDealer: ctx.seatWind === ctx.roundWind,
      score: null,
    };
  }

  const winType = resolveWinType(hand.winType, ctx.winType);
  const isDealer = ctx.seatWind === ctx.roundWind;
  const kita = ctx.kitaCount ?? hand.kita;
  const players = ctx.players ?? (ctx.isSanma ? 3 : 4);

  // --- Validation ---
  const noYaku: YakuDetection = {
    isWinningShape: false,
    decomposition: null,
    decompositions: [],
    yaku: [],
    yakuHan: 0,
    yakumanCount: 0,
    dora: { dora: 0, uraDora: 0, akaDora: 0, kita: 0, total: 0 },
    han: 0,
    fu: 0,
    fuBreakdown: [],
    hasYaku: false,
    winType,
    isDealer,
  };

  const validationIssues = ctx.skipValidation
    ? []
    : validateTileCounts(
        {
          hand,
          doraIndicators: ctx.doraIndicators,
          uraDoraIndicators: ctx.uraDoraIndicators,
          discards: ctx.discards,
          kita,
        },
        { handSize: 'complete' },
      ).issues;

  if (validationIssues.some((i) => i.code !== 'invalid_hand_size')) {
    // Hard errors (too many copies, etc.) — still try decomposition but report invalid.
  }

  // --- Decompose ---
  let decomps: Decomposition[] = [];
  try {
    decomps = decomposeWinningHand(hand);
  } catch {
    // Not a winning hand shape.
  }

  if (decomps.length === 0) {
    return {
      valid: validationIssues.length === 0,
      issues: validationIssues,
      ...noYaku,
      score: null,
    };
  }

  // --- Dora (same for all decompositions) ---
  const rawTiles = handTilesRaw(hand);
  const dora = countDora(rawTiles, ctx, kita);

  // --- Pick the best decomposition ---
  let bestDecomp: Decomposition = decomps[0]!;
  let bestYaku: YakuEntry[] = [];
  let bestYakuHan = 0;
  let bestYakumanCount = 0;
  let bestFu = 0;
  let bestFuBreakdown: FuPart[] = [];
  let bestScore = -Infinity;

  for (const d of decomps) {
    const { yakuList, yakumanCount, yakuHan, fu, fuBreakdown } = scoreCandidate(d, ctx, winType, rawTiles, kita);
    if (yakuList.length === 0) continue; // No yaku.

    const totalHan = yakumanCount > 0 ? yakumanCount * 13 : yakuHan + dora.total;
    const sr = calculateScore({
      han: totalHan,
      fu,
      isDealer,
      winType,
      players,
      yakumanCount,
      kiriageMangan: ctx.kiriageMangan,
    });

    if (sr.total > bestScore) {
      bestScore = sr.total;
      bestDecomp = d;
      bestYaku = yakuList;
      bestYakuHan = yakuHan;
      bestYakumanCount = yakumanCount;
      bestFu = fu;
      bestFuBreakdown = fuBreakdown;
    }
  }

  const hasYaku = bestYaku.length > 0;

  if (!hasYaku) {
    return {
      valid: validationIssues.length === 0,
      issues: validationIssues,
      isWinningShape: true,
      decomposition: bestDecomp,
      decompositions: decomps,
      yaku: [],
      yakuHan: 0,
      yakumanCount: 0,
      dora,
      han: 0,
      fu: bestFu,
      fuBreakdown: bestFuBreakdown,
      hasYaku: false,
      winType,
      isDealer,
      score: null,
    };
  }

  const totalHan = bestYakumanCount > 0 ? bestYakumanCount * 13 : bestYakuHan + dora.total;

  const score = calculateScore({
    han: totalHan,
    fu: bestFu,
    isDealer,
    winType,
    players,
    honba: ctx.honba ?? 0,
    riichiSticks: ctx.riichiSticks ?? 0,
    yakumanCount: bestYakumanCount,
    kiriageMangan: ctx.kiriageMangan,
  });

  return {
    valid: validationIssues.length === 0,
    issues: validationIssues,
    isWinningShape: true,
    decomposition: bestDecomp,
    decompositions: decomps,
    yaku: bestYaku,
    yakuHan: bestYakuHan,
    yakumanCount: bestYakumanCount,
    dora,
    han: totalHan,
    fu: bestFu,
    fuBreakdown: bestFuBreakdown,
    hasYaku: true,
    winType,
    isDealer,
    score,
  };
}

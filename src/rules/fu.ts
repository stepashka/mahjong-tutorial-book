/**
 * Fu (minipoints) calculator.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode } from '../tiles/index.js';
import { isDragonIndex, isHonorIndex, isTerminalIndex, isYaochuIndex, kindIndex } from './tiles34.js';
import type { Decomposition, FuPart, FuResult, HandGroup, WinContext, WinType } from './types.js';

function groupIdx(g: HandGroup): number {
  return kindIndex(g.first);
}

function windIdx(w: string): number {
  const n = Number(w[0]);
  return 27 + (n - 1);
}

function isPinfuShape(d: Decomposition, ctx: WinContext): boolean {
  if (!d.isClosed || d.form !== 'standard') return false;
  if (!d.mentsu.every((g) => g.type === 'sequence' && !g.open)) return false;
  if (d.wait !== 'ryanmen') return false;
  if (!d.pair) return false;
  const pi = groupIdx(d.pair);
  if (isDragonIndex(pi)) return false;
  if (pi === windIdx(ctx.seatWind)) return false;
  if (pi === windIdx(ctx.roundWind)) return false;
  return true;
}

/** Fu for a single pon/triplet/kan group. */
function groupFu(g: HandGroup): number {
  if (g.type === 'sequence') return 0;
  const gi = groupIdx(g);
  const isYaochu = isYaochuIndex(gi);
  const isClosed = !g.open;
  if (g.type === 'triplet') {
    // Open simple: 2, closed simple: 4, open yaochu: 4, closed yaochu: 8.
    return isYaochu ? (isClosed ? 8 : 4) : (isClosed ? 4 : 2);
  }
  if (g.type === 'kan') {
    // Open simple: 8, closed simple: 16, open yaochu: 16, closed yaochu: 32.
    return isYaochu ? (isClosed ? 32 : 16) : (isClosed ? 16 : 8);
  }
  return 0;
}

/** Fu for the pair tile. */
function pairFu(pair: HandGroup, ctx: WinContext, doubleWindFu: number): number {
  const pi = groupIdx(pair);
  if (isDragonIndex(pi)) return 2;
  const seatIdx = windIdx(ctx.seatWind);
  const roundIdx = windIdx(ctx.roundWind);
  if (pi === seatIdx && pi === roundIdx) return doubleWindFu;
  if (pi === seatIdx || pi === roundIdx) return 2;
  return 0;
}

/** Fu for the wait type. */
function waitFu(d: Decomposition): number {
  switch (d.wait) {
    case 'kanchan':
    case 'penchan':
    case 'tanki': return 2;
    default: return 0;
  }
}

export function calculateFu(d: Decomposition, ctx: WinContext, winType: WinType): FuResult {
  const doubleWindFu = ctx.doubleWindPairFu ?? 4;

  // Chiitoitsu: always exactly 25 fu.
  if (d.form === 'chiitoitsu') {
    return {
      fu: 25,
      rawFu: 25,
      breakdown: [{ source: 'chiitoitsu', fu: 25 }],
      isPinfuShape: false,
    };
  }

  // Kokushi: fu doesn't matter (yakuman), but report 0.
  if (d.form === 'kokushi') {
    return { fu: 0, rawFu: 0, breakdown: [], isPinfuShape: false };
  }

  const pinfu = isPinfuShape(d, ctx);

  // Pinfu + tsumo = exactly 20 fu.
  if (pinfu && winType === 'tsumo') {
    return {
      fu: 20,
      rawFu: 20,
      breakdown: [{ source: 'pinfu tsumo', fu: 20 }],
      isPinfuShape: true,
    };
  }

  const breakdown: FuPart[] = [];
  let raw = 20; // base fu

  // Closed ron bonus.
  if (winType === 'ron' && d.isClosed) {
    breakdown.push({ source: 'closed ron', fu: 10 });
    raw += 10;
  }

  // Tsumo fu (non-pinfu tsumo only).
  if (winType === 'tsumo' && !pinfu) {
    breakdown.push({ source: 'tsumo', fu: 2 });
    raw += 2;
  }

  // Meld fu.
  for (const g of d.mentsu) {
    const f = groupFu(g);
    if (f > 0) {
      breakdown.push({ source: `${g.open ? 'open' : 'closed'} ${g.type} ${g.first}`, fu: f });
      raw += f;
    }
  }

  // Pair fu.
  if (d.pair) {
    const f = pairFu(d.pair, ctx, doubleWindFu);
    if (f > 0) {
      breakdown.push({ source: `pair ${d.pair.first}`, fu: f });
      raw += f;
    }
  }

  // Wait fu.
  const wf = waitFu(d);
  if (wf > 0) {
    breakdown.push({ source: `${d.wait} wait`, fu: wf });
    raw += wf;
  }

  // Round up to nearest 10.
  let fu = Math.ceil(raw / 10) * 10;

  // Open pinfu-like hand (no fu beyond base 20 on ron) becomes 30.
  if (fu === 20 && winType === 'ron') fu = 30;

  return {
    fu,
    rawFu: raw,
    breakdown: [{ source: 'base', fu: 20 }, ...breakdown],
    isPinfuShape: pinfu,
  };
}

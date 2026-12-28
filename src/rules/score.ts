/**
 * Score calculation: base points, limit hands, 4P/3P payments.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import type { LimitName, PlayerCount, ScoreOptions, ScoreResult, WinType } from './types.js';

function ceil100(n: number): number {
  return Math.ceil(n / 100) * 100;
}

function basePoints(han: number, fu: number, yakumanCount: number, kiriageMangan = false): { base: number; limit: LimitName } {
  if (yakumanCount >= 1) {
    return { base: 8000 * yakumanCount, limit: 'yakuman' };
  }

  // Kazoe yakuman.
  if (han >= 13) return { base: 8000, limit: 'yakuman' };
  if (han >= 11) return { base: 6000, limit: 'sanbaiman' };
  if (han >= 8)  return { base: 4000, limit: 'baiman' };
  if (han >= 6)  return { base: 3000, limit: 'haneman' };
  if (han >= 5)  return { base: 2000, limit: 'mangan' };

  const raw = fu * Math.pow(2, 2 + han);

  // Kiriage mangan: 4 han 30 fu or 3 han 60 fu -> mangan.
  if (kiriageMangan) {
    if ((han === 4 && fu >= 30) || (han === 3 && fu >= 60)) {
      return { base: 2000, limit: 'mangan' };
    }
  }

  if (raw >= 2000) return { base: 2000, limit: 'mangan' };
  return { base: raw, limit: 'none' };
}

export function calculateScore(opts: ScoreOptions): ScoreResult {
  const {
    han,
    fu,
    isDealer,
    winType,
    players = 4,
    honba = 0,
    riichiSticks = 0,
    yakumanCount = 0,
    kiriageMangan = false,
  } = opts;

  const { base, limit } = basePoints(han, fu, yakumanCount, kiriageMangan);

  let ron: number | undefined;
  let tsumo: ScoreResult['tsumo'];
  const payments: number[] = [];
  let total = 0;

  const honbaBonus = honba * 300;
  const honbaTsumoBonus = honba * 100;

  if (winType === 'ron') {
    const payout = isDealer ? ceil100(base * 6) : ceil100(base * 4);
    ron = payout + honbaBonus;
    payments.push(ron);
    total = ron;
  } else {
    // Tsumo
    if (players === 4) {
      if (isDealer) {
        // All 3 non-dealers pay the same.
        const each = ceil100(base * 2) + honbaTsumoBonus;
        tsumo = { dealer: null, nonDealer: each, payers: 3 };
        payments.push(each, each, each);
        total = each * 3;
      } else {
        // Dealer pays double.
        const dealerPay = ceil100(base * 2) + honbaTsumoBonus;
        const nonDealerPay = ceil100(base * 1) + honbaTsumoBonus;
        tsumo = { dealer: dealerPay, nonDealer: nonDealerPay, payers: 3 };
        payments.push(dealerPay, nonDealerPay, nonDealerPay);
        total = dealerPay + nonDealerPay * 2;
      }
    } else {
      // 3-player (sanma)
      if (isDealer) {
        const each = ceil100(base * 2) + honbaTsumoBonus;
        tsumo = { dealer: null, nonDealer: each, payers: 2 };
        payments.push(each, each);
        total = each * 2;
      } else {
        const dealerPay = ceil100(base * 2) + honbaTsumoBonus;
        const nonDealerPay = ceil100(base * 1) + honbaTsumoBonus;
        tsumo = { dealer: dealerPay, nonDealer: nonDealerPay, payers: 2 };
        payments.push(dealerPay, nonDealerPay);
        total = dealerPay + nonDealerPay;
      }
    }
  }

  const totalWithSticks = total + riichiSticks * 1000;

  // Conventional label.
  let label: string;
  if (winType === 'ron') {
    label = `${total - honbaBonus}`;
  } else {
    if (isDealer) {
      label = `${(tsumo!.nonDealer) - honbaTsumoBonus} all`;
    } else {
      const d = tsumo!.dealer! - honbaTsumoBonus;
      const nd = tsumo!.nonDealer - honbaTsumoBonus;
      label = `${nd}/${d}`;
    }
  }

  return {
    han,
    fu,
    basePoints: base,
    limit,
    isDealer,
    winType,
    players,
    honba,
    ...(ron !== undefined ? { ron } : {}),
    ...(tsumo !== undefined ? { tsumo } : {}),
    payments,
    total,
    totalWithSticks,
    label,
  };
}

/** Quick lookup by han/fu (no yakuman support, use calculateScore for yakuman). */
export function lookupQuickScore(han: number, fu: number, isDealer: boolean, winType: WinType, players: PlayerCount = 4): ScoreResult {
  return calculateScore({ han, fu, isDealer, winType, players });
}

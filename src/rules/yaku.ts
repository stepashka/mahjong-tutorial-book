/**
 * Yaku detection from a decomposition + win context.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, normalizeTile } from '../tiles/index.js';
import {
  GREEN_INDICES,
  isDragonIndex,
  isHonorIndex,
  isSimpleIndex,
  isTerminalIndex,
  isWindIndex,
  isYaochuIndex,
  kindIndex,
  numberOfIndex,
  suitOfIndex,
} from './tiles34.js';
import type { Decomposition, HandGroup, WinContext, WinType, YakuEntry, YakuId } from './types.js';

// ---------------------------------------------------------------------------
// Yaku definitions table
// ---------------------------------------------------------------------------

const YAKU_TABLE: Record<YakuId, { name: string; closedHan: number; openHan: number; yakuman?: boolean }> = {
  riichi:             { name: 'Riichi',              closedHan: 1,  openHan: 0 },
  double_riichi:      { name: 'Double Riichi',        closedHan: 2,  openHan: 0 },
  ippatsu:            { name: 'Ippatsu',              closedHan: 1,  openHan: 0 },
  menzen_tsumo:       { name: 'Menzen Tsumo',         closedHan: 1,  openHan: 0 },
  tanyao:             { name: 'Tanyao',               closedHan: 1,  openHan: 1 },
  pinfu:              { name: 'Pinfu',                closedHan: 1,  openHan: 0 },
  iipeikou:           { name: 'Iipeikou',             closedHan: 1,  openHan: 0 },
  yakuhai_white:      { name: 'Yakuhai (Haku)',        closedHan: 1,  openHan: 1 },
  yakuhai_green:      { name: 'Yakuhai (Hatsu)',       closedHan: 1,  openHan: 1 },
  yakuhai_red:        { name: 'Yakuhai (Chun)',        closedHan: 1,  openHan: 1 },
  yakuhai_seat:       { name: 'Yakuhai (Seat Wind)',   closedHan: 1,  openHan: 1 },
  yakuhai_round:      { name: 'Yakuhai (Round Wind)',  closedHan: 1,  openHan: 1 },
  rinshan_kaihou:     { name: 'Rinshan Kaihou',        closedHan: 1,  openHan: 1 },
  haitei_raoyue:      { name: 'Haitei Raoyue',         closedHan: 1,  openHan: 1 },
  houtei_raoyui:      { name: 'Houtei Raoyui',         closedHan: 1,  openHan: 1 },
  chiitoitsu:         { name: 'Chiitoitsu',            closedHan: 2,  openHan: 0 },
  sanshoku_doujun:    { name: 'Sanshoku Doujun',       closedHan: 2,  openHan: 1 },
  ittsuu:             { name: 'Ittsuu',                closedHan: 2,  openHan: 1 },
  chanta:             { name: 'Chanta',                closedHan: 2,  openHan: 1 },
  toitoi:             { name: 'Toitoi',                closedHan: 2,  openHan: 2 },
  sanankou:           { name: 'Sanankou',              closedHan: 2,  openHan: 2 },
  sanshoku_doukou:    { name: 'Sanshoku Doukou',       closedHan: 2,  openHan: 2 },
  sankantsu:          { name: 'Sankantsu',             closedHan: 2,  openHan: 2 },
  honroutou:          { name: 'Honroutou',             closedHan: 2,  openHan: 2 },
  shousangen:         { name: 'Shousangen',            closedHan: 2,  openHan: 2 },
  honitsu:            { name: 'Honitsu',               closedHan: 3,  openHan: 2 },
  junchan:            { name: 'Junchan',               closedHan: 3,  openHan: 2 },
  ryanpeikou:         { name: 'Ryanpeikou',            closedHan: 3,  openHan: 0 },
  chinitsu:           { name: 'Chinitsu',              closedHan: 6,  openHan: 5 },
  kokushi_musou:      { name: 'Kokushi Musou',         closedHan: 13, openHan: 0, yakuman: true },
  suuankou:           { name: 'Suuankou',              closedHan: 13, openHan: 0, yakuman: true },
  daisangen:          { name: 'Daisangen',             closedHan: 13, openHan: 13, yakuman: true },
  shousuushii:        { name: 'Shousuushii',           closedHan: 13, openHan: 13, yakuman: true },
  daisuushii:         { name: 'Daisuushii',            closedHan: 13, openHan: 13, yakuman: true },
  tsuuiisou:          { name: 'Tsuuiisou',             closedHan: 13, openHan: 13, yakuman: true },
  chinroutou:         { name: 'Chinroutou',            closedHan: 13, openHan: 13, yakuman: true },
  ryuuiisou:          { name: 'Ryuuiisou',             closedHan: 13, openHan: 13, yakuman: true },
  chuuren_poutou:     { name: 'Chuuren Poutou',        closedHan: 13, openHan: 0, yakuman: true },
  suukantsu:          { name: 'Suukantsu',             closedHan: 13, openHan: 13, yakuman: true },
};

function entry(id: YakuId, isClosed: boolean): YakuEntry {
  const def = YAKU_TABLE[id];
  const han = isClosed ? def.closedHan : def.openHan;
  return { id, name: def.name, han, yakuman: def.yakuman === true };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function groupIdx(g: HandGroup): number {
  return kindIndex(g.first);
}

function allTripletOrKan(groups: HandGroup[]): boolean {
  return groups.every((g) => g.type === 'triplet' || g.type === 'kan');
}

function groupIsYaochu(g: HandGroup): boolean {
  return isYaochuIndex(groupIdx(g));
}

function groupIsDragon(g: HandGroup): boolean {
  return isDragonIndex(groupIdx(g));
}

function groupIsWind(g: HandGroup): boolean {
  return isWindIndex(groupIdx(g));
}

function groupIsTripletOrKan(g: HandGroup): boolean {
  return g.type === 'triplet' || g.type === 'kan';
}

function isPinfuShape(d: Decomposition, ctx: WinContext): boolean {
  if (!d.isClosed || d.form !== 'standard') return false;
  if (!d.mentsu.every((g) => g.type === 'sequence' && !g.open)) return false;
  if (d.wait !== 'ryanmen') return false;
  if (!d.pair) return false;
  // Pair must not be a value tile (dragon or value wind).
  const pi = groupIdx(d.pair);
  if (isDragonIndex(pi)) return false;
  if (pi === windIdx(ctx.seatWind)) return false;
  if (pi === windIdx(ctx.roundWind)) return false;
  return true;
}

function windIdx(w: string): number {
  const n = Number(w[0]);
  return 27 + (n - 1); // 1z=27, 2z=28, 3z=29, 4z=30
}

function dragonKindIndex(d: '5z' | '6z' | '7z'): number {
  return { '5z': 31, '6z': 32, '7z': 33 }[d];
}

// ---------------------------------------------------------------------------
// Peikou (identical sequence pairs)
// ---------------------------------------------------------------------------

function countPeikou(d: Decomposition): number {
  if (!d.isClosed || d.form !== 'standard') return 0;
  const seqs = d.mentsu.filter((g) => g.type === 'sequence' && !g.fromMeld);
  // Group by key = tile-kind string.
  const counts = new Map<string, number>();
  for (const g of seqs) {
    const key = g.tiles.map((t) => kindIndex(t)).sort().join(',');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let peikou = 0;
  for (const c of counts.values()) peikou += Math.floor(c / 2);
  return peikou;
}

// ---------------------------------------------------------------------------
// Concealed triplet / kan counting (for sanankou / suuankou)
// ---------------------------------------------------------------------------

/** Counts triplets/kans that are truly concealed (not called open, and not completed by ron). */
function concealedTripletCount(d: Decomposition, winType: WinType): number {
  let n = 0;
  for (const g of d.mentsu) {
    if (g.type !== 'triplet' && g.type !== 'kan') continue;
    if (g.open) continue; // Open call.
    if (g.fromMeld && g.meldKind !== 'closed_kan') continue; // Open meld.
    // If won by ron and this group was completed by the winning tile, it doesn't count as concealed.
    if (winType === 'ron' && g.winning) continue;
    n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Main yaku detector
// ---------------------------------------------------------------------------

export function detectYakuForDecomp(d: Decomposition, ctx: WinContext, winType: WinType): YakuEntry[] {
  const isClosed = d.isClosed;
  const yaku: YakuEntry[] = [];

  // ---- Yakuman checks (checked first; if any yakuman, return only yakuman) ----

  const yakumanList: YakuEntry[] = [];

  // Kokushi
  if (d.form === 'kokushi') {
    yakumanList.push(entry('kokushi_musou', true));
  }

  if (d.form === 'standard' || d.form === 'chiitoitsu') {
    const allGroups = d.form === 'standard' ? [...d.mentsu, ...d.pairs] : [...d.pairs];
    const allTiles = d.tiles;
    const tileIdxSet = new Set(allTiles.map((t) => kindIndex(t)));

    // All-honor check
    const allHonor = allTiles.every((t) => isHonorIndex(kindIndex(t)));
    // All-terminal check
    const allTerminal = allTiles.every((t) => isTerminalIndex(kindIndex(t)));
    // All-green check
    const allGreen = allTiles.every((t) => GREEN_INDICES.has(kindIndex(t)));

    // Tsuuiisou (all honors)
    if (allHonor) yakumanList.push(entry('tsuuiisou', isClosed));

    // Chinroutou (all terminals) — standard form only
    if (allTerminal && d.form === 'standard') yakumanList.push(entry('chinroutou', isClosed));

    // Ryuuiisou (all green)
    if (allGreen) yakumanList.push(entry('ryuuiisou', isClosed));

    if (d.form === 'standard') {
      const mentsu = d.mentsu;

      // Daisangen: triplets of all 3 dragons
      const dragonTrips = mentsu.filter((g) => groupIsTripletOrKan(g) && groupIsDragon(g));
      if (dragonTrips.length === 3) yakumanList.push(entry('daisangen', isClosed));

      // Shousuushii / Daisuushii: wind triplets
      const windTrips = mentsu.filter((g) => groupIsTripletOrKan(g) && groupIsWind(g));
      const windPair = d.pair && groupIsWind(d.pair);
      if (windTrips.length === 4) yakumanList.push(entry('daisuushii', isClosed));
      else if (windTrips.length === 3 && windPair) yakumanList.push(entry('shousuushii', isClosed));

      // Suuankou: 4 concealed triplets/kans
      if (isClosed) {
        const conc = concealedTripletCount(d, winType);
        if (conc === 4) yakumanList.push(entry('suuankou', true));
      }

      // Suukantsu: 4 kans
      const kanCount = mentsu.filter((g) => g.type === 'kan').length;
      if (kanCount === 4) yakumanList.push(entry('suukantsu', isClosed));

      // Chuuren poutou: closed, single suit, pattern 1112345678999 + any 1 tile of the same suit
      if (isClosed) {
        const suit = suitOfIndex(kindIndex(allTiles[0]!));
        if (suit < 3 && allTiles.every((t) => suitOfIndex(kindIndex(t)) === suit)) {
          // Check the pattern: 1×3, 2–8×1 each, 9×3 plus one duplicate of any tile.
          const counts = new Array<number>(9).fill(0);
          for (const t of allTiles) counts[kindIndex(t) % 9]!++;
          const isChuu =
            (counts[0] ?? 0) >= 3 &&
            (counts[8] ?? 0) >= 3 &&
            counts.slice(1, 8).every((c) => c >= 1);
          if (isChuu) yakumanList.push(entry('chuuren_poutou', true));
        }
      }
    }
  }

  if (yakumanList.length > 0) return yakumanList;

  // ---- Regular yaku ----

  // Context-based yaku.
  if (ctx.isDoubleRiichi) yaku.push(entry('double_riichi', true));
  else if (ctx.isRiichi) yaku.push(entry('riichi', true));

  if (ctx.isIppatsu && (ctx.isRiichi || ctx.isDoubleRiichi)) yaku.push(entry('ippatsu', true));

  if (winType === 'tsumo' && isClosed) yaku.push(entry('menzen_tsumo', true));

  if (ctx.isRinshan) yaku.push(entry('rinshan_kaihou', isClosed));
  if (ctx.isHaitei && winType === 'tsumo') yaku.push(entry('haitei_raoyue', isClosed));
  if (ctx.isHoutei && winType === 'ron') yaku.push(entry('houtei_raoyui', isClosed));

  if (d.form === 'chiitoitsu') {
    yaku.push(entry('chiitoitsu', true));
    // Tanyao: all simples.
    if (d.tiles.every((t) => isSimpleIndex(kindIndex(t)))) yaku.push(entry('tanyao', isClosed));
    // Honitsu / chinitsu for chiitoitsu.
    const suits = new Set(d.tiles.map((t) => suitOfIndex(kindIndex(t))));
    if (!suits.has(3)) {
      if (suits.size === 1) yaku.push(entry('chinitsu', isClosed));
    } else if (suits.size === 2) {
      yaku.push(entry('honitsu', isClosed));
    }
    // Honroutou check.
    if (d.tiles.every((t) => isYaochuIndex(kindIndex(t)))) yaku.push(entry('honroutou', isClosed));
    return yaku;
  }

  if (d.form === 'kokushi') {
    // Already covered by yakuman path; shouldn't reach here.
    return yaku;
  }

  // Standard form.
  const mentsu = d.mentsu;
  const pair = d.pair!;
  const allTiles = d.tiles;

  // Tanyao.
  if (allTiles.every((t) => isSimpleIndex(kindIndex(t)))) yaku.push(entry('tanyao', isClosed));

  // Pinfu.
  if (isPinfuShape(d, ctx)) yaku.push(entry('pinfu', true));

  // Peikou / ryanpeikou.
  if (isClosed) {
    const peikou = countPeikou(d);
    if (peikou >= 2) yaku.push(entry('ryanpeikou', true));
    else if (peikou === 1) yaku.push(entry('iipeikou', true));
  }

  // Yakuhai (triplets/kans of value tiles).
  const seatIdx = windIdx(ctx.seatWind);
  const roundIdx = windIdx(ctx.roundWind);

  for (const g of mentsu) {
    if (!groupIsTripletOrKan(g)) continue;
    const gi = groupIdx(g);
    if (gi === 31) yaku.push(entry('yakuhai_white', isClosed));
    else if (gi === 32) yaku.push(entry('yakuhai_green', isClosed));
    else if (gi === 33) yaku.push(entry('yakuhai_red', isClosed));
    else if (gi === seatIdx && gi === roundIdx) {
      // Double wind: counts as BOTH seat AND round yakuhai (2 han total).
      yaku.push(entry('yakuhai_seat', isClosed));
      yaku.push(entry('yakuhai_round', isClosed));
    } else if (gi === seatIdx) yaku.push(entry('yakuhai_seat', isClosed));
    else if (gi === roundIdx) yaku.push(entry('yakuhai_round', isClosed));
  }

  // Chanta / Junchan: every group contains at least one yaochu tile, plus at least one sequence.
  // "Contains yaochu" means any tile in the group is a terminal or honor.
  const groupContainsYaochu = (g: HandGroup) => g.tiles.some((t) => isYaochuIndex(kindIndex(t)));
  const groupContainsHonor = (g: HandGroup) => g.tiles.some((t) => isHonorIndex(kindIndex(t)));
  const hasSequence = mentsu.some((g) => g.type === 'sequence');
  const allGroupsContainYaochu = [...mentsu, pair].every(groupContainsYaochu);
  if (allGroupsContainYaochu && hasSequence) {
    const anyHonor = [...mentsu, pair].some(groupContainsHonor);
    if (!anyHonor) yaku.push(entry('junchan', isClosed));
    else yaku.push(entry('chanta', isClosed));
  }

  // Honroutou: all tiles are terminals or honors, triplet/kan form (no sequences allowed in honroutou).
  if (allTiles.every((t) => isYaochuIndex(kindIndex(t))) && allTripletOrKan(mentsu)) {
    yaku.push(entry('honroutou', isClosed));
  }

  // Toitoi.
  if (mentsu.length > 0 && allTripletOrKan(mentsu)) yaku.push(entry('toitoi', isClosed));

  // Sanankou (3 concealed triplets/kans).
  {
    const conc = concealedTripletCount(d, winType);
    if (conc >= 3) yaku.push(entry('sanankou', isClosed));
  }

  // Sanshoku doukou: triplets of the same number in all 3 suits.
  {
    const trips = mentsu.filter(groupIsTripletOrKan);
    const byNum = new Map<number, Set<number>>();
    for (const g of trips) {
      const gi = groupIdx(g);
      if (isHonorIndex(gi)) continue;
      const num = numberOfIndex(gi);
      const suit = suitOfIndex(gi);
      if (!byNum.has(num)) byNum.set(num, new Set());
      byNum.get(num)!.add(suit);
    }
    for (const [, suits] of byNum) {
      if (suits.size === 3) { yaku.push(entry('sanshoku_doukou', isClosed)); break; }
    }
  }

  // Sankantsu: 3 or more kans.
  {
    const kans = mentsu.filter((g) => g.type === 'kan');
    if (kans.length >= 3) yaku.push(entry('sankantsu', isClosed));
  }

  // Shousangen: 2 dragon triplets + dragon pair.
  {
    const dragonTrips = mentsu.filter((g) => groupIsTripletOrKan(g) && groupIsDragon(g));
    const dragonPair = groupIsDragon(pair);
    if (dragonTrips.length === 2 && dragonPair) yaku.push(entry('shousangen', isClosed));
  }

  // Sanshoku doujun: same sequence starting number in all 3 suits.
  {
    const seqs = mentsu.filter((g) => g.type === 'sequence');
    const byNum = new Map<number, Set<number>>();
    for (const g of seqs) {
      const gi = groupIdx(g);
      if (isHonorIndex(gi)) continue;
      const num = numberOfIndex(gi); // lowest tile number in the sequence
      const suit = suitOfIndex(gi);
      if (!byNum.has(num)) byNum.set(num, new Set());
      byNum.get(num)!.add(suit);
    }
    for (const [, suits] of byNum) {
      if (suits.size === 3) { yaku.push(entry('sanshoku_doujun', isClosed)); break; }
    }
  }

  // Ittsuu (pure straight): sequences 1-2-3, 4-5-6, 7-8-9 in the same suit.
  {
    const seqs = mentsu.filter((g) => g.type === 'sequence');
    const bySuit = new Map<number, Set<number>>();
    for (const g of seqs) {
      const gi = groupIdx(g);
      if (isHonorIndex(gi)) continue;
      const num = numberOfIndex(gi);
      const suit = suitOfIndex(gi);
      if (!bySuit.has(suit)) bySuit.set(suit, new Set());
      bySuit.get(suit)!.add(num);
    }
    for (const [, starts] of bySuit) {
      if (starts.has(1) && starts.has(4) && starts.has(7)) { yaku.push(entry('ittsuu', isClosed)); break; }
    }
  }

  // Honitsu / Chinitsu.
  {
    const suits = new Set(allTiles.map((t) => suitOfIndex(kindIndex(t))));
    const hasHonorSuit = suits.has(3);
    const numSuits = suits.size - (hasHonorSuit ? 1 : 0);
    if (numSuits === 1 && !hasHonorSuit) {
      yaku.push(entry('chinitsu', isClosed));
    } else if (numSuits === 1 && hasHonorSuit) {
      yaku.push(entry('honitsu', isClosed));
    }
  }

  return yaku;
}

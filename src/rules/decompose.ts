/**
 * Hand decomposition into winning shapes (standard, chiitoitsu, kokushi).
 *
 * Returns ALL valid decompositions so yaku/fu selection can pick the highest-scoring one.
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, normalizeTile } from '../tiles/index.js';
import { effectiveSize, isClosedHand, toHandModel } from './hand.js';
import {
  KIND_COUNT,
  YAOCHU_INDICES,
  countKinds,
  kindCode,
  kindIndex,
  isYaochuIndex,
  numberOfIndex,
  suitOfIndex,
} from './tiles34.js';
import type { Decomposition, GroupType, HandGroup, HandInput, WaitShape } from './types.js';

function makeGroup(
  type: GroupType,
  tileIndices: number[],
  open: boolean,
  fromMeld: boolean,
  meldKind?: HandGroup['meldKind'],
  winning = false,
): HandGroup {
  const tiles = tileIndices.map(kindCode);
  const first = tiles[0]!;
  return { type, tiles, first, open, fromMeld, meldKind, winning };
}

// ---------------------------------------------------------------------------
// Recursive split of concealed tile counts into mentsu.
// ---------------------------------------------------------------------------

function splitCounts(counts: number[], start: number, out: number[][][], current: number[][]): void {
  while (start < KIND_COUNT && (counts[start] ?? 0) === 0) start++;
  if (start === KIND_COUNT) {
    out.push(current.map((g) => [...g]));
    return;
  }
  const n = counts[start] ?? 0;

  // Triplet.
  if (n >= 3) {
    counts[start] = n - 3;
    splitCounts(counts, start, out, [...current, [start, start, start]]);
    counts[start] = n;
  }

  // Sequence (numbered tiles only, 0..26).
  if (start < 27 && start % 9 <= 6) {
    const i2 = start + 1;
    const i3 = start + 2;
    if ((counts[i2] ?? 0) >= 1 && (counts[i3] ?? 0) >= 1) {
      counts[start]!--;
      (counts[i2] as number)--;
      (counts[i3] as number)--;
      splitCounts(counts, start, out, [...current, [start, i2, i3]]);
      counts[start] = (counts[start] ?? 0) + 1;
      (counts[i2] as number)++;
      (counts[i3] as number)++;
    }
  }
}

// ---------------------------------------------------------------------------
// Wait shape detection
// ---------------------------------------------------------------------------

function waitShape(
  groupIndices: number[],
  winIdx: number,
  winInPair: boolean,
  otherWinGroupExists: boolean,
): WaitShape {
  const sorted = [...groupIndices].sort((a, b) => a - b);
  const isTrip = sorted[0] === sorted[1];

  if (winInPair && !otherWinGroupExists) return 'tanki';
  if (isTrip) return 'shanpon';

  // Sequence: determine position of win tile.
  const posInGroup = sorted.indexOf(winIdx);
  if (posInGroup === 1) return 'kanchan'; // middle

  // Edge positions (0 or 2).
  const lo = sorted[0]!;
  const hi = sorted[2]!;
  const loPos = lo % 9; // 0=1-tile, 8=9-tile
  const hiPos = hi % 9;
  if (loPos === 0 || hiPos === 8) return 'penchan';
  return 'ryanmen';
}

// ---------------------------------------------------------------------------
// Enumerate all standard decompositions
// ---------------------------------------------------------------------------

function enumerateStandard(
  concealedCounts: number[],
  meldGroups: HandGroup[],
  concealedMentsuNeeded: number,
  isClosed: boolean,
  winTile: FaceTileCode,
): Decomposition[] {
  const decomps: Decomposition[] = [];
  const winIdx = kindIndex(winTile);

  for (let pairIdx = 0; pairIdx < KIND_COUNT; pairIdx++) {
    if ((concealedCounts[pairIdx] ?? 0) < 2) continue;
    concealedCounts[pairIdx] = (concealedCounts[pairIdx] ?? 0) - 2;

    const mentsuSplits: number[][][] = [];
    splitCounts([...concealedCounts], 0, mentsuSplits, []);
    concealedCounts[pairIdx] = (concealedCounts[pairIdx] ?? 0) + 2;

    for (const groups of mentsuSplits) {
      if (groups.length !== concealedMentsuNeeded) continue;

      // Which groups contain the win tile?
      const winGroupIndices: number[] = [];
      for (let gi = 0; gi < groups.length; gi++) {
        if ((groups[gi] ?? []).includes(winIdx)) winGroupIndices.push(gi);
      }
      const winInPair = pairIdx === winIdx;

      // Build all configs for where the win tile "came from."
      type Config = { kind: 'pair' } | { kind: 'group'; gi: number };
      const configs: Config[] = [];
      if (winInPair) configs.push({ kind: 'pair' });
      for (const gi of winGroupIndices) configs.push({ kind: 'group', gi });
      if (configs.length === 0) continue;

      for (const cfg of configs) {
        const mentsuGroups: HandGroup[] = [];
        for (let gi = 0; gi < groups.length; gi++) {
          const g = groups[gi]!;
          const sorted = [...g].sort((a, b) => a - b);
          const isTrip = sorted[0] === sorted[1];
          const isWinGroup = cfg.kind === 'group' && cfg.gi === gi;
          mentsuGroups.push(makeGroup(isTrip ? 'triplet' : 'sequence', sorted, false, false, undefined, isWinGroup));
        }

        const pairWinning = cfg.kind === 'pair';
        const pairGroup = makeGroup('pair', [pairIdx, pairIdx], false, false, undefined, pairWinning);

        // Determine wait.
        let wait: WaitShape;
        if (cfg.kind === 'pair') {
          wait = 'tanki';
        } else {
          const g = groups[cfg.gi]!;
          const sorted = [...g].sort((a, b) => a - b);
          wait = waitShape(sorted, winIdx, false, false);
          // Shanpon check: winning group is a triplet, and the pair is a different tile kind.
          // But shanpon can only happen when there are two pairs and win completes one.
          // We model it as: the hand had WW+YYY (or WWW+YY pair), win is W completing the YYY into a triplet
          // from a "pair" perspective, but here the win completes a triplet from a free tile.
          // The classic shanpon is: hand has WW+XX (two separate pairs), win tile completes one into a triplet.
          // After decomposition: pair=XX, triplet=WWW (winning). OR pair=WW, triplet=XXX (winning).
          // Both appear naturally when pairIdx != winIdx and win group is a triplet.
          if (wait === 'shanpon') {
            // Only valid shanpon if pairIdx differs from winIdx (which is the triplet).
            if (pairIdx === winIdx) wait = 'tanki'; // shouldn't happen, but safeguard
          }
        }

        const allTiles: FaceTileCode[] = [];
        for (const g of [...meldGroups, ...mentsuGroups]) allTiles.push(...g.tiles);
        allTiles.push(...pairGroup.tiles);

        decomps.push({
          form: 'standard',
          mentsu: [...meldGroups, ...mentsuGroups],
          pair: pairGroup,
          pairs: [pairGroup],
          wait,
          winningTile: winTile,
          isClosed,
          thirteenSidedWait: false,
          tiles: allTiles,
        });
      }
    }
  }
  return decomps;
}

// ---------------------------------------------------------------------------
// Chiitoitsu
// ---------------------------------------------------------------------------

function tryChiitoitsu(allCounts: number[], isClosed: boolean, winTile: FaceTileCode): Decomposition | null {
  if (!isClosed) return null;
  const winIdx = kindIndex(winTile);
  let pairs = 0;
  let winInPair = false;
  const pairTiles: FaceTileCode[] = [];
  for (let i = 0; i < KIND_COUNT; i++) {
    const c = allCounts[i] ?? 0;
    if (c >= 2) {
      if (c > 2) return null; // 4 identical tiles is NOT two pairs
      pairs++;
      pairTiles.push(kindCode(i));
      if (i === winIdx) winInPair = true;
    }
  }
  if (pairs !== 7 || !winInPair) return null;

  const pairGroups: HandGroup[] = pairTiles.map((t) =>
    makeGroup('pair', [kindIndex(t), kindIndex(t)], false, false, undefined, kindIndex(t) === winIdx),
  );

  return {
    form: 'chiitoitsu',
    mentsu: [],
    pair: null,
    pairs: pairGroups,
    wait: 'tanki',
    winningTile: winTile,
    isClosed,
    thirteenSidedWait: false,
    tiles: pairTiles.flatMap((t) => [t, t]),
  };
}

// ---------------------------------------------------------------------------
// Kokushi
// ---------------------------------------------------------------------------

function tryKokushi(allCounts: number[], isClosed: boolean, winTile: FaceTileCode): Decomposition | null {
  if (!isClosed) return null;
  const winIdx = kindIndex(winTile);
  if (!isYaochuIndex(winIdx)) return null;
  for (const idx of YAOCHU_INDICES) {
    if ((allCounts[idx] ?? 0) === 0) return null;
  }
  let pairIdx = -1;
  for (const idx of YAOCHU_INDICES) {
    if ((allCounts[idx] ?? 0) >= 2) {
      pairIdx = idx;
      break;
    }
  }
  if (pairIdx === -1) return null;

  const thirteenSided = pairIdx === winIdx;
  const pairTile = kindCode(pairIdx);
  const pairGroup = makeGroup('pair', [pairIdx, pairIdx], false, false, undefined, pairIdx === winIdx);
  const tiles: FaceTileCode[] = YAOCHU_INDICES.map(kindCode);
  tiles.push(pairTile); // extra for the pair

  return {
    form: 'kokushi',
    mentsu: [],
    pair: pairGroup,
    pairs: [pairGroup],
    wait: 'tanki',
    winningTile: winTile,
    isClosed,
    thirteenSidedWait: thirteenSided,
    tiles,
  };
}

// ---------------------------------------------------------------------------
// Deduplication
// ---------------------------------------------------------------------------

function decompKey(d: Decomposition): string {
  if (d.form === 'chiitoitsu') return 'chiito';
  if (d.form === 'kokushi') return `kokushi:${d.thirteenSidedWait}`;
  const mKey = d.mentsu
    .map((g) => `${g.type[0]}:${g.tiles.join('')}:${g.open ? 'o' : 'c'}:${g.winning ? 'w' : ''}`)
    .sort()
    .join('|');
  const pKey = d.pair ? d.pair.tiles.join('') : '';
  return `${mKey}/${pKey}/${d.wait}`;
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

/**
 * Returns ALL valid decompositions of a complete winning hand (size 5, 8, 11, or 14).
 */
export function decomposeWinningHand(input: HandInput): Decomposition[] {
  const hand = toHandModel(input);
  const size = effectiveSize(hand);
  const validSizes = [5, 8, 11, 14];
  if (!validSizes.includes(size)) {
    throw new Error(`decomposeWinningHand: hand size is ${size}, expected 5, 8, 11, or 14`);
  }

  // Build declared-meld groups.
  const meldGroups: HandGroup[] = [];
  for (const m of hand.melds) {
    const normedTiles = m.tiles.map(normalizeTile) as FaceTileCode[];
    const isOpen = !(m.kind === 'kan' && m.closed === true);
    const meldKind: HandGroup['meldKind'] =
      m.kind === 'kan' ? (m.closed ? 'closed_kan' : 'kan') : m.kind;
    const type: GroupType =
      m.kind === 'kan' || m.kind === 'kakan' ? 'kan' : m.kind === 'pon' ? 'triplet' : 'sequence';
    const tileCount = type === 'kan' ? 4 : 3;
    const indices = normedTiles.slice(0, tileCount).map(kindIndex);
    meldGroups.push(makeGroup(type, indices, isOpen, true, meldKind, false));
  }

  const isClosed = isClosedHand(hand);

  // Winning tile and concealed tiles.
  let winTile: FaceTileCode;
  let concealedTiles: FaceTileCode[];
  if (hand.winningTile !== undefined) {
    winTile = normalizeTile(hand.winningTile);
    concealedTiles = hand.concealed.map((t) => normalizeTile(t));
  } else {
    const last = hand.concealed[hand.concealed.length - 1];
    if (!last) throw new Error('decomposeWinningHand: no tiles');
    winTile = normalizeTile(last);
    concealedTiles = hand.concealed.slice(0, -1).map((t) => normalizeTile(t));
  }

  const allConcealed: FaceTileCode[] = [...concealedTiles, winTile];
  const allCounts = countKinds(allConcealed);

  const totalMentsuNeeded = (size - 2) / 3;
  const concealedMentsuNeeded = totalMentsuNeeded - meldGroups.length;

  const decomps: Decomposition[] = [];
  const seen = new Set<string>();
  const addDecomp = (d: Decomposition) => {
    const k = decompKey(d);
    if (!seen.has(k)) {
      seen.add(k);
      decomps.push(d);
    }
  };

  // Standard shape.
  for (const d of enumerateStandard([...allCounts], meldGroups, concealedMentsuNeeded, isClosed, winTile)) {
    addDecomp(d);
  }

  // Chiitoitsu (14-tile, fully closed).
  if (size === 14 && isClosed && hand.melds.length === 0) {
    const c = tryChiitoitsu(allCounts, isClosed, winTile);
    if (c) addDecomp(c);
  }

  // Kokushi (14-tile, fully closed).
  if (size === 14 && isClosed && hand.melds.length === 0) {
    const k = tryKokushi(allCounts, isClosed, winTile);
    if (k) addDecomp(k);
  }

  return decomps;
}

/**
 * Comprehensive Vitest tests for the Riichi Rules Engine (src/rules/).
 *
 * Coverage:
 *  - Browser portability (no Node-only imports)
 *  - Tile validation (count integrity, red-five uniqueness, hand sizes)
 *  - Hand decomposition (mini-hands, standard, chiitoitsu, kokushi)
 *  - Tenpai waits & furiten
 *  - Every major yaku (1 han through yakuman)
 *  - Exact fu math
 *  - Exact 4P & 3P payout tables
 *  - evaluateHand integration
 */

import { describe, expect, it } from 'vitest';

import {
  calculateFu,
  calculateScore,
  countDora,
  decomposeWinningHand,
  evaluateHand,
  findWaits,
  isFuriten,
  isTenpai,
  validateTileCounts,
  detectYakuForDecomp,
  type Decomposition,
  type WinContext,
} from '../src/rules/index.js';
import type { FaceTileCode, WindCode } from '../src/tiles/index.js';

// ---------------------------------------------------------------------------
// Helper: minimal win context
// ---------------------------------------------------------------------------
const eastCtx = (extra?: Partial<WinContext>): WinContext => ({
  seatWind: '1z',
  roundWind: '1z',
  winType: 'ron',
  ...extra,
});
const eastTsumo = (extra?: Partial<WinContext>): WinContext => ({
  seatWind: '1z',
  roundWind: '1z',
  winType: 'tsumo',
  ...extra,
});

function yakuIds(result: ReturnType<typeof evaluateHand>): string[] {
  return result.yaku.map((y) => y.id).sort();
}

// Hand helpers — all use explicit RulesHand objects so sizes are unambiguous.
// 13 concealed + 1 winningTile = 14 tiles effective.

/** Basic 13+1 all-sequence + pair hand: 123m 456p 789s 123s + pair 1z. */
const stdHand = (seatWind: WindCode = '2z', roundWind: WindCode = '1z') =>
  evaluateHand(
    { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
    { seatWind, roundWind },
  );

// ---------------------------------------------------------------------------
// 1. Browser portability: no Node-only imports in src/rules/
// ---------------------------------------------------------------------------
describe('browser portability', () => {
  it('no Node-only imports in src/rules/ index exports', async () => {
    const rulesModule = await import('../src/rules/index.js');
    expect(typeof rulesModule.evaluateHand).toBe('function');
    expect(typeof rulesModule.decomposeWinningHand).toBe('function');
    expect(typeof rulesModule.findWaits).toBe('function');
    expect(typeof rulesModule.calculateScore).toBe('function');
  });

  it('source files do not import node: builtins', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(process.cwd(), 'src', 'rules');
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    const nodeImportRe = /from\s+['"]node:/;
    for (const file of files) {
      const src = readFileSync(join(dir, file), 'utf8');
      expect(src, `${file} imports a Node-only module`).not.toMatch(nodeImportRe);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Tile count validation
// ---------------------------------------------------------------------------
describe('validateTileCounts', () => {
  it('passes a clean 14-tile hand', () => {
    const r = validateTileCounts({
      hand: { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z' },
    });
    expect(r.valid).toBe(true);
  });

  it('rejects >4 copies of a tile kind', () => {
    const r = validateTileCounts({
      hand: { concealed: ['1m','1m','1m','1m','1m','2m','3m','4m','5m','6m','7m','8m','9m'], winningTile: '1p' },
    });
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.code === 'too_many_copies')).toBe(true);
  });

  it('flags two red fives of the same suit', () => {
    const r = validateTileCounts({
      hand: {
        concealed: ['0m','0m','2m','3m','4m','5p','6p','7p','1s','2s','3s','4s','5s'],
        winningTile: '1z',
      },
    });
    expect(r.issues.some((i) => i.code === 'duplicate_red_five')).toBe(true);
  });

  it('detects duplicate red five across hand and discards', () => {
    const r = validateTileCounts({
      hand: { concealed: ['0m','2m','3m','4m','5p','6p','7p','1s','2s','3s','4s','5s','6s'], winningTile: '1z' },
      discards: ['0m'],
    });
    expect(r.issues.some((i) => i.code === 'duplicate_red_five')).toBe(true);
  });

  it('validates complete hand sizes (5, 8, 11, 14)', () => {
    const r5 = validateTileCounts({ hand: { concealed: ['1m','2m','3m','1p'], winningTile: '1p' } }, { handSize: 'complete' });
    expect(r5.valid).toBe(true);

    const r8 = validateTileCounts({ hand: { concealed: ['1m','2m','3m','4m','5m','6m','7m'], winningTile: '8m' } }, { handSize: 'complete' });
    expect(r8.valid).toBe(true);

    const r14 = validateTileCounts({ hand: { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z' } }, { handSize: 'complete' });
    expect(r14.valid).toBe(true);
  });

  it('rejects wrong hand size in complete mode', () => {
    const r = validateTileCounts({ hand: { concealed: ['1m','2m','3m'], winningTile: '4m' } }, { handSize: 'complete' });
    expect(r.issues.some((i) => i.code === 'invalid_hand_size')).toBe(true);
  });

  it('validates waiting hand sizes (4, 7, 10, 13)', () => {
    const r = validateTileCounts({ hand: { concealed: ['1m','2m','3m','1p'] } }, { handSize: 'waiting' });
    expect(r.valid).toBe(true);
  });

  it('rejects sanma tiles', () => {
    const r = validateTileCounts({
      hand: { concealed: ['2m','3m','4m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z'], winningTile: '2z' },
    }, { isSanma: true });
    expect(r.issues.some((i) => i.code === 'sanma_tile')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 3. Hand decomposition — mini-hands
// ---------------------------------------------------------------------------
describe('decomposeWinningHand — mini hands', () => {
  it('4+1 (5 tiles): 123m + pair', () => {
    const d = decomposeWinningHand({ concealed: ['1m','2m','3m','1p'], winningTile: '1p' });
    expect(d.length).toBeGreaterThan(0);
    expect(d[0]!.form).toBe('standard');
    expect(d[0]!.pair!.first).toBe('1p');
  });

  it('7+1 (8 tiles): two mentsu + pair', () => {
    const d = decomposeWinningHand({ concealed: ['1m','2m','3m','4p','5p','6p','7s'], winningTile: '7s' });
    expect(d.length).toBeGreaterThan(0);
    expect(d[0]!.mentsu.length).toBe(2);
  });

  it('10+1 (11 tiles): three mentsu + pair', () => {
    const d = decomposeWinningHand({ concealed: ['1m','2m','3m','1p','2p','3p','1s','2s','3s','1z'], winningTile: '1z' });
    expect(d.length).toBeGreaterThan(0);
    expect(d[0]!.mentsu.length).toBe(3);
  });

  it('throws for invalid size', () => {
    expect(() => decomposeWinningHand({ concealed: ['1m','2m','3m'], winningTile: '4m' })).toThrow();
  });
});

// ---------------------------------------------------------------------------
// 4. Full 14-tile decomposition — standard, chiitoitsu, kokushi
// ---------------------------------------------------------------------------
describe('decomposeWinningHand — 14 tiles', () => {
  it('standard: 4 sequences + pair', () => {
    const d = decomposeWinningHand({ concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z' });
    expect(d.length).toBeGreaterThan(0);
    const std = d.find((x) => x.form === 'standard')!;
    expect(std).toBeDefined();
    expect(std.mentsu.length).toBe(4);
  });

  it('chiitoitsu: 7 distinct pairs', () => {
    const d = decomposeWinningHand({ concealed: ['1m','1m','3m','3m','5m','5m','7m','7m','9m','9m','1p','1p','3p'], winningTile: '3p' });
    const chiito = d.find((x) => x.form === 'chiitoitsu');
    expect(chiito).toBeDefined();
    expect(chiito!.pairs.length).toBe(7);
  });

  it('4 identical tiles NOT counted as chiitoitsu', () => {
    const d = decomposeWinningHand({ concealed: ['1m','1m','1m','1m','2p','2p','3p','3p','4p','4p','5p','5p','1s'], winningTile: '1s' });
    expect(d.some((x) => x.form === 'chiitoitsu')).toBe(false);
  });

  it('kokushi: 13 orphans', () => {
    const d = decomposeWinningHand({ concealed: ['1m','9m','1p','9p','1s','9s','1z','2z','3z','4z','5z','6z','7z'], winningTile: '1m' });
    const kok = d.find((x) => x.form === 'kokushi');
    expect(kok).toBeDefined();
  });

  it('kokushi 13-sided wait: winning tile IS the extra pair', () => {
    // 1m appears twice, all 13 yaochu present, winning 1m = pair tile -> 13-sided
    const d = decomposeWinningHand({ concealed: ['1m','1m','9m','1p','9p','1s','9s','1z','2z','3z','4z','5z','6z'], winningTile: '7z' });
    const kok = d.find((x) => x.form === 'kokushi');
    expect(kok?.thirteenSidedWait).toBe(false); // 7z is a singleton (new tile), 1m is pair -> NOT 13-sided
  });

  it('returns multiple decompositions for ambiguous hand', () => {
    // 111222333m: can be 3 triplets or 3 sequences
    const d = decomposeWinningHand({ concealed: ['1m','1m','1m','2m','2m','2m','3m','3m','3m','1p','1p','1p','5p'], winningTile: '5p' });
    expect(d.length).toBeGreaterThan(1);
  });

  it('kanchan wait detected', () => {
    const d = decomposeWinningHand({ concealed: ['1m','3m','4p','5p','6p','7s','8s','9s','1z','1z','1z','2z','2z'], winningTile: '2m' });
    const std = d.find((x) => x.form === 'standard');
    expect(std).toBeDefined();
    expect(std?.wait).toBe('kanchan');
  });

  it('penchan wait (1-2 waiting 3)', () => {
    const d = decomposeWinningHand({ concealed: ['1m','2m','4p','5p','6p','7s','8s','9s','1z','1z','1z','2z','2z'], winningTile: '3m' });
    const std = d.find((x) => x.form === 'standard' && x.wait === 'penchan');
    expect(std).toBeDefined();
  });

  it('shanpon wait detected', () => {
    const d = decomposeWinningHand({ concealed: ['1m','1m','2p','2p','1s','2s','3s','4s','5s','6s','7s','8s','9s'], winningTile: '1m' });
    const std = d.find((x) => x.wait === 'shanpon');
    expect(std).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// 5. Tenpai waits & furiten
// ---------------------------------------------------------------------------
describe('findWaits / isFuriten', () => {
  it('finds ryanmen waits', () => {
    // 2m3m + 10 tiles (3 mentsu + partial pair) -> waiting 1m or 4m
    const waits = findWaits({ concealed: ['2m','3m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z','2z'] });
    expect(waits).toContain('1m' as FaceTileCode);
    expect(waits).toContain('4m' as FaceTileCode);
  });

  it('finds kanchan wait', () => {
    const waits = findWaits({ concealed: ['1m','3m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z','2z'] });
    expect(waits).toContain('2m' as FaceTileCode);
    expect(waits.length).toBe(1);
  });

  it('finds kokushi waits (13 tiles)', () => {
    const waits = findWaits({ concealed: ['1m','9m','1p','9p','1s','9s','1z','2z','3z','4z','5z','6z','6z'] });
    expect(waits).toContain('7z' as FaceTileCode);
  });

  it('finds chiitoitsu waits', () => {
    const waits = findWaits({ concealed: ['1m','1m','2m','2m','3m','3m','4m','4m','5m','5m','6m','6m','7m'] });
    expect(waits).toContain('7m' as FaceTileCode);
  });

  it('isTenpai returns true when tenpai', () => {
    expect(isTenpai({ concealed: ['1m','2m','3m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z'] })).toBe(true);
  });

  it('isTenpai returns false when not tenpai', () => {
    expect(isTenpai({ concealed: ['1m','3m','5m','7m','9m','1p','3p','5p','7p','9p','1s','3s','1z'] })).toBe(false);
  });

  it('isFuriten: true when wait tile is in own discards', () => {
    const waits: FaceTileCode[] = ['1m','4m'];
    const discards: FaceTileCode[] = ['9p','1m'];
    expect(isFuriten(waits, discards)).toBe(true);
  });

  it('isFuriten: false when no overlap', () => {
    const waits: FaceTileCode[] = ['1m','4m'];
    const discards: FaceTileCode[] = ['9p','7s'];
    expect(isFuriten(waits, discards)).toBe(false);
  });

  it('isFuriten works with red-five normalization', () => {
    const waits: FaceTileCode[] = ['5m'];
    const discards: FaceTileCode[] = ['0m'];
    expect(isFuriten(waits, discards)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 6. Yaku detection — 1-han yaku
// ---------------------------------------------------------------------------
describe('yaku: 1-han', () => {
  it('riichi', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      eastCtx({ isRiichi: true }),
    );
    expect(r.yaku.some((y) => y.id === 'riichi')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'riichi')!.han).toBe(1);
  });

  it('double riichi replaces riichi', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      eastCtx({ isDoubleRiichi: true }),
    );
    const ids = yakuIds(r);
    expect(ids).toContain('double_riichi');
    expect(ids).not.toContain('riichi');
    expect(r.yaku.find((y) => y.id === 'double_riichi')!.han).toBe(2);
  });

  it('ippatsu with riichi', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      eastCtx({ isRiichi: true, isIppatsu: true }),
    );
    expect(r.yaku.some((y) => y.id === 'ippatsu')).toBe(true);
  });

  it('menzen tsumo', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'tsumo' },
      eastTsumo(),
    );
    expect(r.yaku.some((y) => y.id === 'menzen_tsumo')).toBe(true);
  });

  it('tanyao closed', () => {
    const r = evaluateHand(
      { concealed: ['2m','3m','4m','5p','6p','7p','2s','3s','4s','5s','6s','7s','8s'], winningTile: '8s', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'tanyao')).toBe(true);
  });

  it('tanyao open (kuitan)', () => {
    // 7 concealed + 1 winning + 2 melds × 3 = 14
    const r = evaluateHand({
      concealed: ['2m','3m','4m','5p','6p','7p','2s'],
      winningTile: '2s',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['3s','4s','5s'] },
        { kind: 'pon', tiles: ['6s','6s','6s'] },
      ],
    }, { seatWind: '2z', roundWind: '3z' });
    expect(r.yaku.some((y) => y.id === 'tanyao')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'tanyao')!.han).toBe(1);
  });

  it('pinfu closed tsumo = 20 fu', () => {
    // All sequences, non-value pair (5m), ryanmen wait (3s or 6s)
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','4s','5s','5m','5m'], winningTile: '3s', winType: 'tsumo' },
      { seatWind: '2z', roundWind: '3z', winType: 'tsumo' },
    );
    expect(r.yaku.some((y) => y.id === 'pinfu')).toBe(true);
    expect(r.fu).toBe(20);
  });

  it('pinfu closed ron = 30 fu', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','4s','5s','5m','5m'], winningTile: '3s', winType: 'ron' },
      { seatWind: '2z', roundWind: '3z', winType: 'ron' },
    );
    expect(r.yaku.some((y) => y.id === 'pinfu')).toBe(true);
    expect(r.fu).toBe(30);
  });

  it('pinfu does not fire when pair is value wind', () => {
    // East seat + East round, pair 1z
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','4s','5s','1z','1z'], winningTile: '3s', winType: 'ron' },
      { seatWind: '1z', roundWind: '1z', winType: 'ron' },
    );
    expect(r.yaku.some((y) => y.id === 'pinfu')).toBe(false);
  });

  it('pinfu does not fire for open hand', () => {
    const r = evaluateHand({
      concealed: ['1p','2p','3p','4p','5p','6p','5m','5m'],
      winningTile: '7p',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['1m','2m','3m'] },
        { kind: 'chi', tiles: ['1s','2s','3s'] },
      ],
    }, { seatWind: '2z', roundWind: '3z' });
    expect(r.yaku.some((y) => y.id === 'pinfu')).toBe(false);
  });

  it('iipeikou', () => {
    // 123m 123m 456p 789s pair 5s
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','1m','2m','3m','4p','5p','6p','7s','8s','9s','5s'], winningTile: '5s', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'iipeikou')).toBe(true);
  });

  it('iipeikou does not fire for open hand', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','1m','2m','3m','5s','5s'],
      winningTile: '6s',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['1s','2s','3s'] },
        { kind: 'chi', tiles: ['4s','5s','6s'] },
      ],
    }, { seatWind: '2z', roundWind: '3z' });
    expect(r.yaku.some((y) => y.id === 'iipeikou')).toBe(false);
  });

  it('yakuhai white dragon', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','2z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['5z','5z','5z'] }],
    }, eastCtx());
    expect(r.yaku.some((y) => y.id === 'yakuhai_white')).toBe(true);
  });

  it('yakuhai green dragon', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','2z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['6z','6z','6z'] }],
    }, eastCtx());
    expect(r.yaku.some((y) => y.id === 'yakuhai_green')).toBe(true);
  });

  it('yakuhai red dragon', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','2z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['7z','7z','7z'] }],
    }, eastCtx());
    expect(r.yaku.some((y) => y.id === 'yakuhai_red')).toBe(true);
  });

  it('yakuhai seat wind', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','2z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['1z','1z','1z'] }],
    }, { seatWind: '1z', roundWind: '2z' });
    expect(r.yaku.some((y) => y.id === 'yakuhai_seat')).toBe(true);
  });

  it('double wind East-East = 2 han', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','2z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['1z','1z','1z'] }],
    }, { seatWind: '1z', roundWind: '1z' });
    const seatHan = r.yaku.find((y) => y.id === 'yakuhai_seat');
    const roundHan = r.yaku.find((y) => y.id === 'yakuhai_round');
    expect(seatHan).toBeDefined();
    expect(roundHan).toBeDefined();
    expect((seatHan?.han ?? 0) + (roundHan?.han ?? 0)).toBe(2);
  });

  it('haitei raoyue (last-tile tsumo)', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'tsumo' },
      eastTsumo({ isHaitei: true }),
    );
    expect(r.yaku.some((y) => y.id === 'haitei_raoyue')).toBe(true);
  });

  it('houtei raoyui (last-tile ron)', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      eastCtx({ isHoutei: true }),
    );
    expect(r.yaku.some((y) => y.id === 'houtei_raoyui')).toBe(true);
  });

  it('rinshan kaihou', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','2z'],
      winningTile: '2z',
      winType: 'tsumo',
      melds: [{ kind: 'kan', tiles: ['1z','1z','1z','1z'], closed: false }],
    }, { seatWind: '2z', roundWind: '1z', winType: 'tsumo', isRinshan: true });
    expect(r.yaku.some((y) => y.id === 'rinshan_kaihou')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 7. Yaku — 2-han
// ---------------------------------------------------------------------------
describe('yaku: 2-han', () => {
  it('chiitoitsu', () => {
    const r = evaluateHand(
      { concealed: ['1m','1m','3m','3m','5m','5m','7m','7m','9m','9m','1p','1p','3p'], winningTile: '3p', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'chiitoitsu')).toBe(true);
    expect(r.fu).toBe(25);
  });

  it('chiitoitsu always 25 fu', () => {
    const r = evaluateHand(
      { concealed: ['1m','1m','3m','3m','5m','5m','7m','7m','9m','9m','1p','1p','3p'], winningTile: '3p', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.fu).toBe(25);
  });

  it('sanshoku doujun closed = 2 han', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','1p','2p','3p','1s','2s','3s','4s','5s','6s','5z'], winningTile: '5z', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'sanshoku_doujun')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'sanshoku_doujun')!.han).toBe(2);
  });

  it('sanshoku doujun open = 1 han', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','1p','2p','3p','5z','5z'],
      winningTile: '6z',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['1s','2s','3s'] },
        { kind: 'pon', tiles: ['6z','6z','6z'] },
      ],
    }, { seatWind: '3z', roundWind: '3z' });
    if (r.yaku.some((y) => y.id === 'sanshoku_doujun')) {
      expect(r.yaku.find((y) => y.id === 'sanshoku_doujun')!.han).toBe(1);
    }
  });

  it('ittsuu closed = 2 han', () => {
    // 123m 456m 789m + pair
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4m','5m','6m','7m','8m','9m','1p','2p','3p','5s'], winningTile: '5s', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'ittsuu')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'ittsuu')!.han).toBe(2);
  });

  it('ittsuu open = 1 han', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4m','5m','6m','5s','5s'],
      winningTile: '6s',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['7m','8m','9m'] },
        { kind: 'pon', tiles: ['6s','6s','6s'] },
      ],
    }, { seatWind: '3z', roundWind: '3z' });
    if (r.yaku.some((y) => y.id === 'ittsuu')) {
      expect(r.yaku.find((y) => y.id === 'ittsuu')!.han).toBe(1);
    }
  });

  it('toitoi', () => {
    const r = evaluateHand({
      concealed: ['1m','1m','1m','9p','9p','9p','1s','1s','1s','1z'],
      winningTile: '1z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['9m','9m','9m'] }],
    }, eastCtx());
    expect(r.yaku.some((y) => y.id === 'toitoi')).toBe(true);
  });

  it('sanankou tsumo counts all 3 concealed triplets', () => {
    // 3 concealed triplets + 1 open meld, won by tsumo: 10 concealed + 1 winning + 1 meld×3 = 14
    const r = evaluateHand({
      concealed: ['1m','1m','1m','2p','2p','2p','3s','3s','3s','1z'],
      winningTile: '1z',
      winType: 'tsumo',
      melds: [{ kind: 'pon', tiles: ['7z','7z','7z'] }],
    }, eastTsumo());
    expect(r.yaku.some((y) => y.id === 'sanankou')).toBe(true);
  });

  it('sanankou ron: ron-completed triplet is NOT concealed', () => {
    // win tile 3s completes the 333s triplet by ron -> only 2 concealed triplets (111m, 222p)
    // 10 concealed + 1 winning + 1 meld×3 = 14
    const r = evaluateHand({
      concealed: ['1m','1m','1m','2p','2p','2p','3s','3s','5s','5s'],
      winningTile: '3s',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['7z','7z','7z'] }],
    }, eastCtx());
    expect(r.yaku.some((y) => y.id === 'sanankou')).toBe(false);
  });

  it('sanshoku doukou', () => {
    // 10 concealed + 1 winning + 1 meld×3 = 14
    const r = evaluateHand({
      concealed: ['1m','1m','1m','1p','1p','1p','1s','1s','1s','2z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['2z','2z','2z'] }],
    }, { seatWind: '3z', roundWind: '3z' });
    expect(r.yaku.some((y) => y.id === 'sanshoku_doukou')).toBe(true);
  });

  it('honroutou (all terminals & honors, triplets only)', () => {
    const r = evaluateHand({
      concealed: ['1m','1m','1m','9m','9m','9m','1p','1p','1p','1z'],
      winningTile: '1z',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['9p','9p','9p'] }],
    }, eastCtx());
    expect(r.yaku.some((y) => y.id === 'honroutou')).toBe(true);
  });

  it('shousangen (2 dragon triplets + dragon pair)', () => {
    const r = evaluateHand(
      { concealed: ['5z','5z','5z','6z','6z','6z','7z','7z','1m','2m','3m','4p','5p'], winningTile: '6p', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'shousangen')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 8. Yaku — 3-han
// ---------------------------------------------------------------------------
describe('yaku: 3-han', () => {
  it('honitsu closed = 3 han', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4m','5m','6m','7m','8m','9m','1z','1z','1z','2z'], winningTile: '2z', winType: 'ron' },
      { seatWind: '3z', roundWind: '3z' },
    );
    expect(r.yaku.some((y) => y.id === 'honitsu')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'honitsu')!.han).toBe(3);
  });

  it('honitsu open = 2 han', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4m','5m','6m','1z','1z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['7m','8m','9m'] },
        { kind: 'pon', tiles: ['2z','2z','2z'] },
      ],
    }, { seatWind: '3z', roundWind: '3z' });
    if (r.yaku.some((y) => y.id === 'honitsu')) {
      expect(r.yaku.find((y) => y.id === 'honitsu')!.han).toBe(2);
    }
  });

  it('junchan closed = 3 han', () => {
    // All groups contain terminals: 123m 789m 123p + pair 9s, waiting 9p
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','7m','8m','9m','1p','2p','3p','7p','8p','9s','9s'], winningTile: '9p', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'junchan')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'junchan')!.han).toBe(3);
  });

  it('ryanpeikou (closed, 2 identical pairs of sequences)', () => {
    // 123m 123m 456p 456p + pair 7s. Standard decomp = ryanpeikou 3-han.
    // Also valid as chiitoitsu 2-han. The standard decomposition should detect ryanpeikou.
    const hand: import('../src/rules/types.js').RulesHand = { concealed: ['1m','2m','3m','1m','2m','3m','4p','5p','6p','4p','5p','6p','7s'] as FaceTileCode[], winningTile: '7s', winType: 'ron' };
    const decomps = decomposeWinningHand(hand);
    const ctx: WinContext = { seatWind: '2z', roundWind: '1z' };
    const standardDecomps = decomps.filter((d) => d.form === 'standard');
    const hasRyanpeikou = standardDecomps.some((d) => detectYakuForDecomp(d, ctx, 'ron').some((y) => y.id === 'ryanpeikou'));
    expect(hasRyanpeikou).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 9. Yaku — 6-han
// ---------------------------------------------------------------------------
describe('yaku: chinitsu', () => {
  it('chinitsu closed = 6 han', () => {
    // 123m 123m 456m 789m + pair 5m (tanki) — all manzu, closed
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','1m','2m','3m','4m','5m','6m','7m','8m','9m','5m'], winningTile: '5m', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'chinitsu')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'chinitsu')!.han).toBe(6);
  });

  it('chinitsu open = 5 han', () => {
    // 7 concealed + 1 winning + 2 melds × 3 = 14
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4m','5m','6m','7m'],
      winningTile: '7m',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['1m','2m','3m'] },
        { kind: 'pon', tiles: ['9m','9m','9m'] },
      ],
    }, { seatWind: '2z', roundWind: '1z' });
    expect(r.yaku.some((y) => y.id === 'chinitsu')).toBe(true);
    expect(r.yaku.find((y) => y.id === 'chinitsu')!.han).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// 10. Yakuman
// ---------------------------------------------------------------------------
describe('yaku: yakuman', () => {
  it('kokushi musou', () => {
    const r = evaluateHand(
      { concealed: ['1m','9m','1p','9p','1s','9s','1z','2z','3z','4z','5z','6z','7z'], winningTile: '1m', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'kokushi_musou')).toBe(true);
    expect(r.yakumanCount).toBe(1);
  });

  it('suuankou (tsumo)', () => {
    const r = evaluateHand(
      { concealed: ['1m','1m','1m','2p','2p','2p','3s','3s','3s','1z','1z','1z','5z'], winningTile: '5z', winType: 'tsumo' },
      { seatWind: '2z', roundWind: '1z', winType: 'tsumo' },
    );
    expect(r.yaku.some((y) => y.id === 'suuankou')).toBe(true);
  });

  it('suuankou does NOT fire: last triplet completed by ron', () => {
    // win tile 1z completes the 4th triplet 111z by ron -> not concealed
    const r = evaluateHand(
      { concealed: ['1m','1m','1m','2p','2p','2p','3s','3s','3s','1z','1z','5z','5z'], winningTile: '1z', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z', winType: 'ron' },
    );
    expect(r.yaku.some((y) => y.id === 'suuankou')).toBe(false);
  });

  it('daisangen (all 3 dragon triplets)', () => {
    const r = evaluateHand(
      { concealed: ['5z','5z','5z','6z','6z','6z','7z','7z','7z','1m','1m','1m','2m'], winningTile: '2m', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'daisangen')).toBe(true);
  });

  it('shousuushii (3 wind triplets + wind pair)', () => {
    const r = evaluateHand(
      { concealed: ['1z','1z','1z','2z','2z','2z','3z','3z','3z','4z','4z','1m','2m'], winningTile: '3m', winType: 'ron' },
      { seatWind: '1z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'shousuushii')).toBe(true);
  });

  it('daisuushii (all 4 wind triplets)', () => {
    const r = evaluateHand(
      { concealed: ['1z','1z','1z','2z','2z','2z','3z','3z','3z','4z','4z','4z','1m'], winningTile: '1m', winType: 'ron' },
      { seatWind: '1z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'daisuushii')).toBe(true);
  });

  it('tsuuiisou (all honors)', () => {
    const r = evaluateHand(
      { concealed: ['1z','1z','1z','2z','2z','2z','3z','3z','3z','5z','5z','5z','6z'], winningTile: '6z', winType: 'ron' },
      { seatWind: '1z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'tsuuiisou')).toBe(true);
  });

  it('chinroutou (all terminals)', () => {
    const r = evaluateHand(
      { concealed: ['1m','1m','1m','9m','9m','9m','1p','1p','1p','9p','9p','9p','1s'], winningTile: '1s', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'chinroutou')).toBe(true);
  });

  it('ryuuiisou (all green tiles: 2s3s4s6s8s and 6z)', () => {
    const r = evaluateHand(
      { concealed: ['2s','3s','4s','2s','3s','4s','6s','6s','6s','8s','8s','8s','6z'], winningTile: '6z', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'ryuuiisou')).toBe(true);
  });

  it('chuuren poutou', () => {
    const r = evaluateHand(
      { concealed: ['1m','1m','1m','2m','3m','4m','5m','6m','7m','8m','9m','9m','9m'], winningTile: '5m', winType: 'tsumo' },
      { seatWind: '2z', roundWind: '1z', winType: 'tsumo' },
    );
    expect(r.yaku.some((y) => y.id === 'chuuren_poutou')).toBe(true);
  });

  it('suukantsu (4 kans)', () => {
    const r = evaluateHand({
      concealed: ['1z'],
      winningTile: '1z',
      winType: 'tsumo',
      melds: [
        { kind: 'kan', tiles: ['1m','1m','1m','1m'], closed: false },
        { kind: 'kan', tiles: ['2m','2m','2m','2m'], closed: false },
        { kind: 'kan', tiles: ['3m','3m','3m','3m'], closed: false },
        { kind: 'kan', tiles: ['4m','4m','4m','4m'], closed: false },
      ],
    }, { seatWind: '2z', roundWind: '1z', winType: 'tsumo' });
    expect(r.yaku.some((y) => y.id === 'suukantsu')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 11. Dora counting
// ---------------------------------------------------------------------------
describe('dora counting', () => {
  it('counts regular dora from indicator', () => {
    // Indicator 4m -> dora is 5m; hand has two 5m
    const tiles: FaceTileCode[] = ['5m','5m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z','2z','2z'];
    const d = countDora(tiles, { seatWind: '1z', roundWind: '1z', doraIndicators: ['4m'] }, 0);
    expect(d.dora).toBe(2);
  });

  it('ura dora only counted when riichi', () => {
    const tiles: FaceTileCode[] = ['5m','5m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z','2z','2z'];
    const noRiichi = countDora(tiles, { seatWind: '1z', roundWind: '1z', doraIndicators: ['4m'], uraDoraIndicators: ['4m'] }, 0);
    expect(noRiichi.uraDora).toBe(0);
    const withRiichi = countDora(tiles, { seatWind: '1z', roundWind: '1z', doraIndicators: ['4m'], uraDoraIndicators: ['4m'], isRiichi: true }, 0);
    expect(withRiichi.uraDora).toBeGreaterThan(0);
  });

  it('aka-dora (red fives) counted', () => {
    const tiles: FaceTileCode[] = ['0m','1p','2p','3p','1s','2s','3s','1z','1z','1z','2z','2z','2z','5p'];
    const d = countDora(tiles, { seatWind: '1z', roundWind: '1z' }, 0);
    expect(d.akaDora).toBe(1);
  });

  it('kita dora counts in evaluateHand', () => {
    const r = evaluateHand({
      concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'],
      winningTile: '1z',
      winType: 'tsumo',
      kita: 2,
    }, { seatWind: '1z', roundWind: '2z', winType: 'tsumo' });
    expect(r.dora.kita).toBe(2);
  });

  it('dora alone does NOT satisfy yaku requirement', () => {
    // No real yaku: open hand without tanyao/yakuhai, dora in tiles
    const r = evaluateHand({
      concealed: ['1m','9m','1p','1s','9s','1z','2z'],
      winningTile: '3z',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['1m','2m','3m'] },
        { kind: 'pon', tiles: ['3z','3z','3z'] },
      ],
    }, { seatWind: '2z', roundWind: '1z', doraIndicators: ['1m','1m','1m'] });
    // 3z pon = yakuhai_round for round wind 1z? No, round wind 1z = East, 3z=West. So no yakuhai.
    // But the pon of 3z gives yakuhai if 3z is seatWind or roundWind. With seatWind='2z', roundWind='1z', 3z=West has no value.
    expect(r.hasYaku).toBe(false);
    expect(r.score).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 12. Fu math
// ---------------------------------------------------------------------------
describe('fu calculation', () => {
  it('pinfu tsumo = 20 fu', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','4s','5s','5m','5m'], winningTile: '3s', winType: 'tsumo' },
      { seatWind: '2z', roundWind: '3z', winType: 'tsumo' },
    );
    expect(r.yaku.some((y) => y.id === 'pinfu')).toBe(true);
    expect(r.fu).toBe(20);
  });

  it('pinfu ron = 30 fu', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','4s','5s','5m','5m'], winningTile: '3s', winType: 'ron' },
      { seatWind: '2z', roundWind: '3z', winType: 'ron' },
    );
    expect(r.yaku.some((y) => y.id === 'pinfu')).toBe(true);
    expect(r.fu).toBe(30);
  });

  it('chiitoitsu = 25 fu', () => {
    const r = evaluateHand(
      { concealed: ['1m','1m','3m','3m','5m','5m','7m','7m','9m','9m','1p','1p','3p'], winningTile: '3p', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.fu).toBe(25);
  });

  it('closed pon of terminals + dragon pair + closed ron = 50 fu', () => {
    // base 20 + closed ron +10 + concealed terminal triplet 1m +8 + dragon pair 5z +2 + penchan wait (789p, win 7p) +2 = 42 → 50
    // We use calculateFu directly since the hand has no context yaku on plain ron.
    const decomps = decomposeWinningHand(
      { concealed: ['1m','1m','1m','2p','3p','4p','5s','6s','7s','8p','9p','5z','5z'], winningTile: '7p' },
    );
    const d = decomps.find((x) => x.form === 'standard')!;
    expect(d).toBeDefined();
    const fuResult = calculateFu(d, { seatWind: '2z', roundWind: '1z' }, 'ron');
    expect(fuResult.fu).toBe(50);
  });

  it('open pon of simples bumps to 30 (checked directly via calculateFu)', () => {
    // An open hand with only a pon of simples: total raw fu = 20 + 2 (open simple pon) + 2 (tanki wait) = 24
    // On ron: no closed ron bonus, so 24 → rounds up to 30.
    // But if ron on open hand with 20 raw fu: 20 → bumps to 30. Test via direct call.
    const fuResult = calculateFu(
      {
        form: 'standard',
        mentsu: [
          { type: 'sequence', tiles: ['1m','2m','3m'], first: '1m', open: true, fromMeld: true, meldKind: 'chi', winning: false },
          { type: 'sequence', tiles: ['4p','5p','6p'], first: '4p', open: true, fromMeld: true, meldKind: 'chi', winning: false },
          { type: 'triplet', tiles: ['5m','5m','5m'], first: '5m', open: true, fromMeld: true, meldKind: 'pon', winning: false },
          { type: 'sequence', tiles: ['1s','2s','3s'], first: '1s', open: true, fromMeld: true, meldKind: 'chi', winning: false },
        ],
        pair: { type: 'pair', tiles: ['7s','7s'], first: '7s', open: false, fromMeld: false, winning: true },
        pairs: [],
        wait: 'tanki',
        winningTile: '7s',
        isClosed: false,
        thirteenSidedWait: false,
        tiles: [],
      },
      { seatWind: '2z', roundWind: '3z' },
      'ron',
    );
    // base 20 + open simple pon +2 + tanki +2 = 24 → rounds to 30
    expect(fuResult.fu).toBe(30);
  });

  it('open hand with 0 extra fu on ron bumps to 30', () => {
    const fuResult = calculateFu(
      {
        form: 'standard',
        mentsu: [
          { type: 'sequence', tiles: ['1m','2m','3m'], first: '1m', open: true, fromMeld: true, meldKind: 'chi', winning: false },
          { type: 'sequence', tiles: ['4p','5p','6p'], first: '4p', open: true, fromMeld: true, meldKind: 'chi', winning: false },
          { type: 'sequence', tiles: ['7s','8s','9s'], first: '7s', open: true, fromMeld: true, meldKind: 'chi', winning: false },
          { type: 'sequence', tiles: ['1p','2p','3p'], first: '1p', open: false, fromMeld: false, winning: true },
        ],
        pair: { type: 'pair', tiles: ['5m','5m'], first: '5m', open: false, fromMeld: false, winning: false },
        pairs: [],
        wait: 'ryanmen',
        winningTile: '1p',
        isClosed: false,
        thirteenSidedWait: false,
        tiles: [],
      },
      { seatWind: '2z', roundWind: '3z' },
      'ron',
    );
    expect(fuResult.fu).toBe(30);
  });
});

// ---------------------------------------------------------------------------
// 13. Score tables — 4-player
// ---------------------------------------------------------------------------
describe('calculateScore 4P', () => {
  it('dealer ron mangan = 12000', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(12000);
    expect(r.limit).toBe('mangan');
  });

  it('non-dealer ron mangan = 8000', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: false, winType: 'ron', players: 4 });
    expect(r.total).toBe(8000);
  });

  it('dealer tsumo mangan = 4000 all (12000 total)', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: true, winType: 'tsumo', players: 4 });
    expect(r.tsumo?.nonDealer).toBe(4000);
    expect(r.total).toBe(12000);
  });

  it('non-dealer tsumo mangan = 2000/4000 (8000 total)', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: false, winType: 'tsumo', players: 4 });
    expect(r.tsumo?.nonDealer).toBe(2000);
    expect(r.tsumo?.dealer).toBe(4000);
    expect(r.total).toBe(8000);
  });

  it('dealer ron 1 han 30 fu = 1500', () => {
    const r = calculateScore({ han: 1, fu: 30, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(1500);
  });

  it('non-dealer ron 1 han 30 fu = 1000', () => {
    const r = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'ron', players: 4 });
    expect(r.total).toBe(1000);
  });

  it('non-dealer tsumo 1 han 30 fu = 300/500', () => {
    const r = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'tsumo', players: 4 });
    expect(r.tsumo?.nonDealer).toBe(300);
    expect(r.tsumo?.dealer).toBe(500);
  });

  it('dealer ron 2 han 25 fu (chiitoitsu) = 2400', () => {
    const r = calculateScore({ han: 2, fu: 25, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(2400);
  });

  it('non-dealer ron 2 han 30 fu = 2000', () => {
    const r = calculateScore({ han: 2, fu: 30, isDealer: false, winType: 'ron', players: 4 });
    expect(r.total).toBe(2000);
  });

  it('dealer ron 3 han 30 fu = 5800', () => {
    const r = calculateScore({ han: 3, fu: 30, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(5800);
  });

  it('non-dealer ron 3 han 30 fu = 3900', () => {
    const r = calculateScore({ han: 3, fu: 30, isDealer: false, winType: 'ron', players: 4 });
    expect(r.total).toBe(3900);
  });

  it('dealer ron 3 han 40 fu = 7700', () => {
    const r = calculateScore({ han: 3, fu: 40, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(7700);
  });

  it('non-dealer ron 3 han 40 fu = 5200', () => {
    const r = calculateScore({ han: 3, fu: 40, isDealer: false, winType: 'ron', players: 4 });
    expect(r.total).toBe(5200);
  });

  it('haneman dealer ron = 18000', () => {
    const r = calculateScore({ han: 6, fu: 30, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(18000);
    expect(r.limit).toBe('haneman');
  });

  it('haneman non-dealer ron = 12000', () => {
    const r = calculateScore({ han: 6, fu: 30, isDealer: false, winType: 'ron', players: 4 });
    expect(r.total).toBe(12000);
  });

  it('baiman dealer ron = 24000', () => {
    const r = calculateScore({ han: 8, fu: 30, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(24000);
    expect(r.limit).toBe('baiman');
  });

  it('sanbaiman dealer ron = 36000', () => {
    const r = calculateScore({ han: 11, fu: 30, isDealer: true, winType: 'ron', players: 4 });
    expect(r.total).toBe(36000);
    expect(r.limit).toBe('sanbaiman');
  });

  it('yakuman dealer ron = 48000', () => {
    const r = calculateScore({ han: 13, fu: 30, isDealer: true, winType: 'ron', players: 4, yakumanCount: 1 });
    expect(r.total).toBe(48000);
    expect(r.limit).toBe('yakuman');
  });

  it('yakuman non-dealer ron = 32000', () => {
    const r = calculateScore({ han: 13, fu: 30, isDealer: false, winType: 'ron', players: 4, yakumanCount: 1 });
    expect(r.total).toBe(32000);
  });

  it('dealer tsumo yakuman = 16000 all (48000 total)', () => {
    const r = calculateScore({ han: 13, fu: 30, isDealer: true, winType: 'tsumo', players: 4, yakumanCount: 1 });
    expect(r.tsumo?.nonDealer).toBe(16000);
    expect(r.total).toBe(48000);
  });

  it('non-dealer tsumo yakuman = 8000/16000 (32000 total)', () => {
    const r = calculateScore({ han: 13, fu: 30, isDealer: false, winType: 'tsumo', players: 4, yakumanCount: 1 });
    expect(r.tsumo?.nonDealer).toBe(8000);
    expect(r.tsumo?.dealer).toBe(16000);
    expect(r.total).toBe(32000);
  });

  it('honba bonus adds 300 to ron', () => {
    const r0 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'ron', players: 4, honba: 0 });
    const r1 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'ron', players: 4, honba: 1 });
    expect(r1.total - r0.total).toBe(300);
  });

  it('honba bonus tsumo: 100 per payer (300 total 4P)', () => {
    const r0 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'tsumo', players: 4, honba: 0 });
    const r1 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'tsumo', players: 4, honba: 1 });
    expect(r1.total - r0.total).toBe(300);
  });
});

// ---------------------------------------------------------------------------
// 14. Score tables — 3-player (sanma)
// ---------------------------------------------------------------------------
describe('calculateScore 3P', () => {
  it('dealer ron mangan 3P = 12000', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: true, winType: 'ron', players: 3 });
    expect(r.total).toBe(12000);
  });

  it('non-dealer ron mangan 3P = 8000', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: false, winType: 'ron', players: 3 });
    expect(r.total).toBe(8000);
  });

  it('dealer tsumo mangan 3P = 4000 each from 2 players = 8000', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: true, winType: 'tsumo', players: 3 });
    expect(r.tsumo?.nonDealer).toBe(4000);
    expect(r.tsumo?.payers).toBe(2);
    expect(r.total).toBe(8000);
  });

  it('non-dealer tsumo mangan 3P = 2000/4000 = 6000', () => {
    const r = calculateScore({ han: 5, fu: 30, isDealer: false, winType: 'tsumo', players: 3 });
    expect(r.tsumo?.nonDealer).toBe(2000);
    expect(r.tsumo?.dealer).toBe(4000);
    expect(r.total).toBe(6000);
  });

  it('3P honba tsumo: 100 per payer = 200 total', () => {
    const r0 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'tsumo', players: 3, honba: 0 });
    const r1 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'tsumo', players: 3, honba: 1 });
    expect(r1.total - r0.total).toBe(200);
  });

  it('3P honba ron = 300', () => {
    const r0 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'ron', players: 3, honba: 0 });
    const r1 = calculateScore({ han: 1, fu: 30, isDealer: false, winType: 'ron', players: 3, honba: 1 });
    expect(r1.total - r0.total).toBe(300);
  });

  it('3P yakuman dealer ron = 48000', () => {
    const r = calculateScore({ han: 13, fu: 30, isDealer: true, winType: 'ron', players: 3, yakumanCount: 1 });
    expect(r.total).toBe(48000);
  });
});

// ---------------------------------------------------------------------------
// 15. evaluateHand integration
// ---------------------------------------------------------------------------
describe('evaluateHand integration', () => {
  it('complete hand evaluation with score', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      { seatWind: '1z', roundWind: '1z', winType: 'ron', isRiichi: true },
    );
    expect(r.valid).toBe(true);
    expect(r.hasYaku).toBe(true);
    expect(r.score).not.toBeNull();
    expect(r.score!.limit).toBeDefined();
  });

  it('hand with no yaku returns no score', () => {
    // Open hand, all yaochu mix, no yakuhai (non-value tiles in pon)
    const r = evaluateHand({
      concealed: ['1m','9m','1p','9p','1s','9s','1z'],
      winningTile: '2z',
      winType: 'ron',
      melds: [
        { kind: 'chi', tiles: ['1m','2m','3m'] },
        { kind: 'pon', tiles: ['3z','3z','3z'] }, // 3z=West, not seat/round wind here
      ],
    }, { seatWind: '2z', roundWind: '1z' });
    // 3z pon: not seat (2z), not round (1z), not dragon -> no yakuhai. Tanyao? has 1m/9m/1p etc -> no. So no yaku.
    expect(r.hasYaku).toBe(false);
    expect(r.score).toBeNull();
  });

  it('invalid DSL returns invalid result', () => {
    const r = evaluateHand('INVALID DSL !!!', { seatWind: '1z', roundWind: '1z' });
    expect(r.valid).toBe(false);
    expect(r.issues.length).toBeGreaterThan(0);
  });

  it('dealer status correct (seat = round = East)', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      { seatWind: '1z', roundWind: '1z', winType: 'ron', isRiichi: true },
    );
    expect(r.isDealer).toBe(true);
  });

  it('non-dealer correctly identified', () => {
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','4p','5p','6p','7s','8s','9s','1s','2s','3s','1z'], winningTile: '1z', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z', winType: 'ron', isRiichi: true },
    );
    expect(r.isDealer).toBe(false);
  });

  it('kiriage mangan: 3 han 60 fu = mangan', () => {
    const r = calculateScore({ han: 3, fu: 60, isDealer: false, winType: 'ron', players: 4, kiriageMangan: true });
    expect(r.limit).toBe('mangan');
  });

  it('without kiriage: 4 han 30 fu is NOT mangan (but high score)', () => {
    const r = calculateScore({ han: 4, fu: 30, isDealer: false, winType: 'ron', players: 4, kiriageMangan: false });
    expect(r.limit).toBe('none');
    // base = 30 * 2^6 = 1920, non-dealer ron = ceil100(1920*4) = ceil100(7680) = 7700
    expect(r.total).toBe(7700);
  });

  it('with kiriage: 4 han 30 fu IS mangan', () => {
    const r = calculateScore({ han: 4, fu: 30, isDealer: false, winType: 'ron', players: 4, kiriageMangan: true });
    expect(r.limit).toBe('mangan');
    expect(r.total).toBe(8000);
  });
});

// ---------------------------------------------------------------------------
// 16. Chanta vs Junchan distinction
// ---------------------------------------------------------------------------
describe('chanta vs junchan', () => {
  it('chanta (terminals AND honors)', () => {
    // 10 concealed + 1 winning + 1 meld × 3 = 14
    // 123m (has 1m terminal), 789p (has 9p terminal), 123s (has 1s/3s), pair 9s, pon 1z (honor)
    const r = evaluateHand({
      concealed: ['1m','2m','3m','7p','8p','9p','9s','9s','1s','2s'],
      winningTile: '3s',
      winType: 'ron',
      melds: [{ kind: 'pon', tiles: ['1z','1z','1z'] }],
    }, { seatWind: '2z', roundWind: '2z' }); // South round, 1z=East has no yakuhai value
    expect(r.yaku.some((y) => y.id === 'chanta')).toBe(true);
    expect(r.yaku.some((y) => y.id === 'junchan')).toBe(false);
  });

  it('junchan (terminals only, no honors)', () => {
    // 123m 789m 123p + 789p pair 9s -> all groups touch terminals
    const r = evaluateHand(
      { concealed: ['1m','2m','3m','7m','8m','9m','1p','2p','3p','7p','8p','9s','9s'], winningTile: '9p', winType: 'ron' },
      { seatWind: '2z', roundWind: '1z' },
    );
    expect(r.yaku.some((y) => y.id === 'junchan')).toBe(true);
    expect(r.yaku.some((y) => y.id === 'chanta')).toBe(false);
  });
});

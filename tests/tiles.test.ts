import { describe, expect, it } from 'vitest';
import {
  ALL_TILE_CODES,
  ALL_TILE_CODES_WITH_BACK,
  type FaceTileCode,
  TILE_ASSET_MAP,
  type TileCode,
  extractAllTiles,
  handTileCount,
  isDragon,
  isHonor,
  isRedFive,
  isSimple,
  isTerminal,
  isTileCode,
  isWind,
  nextDoraTile,
  normalizeTile,
  parseTileDsl,
  sortTiles,
  tileNumber,
  tileSuit,
  toCompactNotation,
} from '../src/tiles/index.js';

describe('tile codes', () => {
  it('has 37 distinct face tiles plus the back', () => {
    expect(ALL_TILE_CODES).toHaveLength(37);
    expect(new Set(ALL_TILE_CODES).size).toBe(37);
    expect(ALL_TILE_CODES_WITH_BACK).toHaveLength(38);
    expect(ALL_TILE_CODES).not.toContain('b');
    for (const s of ['m', 'p', 's']) {
      for (let n = 0; n <= 9; n++) expect(ALL_TILE_CODES).toContain(`${n}${s}`);
    }
    for (let n = 1; n <= 7; n++) expect(ALL_TILE_CODES).toContain(`${n}z`);
  });

  it('maps every face tile to its exact asset filename', () => {
    expect(Object.keys(TILE_ASSET_MAP).sort()).toEqual([...ALL_TILE_CODES].sort());
    expect(TILE_ASSET_MAP['1m']).toBe('Man1.svg');
    expect(TILE_ASSET_MAP['0m']).toBe('Man5-Dora.svg');
    expect(TILE_ASSET_MAP['1p']).toBe('Pin1.svg');
    expect(TILE_ASSET_MAP['0p']).toBe('Pin5-Dora.svg');
    expect(TILE_ASSET_MAP['1s']).toBe('Sou1.svg');
    expect(TILE_ASSET_MAP['0s']).toBe('Sou5-Dora.svg');
    expect(TILE_ASSET_MAP['1z']).toBe('Ton.svg');
    expect(TILE_ASSET_MAP['2z']).toBe('Nan.svg');
    expect(TILE_ASSET_MAP['3z']).toBe('Shaa.svg');
    expect(TILE_ASSET_MAP['4z']).toBe('Pei.svg');
    expect(TILE_ASSET_MAP['5z']).toBe('Haku.svg');
    expect(TILE_ASSET_MAP['6z']).toBe('Hatsu.svg');
    expect(TILE_ASSET_MAP['7z']).toBe('Chun.svg');
    expect(new Set(Object.values(TILE_ASSET_MAP)).size).toBe(37);
  });

  it('validates codes', () => {
    for (const c of ALL_TILE_CODES_WITH_BACK) expect(isTileCode(c)).toBe(true);
    for (const bad of ['0z', '8z', '9z', '10m', 'x', '', 'B', '5', 'm']) expect(isTileCode(bad)).toBe(false);
  });

  it('classifies every tile consistently', () => {
    for (const c of ALL_TILE_CODES_WITH_BACK) {
      const suit = tileSuit(c);
      const n = tileNumber(c);
      if (c === 'b') {
        expect(suit).toBe('b');
        expect(n).toBe(0);
        expect([isTerminal(c), isHonor(c), isSimple(c), isWind(c), isDragon(c), isRedFive(c)]).toEqual([false, false, false, false, false, false]);
        continue;
      }
      expect(suit).toBe(c[1]);
      if (suit === 'z') {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(7);
        expect(isHonor(c)).toBe(true);
        expect(isWind(c)).toBe(n <= 4);
        expect(isDragon(c)).toBe(n >= 5);
        expect(isSimple(c) || isTerminal(c)).toBe(false);
      } else {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(9);
        expect(isHonor(c)).toBe(false);
        expect(isTerminal(c)).toBe(n === 1 || n === 9);
        expect(isSimple(c)).toBe(n >= 2 && n <= 8);
      }
    }
  });

  it('handles red fives', () => {
    for (const s of ['m', 'p', 's'] as const) {
      const red = `0${s}` as TileCode;
      expect(isRedFive(red)).toBe(true);
      expect(isRedFive(`5${s}` as TileCode)).toBe(false);
      expect(normalizeTile(red)).toBe(`5${s}`);
      expect(tileNumber(red)).toBe(5);
      expect(isSimple(red)).toBe(true);
    }
    expect(normalizeTile('7z')).toBe('7z');
    expect(normalizeTile('b')).toBe('b');
  });
});

describe('nextDoraTile', () => {
  it('wraps every numbered suit 9 -> 1', () => {
    for (const s of ['m', 'p', 's']) {
      for (let n = 1; n <= 9; n++) {
        expect(nextDoraTile(`${n}${s}` as FaceTileCode)).toBe(`${n === 9 ? 1 : n + 1}${s}`);
      }
    }
  });
  it('treats red fives like fives', () => {
    expect(nextDoraTile('0m')).toBe('6m');
    expect(nextDoraTile('0p')).toBe('6p');
    expect(nextDoraTile('0s')).toBe('6s');
  });
  it('cycles winds E -> S -> W -> N -> E', () => {
    expect(nextDoraTile('1z')).toBe('2z');
    expect(nextDoraTile('2z')).toBe('3z');
    expect(nextDoraTile('3z')).toBe('4z');
    expect(nextDoraTile('4z')).toBe('1z');
  });
  it('cycles dragons White -> Green -> Red -> White', () => {
    expect(nextDoraTile('5z')).toBe('6z');
    expect(nextDoraTile('6z')).toBe('7z');
    expect(nextDoraTile('7z')).toBe('5z');
  });
  it('rejects the back', () => {
    expect(() => nextDoraTile('b' as FaceTileCode)).toThrow();
  });
});

describe('sortTiles', () => {
  it('sorts Man -> Pin -> Sou -> Honors with red fives next to fives', () => {
    const input: TileCode[] = ['7z', '1s', '5m', '9p', '0m', '1z', '3m', '0p', '5p', 'b', '4p', '2s'];
    expect(sortTiles(input)).toEqual(['3m', '0m', '5m', '4p', '0p', '5p', '9p', '1s', '2s', '1z', '7z', 'b']);
    expect(input[0]).toBe('7z'); // not mutated
  });
  it('is idempotent on the canonical list', () => {
    expect(sortTiles([...ALL_TILE_CODES].reverse())).toEqual([...ALL_TILE_CODES]);
  });
  it('round-trips compact notation', () => {
    expect(toCompactNotation(['1z', '3m', '1m', '2m', '0p'])).toBe('123m0p1z');
  });
});

describe('parseTileDsl: standing tiles', () => {
  const codes = (dsl: string) => parseTileDsl(dsl).standing.map((t) => t.tile);

  it('parses compact and space-separated notation', () => {
    expect(codes('123m 450p 789s 11z')).toEqual(['1m', '2m', '3m', '4p', '5p', '0p', '7s', '8s', '9s', '1z', '1z']);
    expect(codes('1m 2m 3m')).toEqual(['1m', '2m', '3m']);
    expect(codes('123m456p')).toEqual(['1m', '2m', '3m', '4p', '5p', '6p']);
    expect(codes('bb 5p bb')).toEqual(['b', 'b', '5p', 'b', 'b']);
  });

  it('parses 4+1, 7+1, 10+1 and 13+1 hands', () => {
    const four = parseTileDsl('123m 5p + tsumo(5p)');
    expect(four.standing).toHaveLength(4);
    expect(four.drawn).toEqual({ tile: '5p', kind: 'tsumo' });
    expect(parseTileDsl('123m 456p 9s + draw(9s)').standing).toHaveLength(7);
    expect(parseTileDsl('123m 456p 789s 1z + win(1z)').standing).toHaveLength(10);
    const thirteen = parseTileDsl('123m 406p 789s 111z 2z + ron(2z)');
    expect(thirteen.standing).toHaveLength(13);
    expect(handTileCount(thirteen)).toBe(13);
    expect(thirteen.drawn).toEqual({ tile: '2z', kind: 'ron' });
  });

  it('supports red fives', () => {
    expect(codes('0m0p0s')).toEqual(['0m', '0p', '0s']);
  });

  it('supports * (highlight) and ~ (rotated) modifiers', () => {
    const hand = parseTileDsl('12*3m 5p* 6p~ 7p*~');
    const flags = hand.standing.map((t) => [t.tile, t.highlighted, t.rotated]);
    expect(flags).toEqual([
      ['1m', false, false],
      ['2m', true, false],
      ['3m', false, false],
      ['5p', true, false],
      ['6p', false, true],
      ['7p', true, true],
    ]);
  });

  it('parses all drawn-tile kinds and a bare drawn tile', () => {
    for (const kind of ['win', 'tsumo', 'ron', 'draw'] as const) {
      expect(parseTileDsl(`11m + ${kind}(5p)`).drawn).toEqual({ tile: '5p', kind });
    }
    expect(parseTileDsl('11m + 0s').drawn).toEqual({ tile: '0s', kind: 'draw' });
    expect(parseTileDsl('11m + win(5p*)').drawn).toEqual({ tile: '5p', kind: 'win', highlighted: true });
  });
});

describe('parseTileDsl: melds', () => {
  const meld = (dsl: string) => {
    const m = parseTileDsl(`11z | ${dsl}`).melds[0];
    if (!m) throw new Error('no meld');
    return m;
  };
  const shape = (dsl: string) => meld(dsl).tiles.map((t) => (t.rotated ? `${t.tile}~` : t.tile));

  it('parses chi / chii with the first tile rotated', () => {
    expect(shape('chi(234m)')).toEqual(['2m~', '3m', '4m']);
    expect(shape('chii(234m)')).toEqual(['2m~', '3m', '4m']);
    expect(shape('chii(324m,left)')).toEqual(['3m~', '2m', '4m']);
    expect(shape('chi(406p)')).toEqual(['4p~', '0p', '6p']);
    expect(meld('chi(234m)').calledFrom).toBe('left');
  });

  it('parses pon with left / across / right', () => {
    expect(shape('pon(6z)')).toEqual(['6z~', '6z', '6z']);
    expect(shape('pon(6z,left)')).toEqual(['6z~', '6z', '6z']);
    expect(shape('pon(6z,across)')).toEqual(['6z', '6z~', '6z']);
    expect(shape('pon(6z,right)')).toEqual(['6z', '6z', '6z~']);
    expect(shape('pon(055p,across)')).toEqual(['0p', '5p~', '5p']);
    expect(meld('pon(6z,right)').calledFrom).toBe('right');
  });

  it('parses closed and open kans', () => {
    expect(meld('kan(1z,closed)').tiles.map((t) => t.tile)).toEqual(['b', '1z', '1z', 'b']);
    expect(meld('kan(1z,closed)').closed).toBe(true);
    expect(meld('kan(0555m,closed)').tiles.map((t) => t.tile)).toEqual(['b', '0m', '5m', 'b']);
    expect(meld('kan(0555m,closed)').faceTiles).toEqual(['0m', '5m', '5m', '5m']);
    expect(shape('kan(1z)')).toEqual(['1z~', '1z', '1z', '1z']);
    expect(shape('kan(1z,left)')).toEqual(['1z~', '1z', '1z', '1z']);
    expect(shape('kan(1z,across)')).toEqual(['1z', '1z~', '1z', '1z']);
    expect(shape('kan(1z,right)')).toEqual(['1z', '1z', '1z', '1z~']);
  });

  it('parses kakan with a stacked rotated tile', () => {
    for (const [dir, idx] of [['left', 0], ['across', 1], ['right', 2]] as const) {
      const m = meld(`kakan(1z,${dir})`);
      expect(m.kind).toBe('kakan');
      expect(m.tiles).toHaveLength(3);
      m.tiles.forEach((t, i) => {
        expect(t.rotated).toBe(i === idx);
        expect(t.stacked).toBe(i === idx ? '1z' : undefined);
      });
      expect(m.faceTiles).toHaveLength(4);
    }
  });

  it('parses kita (with and without argument) and multiple melds', () => {
    const hand = parseTileDsl('123m 44p + tsumo(4p) | pon(7z,across) chi(406p) | kita(4z), kita');
    expect(hand.melds.map((m) => m.kind)).toEqual(['pon', 'chi', 'kita', 'kita']);
    expect(hand.melds[2]?.tiles).toEqual([{ tile: '4z', rotated: false }]);
    expect(handTileCount(hand)).toBe(5 + 6);
  });

  it('extractAllTiles returns every known face tile (no backs)', () => {
    const hand = parseTileDsl('bb 12m + ron(3m) | kan(0555m,closed) kakan(6z,right) kita');
    const all = extractAllTiles(hand);
    expect(all).not.toContain('b');
    expect(all).toEqual(['1m', '2m', '3m', '0m', '5m', '5m', '5m', '6z', '6z', '6z', '6z', '4z']);
  });
});

describe('parseTileDsl: errors', () => {
  const cases: Array<[string, RegExp]> = [
    ['', /empty/],
    ['123', /missing a suit/],
    ['8z', /unknown tile code "8z"/],
    ['0z', /unknown tile code "0z"/],
    ['12x', /unexpected character "x"/],
    ['m', /no tile numbers/],
    ['* 1m', /must follow a tile/],
    ['11m + ', /must be followed by a drawn tile/],
    ['11m + foo(5p)', /unknown drawn-tile clause/],
    ['11m + win(56p)', /exactly one tile/],
    ['11m + 1m + 2m', /only one drawn/],
    ['11m |', /at least one meld/],
    ['11m | pong(1z)', /unknown meld "pong"/],
    ['11m | pon(1z,behind)', /unknown direction/],
    ['11m | pon(123m)', /same tile/],
    ['11m | pon(11z)', /needs 1 or 3 tiles/],
    ['11m | chi(135m)', /sequence/],
    ['11m | chi(123z)', /numbered tiles/],
    ['11m | chi(12m)', /exactly 3 tiles/],
    ['11m | chi(123m,right)', /only be called from the left/],
    ['11m | kita(1z)', /North/],
    ['11m | pon', /needs tiles in parentheses/],
    ['11m | pon(b)', /face-down/],
    ['11m | pon(1z', /unbalanced/],
    ['11m)', /unbalanced/],
  ];
  for (const [dsl, re] of cases) {
    it(`rejects ${JSON.stringify(dsl)}`, () => {
      expect(() => parseTileDsl(dsl)).toThrow(re);
    });
  }
});

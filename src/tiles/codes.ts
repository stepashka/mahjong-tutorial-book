/**
 * Riichi tile codes, constants and pure helpers.
 *
 * PORTABILITY: this module must stay 100% browser-compatible (no Node imports).
 */

export type NumberedSuit = 'm' | 'p' | 's';
export type Suit = NumberedSuit | 'z';
export type TileSuit = Suit | 'b';

export type ManCode = '1m' | '2m' | '3m' | '4m' | '5m' | '6m' | '7m' | '8m' | '9m' | '0m';
export type PinCode = '1p' | '2p' | '3p' | '4p' | '5p' | '6p' | '7p' | '8p' | '9p' | '0p';
export type SouCode = '1s' | '2s' | '3s' | '4s' | '5s' | '6s' | '7s' | '8s' | '9s' | '0s';
export type HonorCode = '1z' | '2z' | '3z' | '4z' | '5z' | '6z' | '7z';
export type WindCode = '1z' | '2z' | '3z' | '4z';
export type DragonCode = '5z' | '6z' | '7z';
export type RedFiveCode = '0m' | '0p' | '0s';

/** Every face tile (37 distinct codes). */
export type FaceTileCode = ManCode | PinCode | SouCode | HonorCode;
/** Face tiles plus `'b'` (face-down back). */
export type TileCode = FaceTileCode | 'b';

export const TILE_BACK = 'b' as const;

export const MAN_CODES: readonly ManCode[] = ['1m', '2m', '3m', '4m', '0m', '5m', '6m', '7m', '8m', '9m'];
export const PIN_CODES: readonly PinCode[] = ['1p', '2p', '3p', '4p', '0p', '5p', '6p', '7p', '8p', '9p'];
export const SOU_CODES: readonly SouCode[] = ['1s', '2s', '3s', '4s', '0s', '5s', '6s', '7s', '8s', '9s'];
export const WIND_CODES: readonly WindCode[] = ['1z', '2z', '3z', '4z'];
export const DRAGON_CODES: readonly DragonCode[] = ['5z', '6z', '7z'];
export const HONOR_CODES: readonly HonorCode[] = [...WIND_CODES, ...DRAGON_CODES];
export const RED_FIVE_CODES: readonly RedFiveCode[] = ['0m', '0p', '0s'];

/** All 37 distinct face tiles in canonical (sorted) order. */
export const ALL_TILE_CODES: readonly FaceTileCode[] = [
  ...MAN_CODES,
  ...PIN_CODES,
  ...SOU_CODES,
  ...HONOR_CODES,
];

/** Every code accepted by the DSL: 37 face tiles + `'b'`. */
export const ALL_TILE_CODES_WITH_BACK: readonly TileCode[] = [...ALL_TILE_CODES, TILE_BACK];

/** Exact filenames of the source artwork in `assets/tiles-raw/`. */
export const TILE_ASSET_MAP: Record<FaceTileCode, string> = {
  '1m': 'Man1.svg',
  '2m': 'Man2.svg',
  '3m': 'Man3.svg',
  '4m': 'Man4.svg',
  '5m': 'Man5.svg',
  '0m': 'Man5-Dora.svg',
  '6m': 'Man6.svg',
  '7m': 'Man7.svg',
  '8m': 'Man8.svg',
  '9m': 'Man9.svg',
  '1p': 'Pin1.svg',
  '2p': 'Pin2.svg',
  '3p': 'Pin3.svg',
  '4p': 'Pin4.svg',
  '5p': 'Pin5.svg',
  '0p': 'Pin5-Dora.svg',
  '6p': 'Pin6.svg',
  '7p': 'Pin7.svg',
  '8p': 'Pin8.svg',
  '9p': 'Pin9.svg',
  '1s': 'Sou1.svg',
  '2s': 'Sou2.svg',
  '3s': 'Sou3.svg',
  '4s': 'Sou4.svg',
  '5s': 'Sou5.svg',
  '0s': 'Sou5-Dora.svg',
  '6s': 'Sou6.svg',
  '7s': 'Sou7.svg',
  '8s': 'Sou8.svg',
  '9s': 'Sou9.svg',
  '1z': 'Ton.svg',
  '2z': 'Nan.svg',
  '3z': 'Shaa.svg',
  '4z': 'Pei.svg',
  '5z': 'Haku.svg',
  '6z': 'Hatsu.svg',
  '7z': 'Chun.svg',
};

/** Short romaji names, handy for alt text and debugging (not localized prose). */
export const TILE_ROMAJI: Record<FaceTileCode, string> = {
  '1m': '1-man', '2m': '2-man', '3m': '3-man', '4m': '4-man', '5m': '5-man', '0m': 'red 5-man',
  '6m': '6-man', '7m': '7-man', '8m': '8-man', '9m': '9-man',
  '1p': '1-pin', '2p': '2-pin', '3p': '3-pin', '4p': '4-pin', '5p': '5-pin', '0p': 'red 5-pin',
  '6p': '6-pin', '7p': '7-pin', '8p': '8-pin', '9p': '9-pin',
  '1s': '1-sou', '2s': '2-sou', '3s': '3-sou', '4s': '4-sou', '5s': '5-sou', '0s': 'red 5-sou',
  '6s': '6-sou', '7s': '7-sou', '8s': '8-sou', '9s': '9-sou',
  '1z': 'Ton (East)', '2z': 'Nan (South)', '3z': 'Shaa (West)', '4z': 'Pei (North)',
  '5z': 'Haku (White)', '6z': 'Hatsu (Green)', '7z': 'Chun (Red)',
};

const TILE_SET: ReadonlySet<string> = new Set<string>(ALL_TILE_CODES_WITH_BACK);
const FACE_SET: ReadonlySet<string> = new Set<string>(ALL_TILE_CODES);

export function isTileCode(value: unknown): value is TileCode {
  return typeof value === 'string' && TILE_SET.has(value);
}

export function isFaceTile(value: unknown): value is FaceTileCode {
  return typeof value === 'string' && FACE_SET.has(value);
}

export function assertTileCode(value: string): TileCode {
  if (!isTileCode(value)) {
    throw new Error(`Unknown tile code "${value}". Expected one of 1-9/0 + m|p|s, 1-7z, or "b".`);
  }
  return value;
}

export function isRedFive(code: TileCode): code is RedFiveCode {
  return code === '0m' || code === '0p' || code === '0s';
}

export function tileSuit(code: TileCode): TileSuit {
  if (code === 'b') return 'b';
  return code[1] as Suit;
}

/** `5` for red fives, `1..9` for numbered tiles, `1..7` for honors, `0` for the back. */
export function tileNumber(code: TileCode): number {
  if (code === 'b') return 0;
  const n = Number(code[0]);
  return n === 0 ? 5 : n;
}

/** Converts red fives to their plain counterparts (`0m` -> `5m`). */
export function normalizeTile(code: FaceTileCode): FaceTileCode;
export function normalizeTile(code: TileCode): TileCode;
export function normalizeTile(code: TileCode): TileCode {
  if (isRedFive(code)) return `5${code[1]}` as TileCode;
  return code;
}

export function isNumbered(code: TileCode): boolean {
  const s = tileSuit(code);
  return s === 'm' || s === 'p' || s === 's';
}

export function isHonor(code: TileCode): code is HonorCode {
  return tileSuit(code) === 'z';
}

export function isTerminal(code: TileCode): boolean {
  return isNumbered(code) && (tileNumber(code) === 1 || tileNumber(code) === 9);
}

/** Terminal or honor (yaochuuhai). */
export function isTerminalOrHonor(code: TileCode): boolean {
  return isTerminal(code) || isHonor(code);
}

/** Numbered 2..8 (red fives included). */
export function isSimple(code: TileCode): boolean {
  if (!isNumbered(code)) return false;
  const n = tileNumber(code);
  return n >= 2 && n <= 8;
}

export function isWind(code: TileCode): code is WindCode {
  return code === '1z' || code === '2z' || code === '3z' || code === '4z';
}

export function isDragon(code: TileCode): code is DragonCode {
  return code === '5z' || code === '6z' || code === '7z';
}

/** Same physical tile kind, ignoring red-five status. */
export function sameTileKind(a: TileCode, b: TileCode): boolean {
  return normalizeTile(a) === normalizeTile(b);
}

/**
 * The actual Dora tile for a given indicator, with authentic wrap-around:
 * numbers 9 -> 1, winds E -> S -> W -> N -> E, dragons White -> Green -> Red -> White.
 * Red-five indicators behave like plain fives (`0m` -> `6m`).
 */
export function nextDoraTile(indicator: FaceTileCode): FaceTileCode {
  if (!isFaceTile(indicator)) {
    throw new Error(`nextDoraTile: "${String(indicator)}" is not a face tile code.`);
  }
  const suit = tileSuit(indicator);
  const n = tileNumber(indicator);
  if (suit === 'z') {
    if (n <= 4) return `${(n % 4) + 1}z` as FaceTileCode;
    return `${n === 7 ? 5 : n + 1}z` as FaceTileCode;
  }
  return `${(n % 9) + 1}${suit}` as FaceTileCode;
}

const SUIT_ORDER: Record<TileSuit, number> = { m: 0, p: 1, s: 2, z: 3, b: 4 };

/** Numeric sort key: suit, then number, red five placed directly before its plain fives. */
export function tileSortKey(code: TileCode): number {
  const suit = tileSuit(code);
  return SUIT_ORDER[suit] * 100 + tileNumber(code) * 2 + (isRedFive(code) ? 0 : 1);
}

/** Canonical Riichi hand order: Man -> Pin -> Sou -> Honors (-> backs). Returns a new array. */
export function sortTiles<T extends TileCode>(tiles: readonly T[]): T[] {
  return tiles
    .map((tile, index) => ({ tile, index }))
    .sort((a, b) => tileSortKey(a.tile) - tileSortKey(b.tile) || a.index - b.index)
    .map((entry) => entry.tile);
}

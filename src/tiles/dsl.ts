/**
 * Compact tile DSL (Tenhou-style) for hands used throughout the book.
 *
 * Grammar (whitespace is free between tokens):
 *
 *   hand      := standing? ( '+' drawn | '|' melds )*
 *   standing  := groups like `123m 450p 789s 11z`, `1m 2m 3m`, `bb 5p bb`
 *                modifiers after a digit/tile: `*` highlighted, `~` rotated sideways
 *   drawn     := win(5p) | tsumo(5p) | ron(5p) | draw(5p) | 5p
 *   melds     := meld ( [ ,|] meld )*
 *   meld      := chi(234m[,left]) | chii(...) | pon(6z[,left|across|right])
 *              | kan(1z,closed) | kan(1z[,left|across|right])
 *              | kakan(1z[,left|across|right]) | kita[(4z)]
 *
 * PORTABILITY: this module must stay 100% browser-compatible (no Node imports).
 */

import {
  type FaceTileCode,
  type TileCode,
  isFaceTile,
  isNumbered,
  normalizeTile,
  sortTiles,
  tileNumber,
  tileSuit,
} from './codes.js';

export type DrawnKind = 'win' | 'tsumo' | 'ron' | 'draw';
export type CallDirection = 'left' | 'across' | 'right';
export type MeldKind = 'chi' | 'pon' | 'kan' | 'kakan' | 'kita';

export interface HandTile {
  tile: TileCode;
  highlighted: boolean;
  rotated: boolean;
}

export interface DrawnTile {
  tile: TileCode;
  kind: DrawnKind;
  highlighted?: boolean;
}

export interface MeldTile {
  tile: TileCode;
  /** Laid sideways (the called tile). */
  rotated: boolean;
  /** Kakan only: the added tile stacked on top of this rotated tile. */
  stacked?: TileCode;
}

export interface Meld {
  kind: MeldKind;
  /** Display order, left to right as laid on the table. */
  tiles: MeldTile[];
  /** Every physical tile in the meld (incl. tiles hidden face-down in a closed kan). */
  faceTiles: FaceTileCode[];
  calledFrom?: CallDirection;
  closed: boolean;
  /** Original DSL fragment, e.g. `pon(6z,across)`. */
  source: string;
}

export interface ParsedHand {
  standing: HandTile[];
  drawn?: DrawnTile;
  melds: Meld[];
}

export class TileDslError extends Error {
  constructor(message: string, readonly dsl: string) {
    super(`Tile DSL error: ${message} (in "${dsl}")`);
    this.name = 'TileDslError';
  }
}

const SUIT_LETTERS = new Set(['m', 'p', 's', 'z']);
const DIRECTIONS: readonly CallDirection[] = ['left', 'across', 'right'];

interface PendingDigit {
  digit: string;
  highlighted: boolean;
  rotated: boolean;
}

/** Parses a compact tile run (`123m450p`, `bb`, `12*3m`, `5p~`) into tiles with modifiers. */
function parseTileRun(text: string, dsl: string, allowModifiers: boolean): HandTile[] {
  const out: HandTile[] = [];
  let pending: PendingDigit[] = [];
  let lastFlushed: HandTile[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (/\s/.test(ch)) {
      if (pending.length > 0) {
        throw new TileDslError(`digits "${pending.map((p) => p.digit).join('')}" are missing a suit letter`, dsl);
      }
      lastFlushed = [];
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      pending.push({ digit: ch, highlighted: false, rotated: false });
      continue;
    }
    if (ch === '*' || ch === '~') {
      if (!allowModifiers) throw new TileDslError(`modifier "${ch}" is not allowed here`, dsl);
      const target = pending.length > 0 ? pending[pending.length - 1] : lastFlushed[lastFlushed.length - 1];
      if (!target) throw new TileDslError(`modifier "${ch}" must follow a tile`, dsl);
      if (ch === '*') target.highlighted = true;
      else target.rotated = true;
      continue;
    }
    const lower = ch.toLowerCase();
    if (lower === 'b') {
      if (pending.length > 0) {
        throw new TileDslError(`digits "${pending.map((p) => p.digit).join('')}" are missing a suit letter before "b"`, dsl);
      }
      const back: HandTile = { tile: 'b', highlighted: false, rotated: false };
      out.push(back);
      lastFlushed = [back];
      continue;
    }
    if (SUIT_LETTERS.has(lower)) {
      if (pending.length === 0) throw new TileDslError(`suit letter "${ch}" has no tile numbers before it`, dsl);
      const flushed: HandTile[] = [];
      for (const p of pending) {
        const code = `${p.digit}${lower}`;
        if (!isFaceTile(code)) throw new TileDslError(`unknown tile code "${code}"`, dsl);
        const tile: HandTile = { tile: code, highlighted: p.highlighted, rotated: p.rotated };
        out.push(tile);
        flushed.push(tile);
      }
      pending = [];
      lastFlushed = flushed;
      continue;
    }
    throw new TileDslError(`unexpected character "${ch}"`, dsl);
  }
  if (pending.length > 0) {
    throw new TileDslError(`digits "${pending.map((p) => p.digit).join('')}" are missing a suit letter`, dsl);
  }
  return out;
}

interface Segment {
  sep: '' | '+' | '|';
  text: string;
}

/** Splits on top-level `+` and `|` (separators inside parentheses are kept). */
function splitSegments(dsl: string): Segment[] {
  const segments: Segment[] = [];
  let depth = 0;
  let current = '';
  let sep: Segment['sep'] = '';
  for (const ch of dsl) {
    if (ch === '(') depth++;
    if (ch === ')') {
      depth--;
      if (depth < 0) throw new TileDslError('unbalanced ")"', dsl);
    }
    if (depth === 0 && (ch === '+' || ch === '|')) {
      segments.push({ sep, text: current });
      current = '';
      sep = ch;
      continue;
    }
    current += ch;
  }
  if (depth !== 0) throw new TileDslError('unbalanced "("', dsl);
  segments.push({ sep, text: current });
  return segments;
}

function parseFaceTiles(text: string, dsl: string, context: string): FaceTileCode[] {
  const tiles = parseTileRun(text, dsl, false).map((t) => t.tile);
  for (const t of tiles) {
    if (!isFaceTile(t)) throw new TileDslError(`${context} cannot contain face-down "b" tiles`, dsl);
  }
  return tiles as FaceTileCode[];
}

function parseDirection(arg: string | undefined, dsl: string, context: string): CallDirection {
  if (arg === undefined || arg === '') return 'left';
  const dir = arg.toLowerCase() as CallDirection;
  if (!DIRECTIONS.includes(dir)) {
    throw new TileDslError(`${context}: unknown direction "${arg}" (expected left, across or right)`, dsl);
  }
  return dir;
}

function expandSet(tiles: FaceTileCode[], count: number, dsl: string, context: string): FaceTileCode[] {
  const first = tiles[0];
  if (!first) throw new TileDslError(`${context} needs a tile`, dsl);
  const expanded = tiles.length === 1 ? Array.from({ length: count }, () => first) : tiles;
  if (expanded.length !== count) {
    throw new TileDslError(`${context} needs 1 or ${count} tiles, got ${tiles.length}`, dsl);
  }
  const kind = normalizeTile(first);
  if (!expanded.every((t) => normalizeTile(t) === kind)) {
    throw new TileDslError(`${context} tiles must all be the same tile`, dsl);
  }
  return expanded;
}

function at<T>(list: readonly T[], index: number): T {
  const v = list[index];
  if (v === undefined) throw new Error(`internal: index ${index} out of range`);
  return v;
}

function parseMeld(name: string, rawArgs: string | undefined, source: string, dsl: string): Meld {
  const kind = name.toLowerCase();
  const args = (rawArgs ?? '').split(',').map((a) => a.trim());
  const tileArg = args[0] ?? '';
  const extra = args.slice(1);
  if (extra.length > 1) throw new TileDslError(`${source}: too many arguments`, dsl);
  const opt = extra[0];

  switch (kind) {
    case 'chi':
    case 'chii': {
      const tiles = parseFaceTiles(tileArg, dsl, source);
      if (tiles.length !== 3) throw new TileDslError(`${source}: chi needs exactly 3 tiles`, dsl);
      const suit = tileSuit(at(tiles, 0));
      if (!tiles.every((t) => isNumbered(t) && tileSuit(t) === suit)) {
        throw new TileDslError(`${source}: chi tiles must be numbered tiles of one suit`, dsl);
      }
      const nums = tiles.map(tileNumber).sort((a, b) => a - b);
      if (at(nums, 1) !== at(nums, 0) + 1 || at(nums, 2) !== at(nums, 1) + 1) {
        throw new TileDslError(`${source}: chi tiles must form a sequence`, dsl);
      }
      const dir = parseDirection(opt, dsl, source);
      if (dir !== 'left') throw new TileDslError(`${source}: chi can only be called from the left`, dsl);
      return {
        kind: 'chi',
        tiles: tiles.map((tile, i) => ({ tile, rotated: i === 0 })),
        faceTiles: tiles,
        calledFrom: 'left',
        closed: false,
        source,
      };
    }
    case 'pon': {
      const tiles = expandSet(parseFaceTiles(tileArg, dsl, source), 3, dsl, source);
      const dir = parseDirection(opt, dsl, source);
      const rot = DIRECTIONS.indexOf(dir);
      return {
        kind: 'pon',
        tiles: tiles.map((tile, i) => ({ tile, rotated: i === rot })),
        faceTiles: tiles,
        calledFrom: dir,
        closed: false,
        source,
      };
    }
    case 'kan': {
      const tiles = expandSet(parseFaceTiles(tileArg, dsl, source), 4, dsl, source);
      if (opt?.toLowerCase() === 'closed') {
        return {
          kind: 'kan',
          tiles: [
            { tile: 'b', rotated: false },
            { tile: at(tiles, 0), rotated: false },
            { tile: at(tiles, 1), rotated: false },
            { tile: 'b', rotated: false },
          ],
          faceTiles: tiles,
          closed: true,
          source,
        };
      }
      const dir = parseDirection(opt, dsl, source);
      const rot = dir === 'left' ? 0 : dir === 'across' ? 1 : 3;
      return {
        kind: 'kan',
        tiles: tiles.map((tile, i) => ({ tile, rotated: i === rot })),
        faceTiles: tiles,
        calledFrom: dir,
        closed: false,
        source,
      };
    }
    case 'kakan':
    case 'shouminkan': {
      const tiles = expandSet(parseFaceTiles(tileArg, dsl, source), 4, dsl, source);
      const dir = parseDirection(opt, dsl, source);
      const rot = DIRECTIONS.indexOf(dir);
      const display: MeldTile[] = tiles.slice(0, 3).map((tile, i) => ({ tile, rotated: i === rot }));
      const rotatedTile = at(display, rot);
      rotatedTile.stacked = at(tiles, 3);
      return { kind: 'kakan', tiles: display, faceTiles: tiles, calledFrom: dir, closed: false, source };
    }
    case 'kita':
    case 'nukidora': {
      if (opt !== undefined) throw new TileDslError(`${source}: kita takes a single tile`, dsl);
      const tiles = tileArg === '' ? (['4z'] as FaceTileCode[]) : parseFaceTiles(tileArg, dsl, source);
      if (tiles.length !== 1 || tiles[0] !== '4z') {
        throw new TileDslError(`${source}: kita must be the North tile (4z)`, dsl);
      }
      return { kind: 'kita', tiles: [{ tile: '4z', rotated: false }], faceTiles: ['4z'], closed: false, source };
    }
    default:
      throw new TileDslError(`unknown meld "${name}" (expected chi, pon, kan, kakan or kita)`, dsl);
  }
}

function parseMelds(text: string, dsl: string): Meld[] {
  const melds: Meld[] = [];
  const re = /\s*([A-Za-z]+)\s*(?:\(([^()]*)\))?\s*,?/y;
  let pos = 0;
  const trimmedEnd = text.replace(/\s+$/, '').length;
  while (pos < trimmedEnd) {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m || m[0].length === 0) {
      throw new TileDslError(`cannot parse meld near "${text.slice(pos).trim()}"`, dsl);
    }
    const name = m[1] ?? '';
    const args = m[2];
    if (args === undefined && !/^(kita|nukidora)$/i.test(name)) {
      throw new TileDslError(`meld "${name}" needs tiles in parentheses, e.g. ${name}(...)`, dsl);
    }
    const source = args === undefined ? name : `${name}(${args.trim()})`;
    melds.push(parseMeld(name, args, source, dsl));
    pos = re.lastIndex;
  }
  return melds;
}

function parseDrawn(text: string, dsl: string): DrawnTile {
  const trimmed = text.trim();
  if (trimmed === '') throw new TileDslError('"+" must be followed by a drawn tile, e.g. + tsumo(5p)', dsl);
  const m = /^([A-Za-z]+)\s*\(([^()]*)\)$/.exec(trimmed);
  let kind: DrawnKind = 'draw';
  let tileText = trimmed;
  if (m) {
    const k = (m[1] ?? '').toLowerCase();
    if (k !== 'win' && k !== 'tsumo' && k !== 'ron' && k !== 'draw') {
      throw new TileDslError(`unknown drawn-tile clause "${m[1]}" (expected win, tsumo, ron or draw)`, dsl);
    }
    kind = k;
    tileText = m[2] ?? '';
  }
  const tiles = parseTileRun(tileText, dsl, true);
  const first = tiles[0];
  if (tiles.length !== 1 || !first) {
    throw new TileDslError(`the drawn-tile clause needs exactly one tile, got ${tiles.length}`, dsl);
  }
  const drawn: DrawnTile = { tile: first.tile, kind };
  if (first.highlighted) drawn.highlighted = true;
  return drawn;
}

/** Parses a hand written in the book's tile DSL. Throws `TileDslError` with a descriptive message. */
export function parseTileDsl(dsl: string): ParsedHand {
  if (typeof dsl !== 'string') throw new TileDslError('input must be a string', String(dsl));
  const segments = splitSegments(dsl);
  const hand: ParsedHand = { standing: [], melds: [] };
  for (const seg of segments) {
    if (seg.sep === '') {
      hand.standing = parseTileRun(seg.text, dsl, true);
    } else if (seg.sep === '+') {
      if (hand.drawn) throw new TileDslError('only one drawn/winning tile is allowed', dsl);
      hand.drawn = parseDrawn(seg.text, dsl);
    } else {
      if (seg.text.trim() === '') throw new TileDslError('"|" must be followed by at least one meld', dsl);
      hand.melds.push(...parseMelds(seg.text, dsl));
    }
  }
  if (hand.standing.length === 0 && !hand.drawn && hand.melds.length === 0) {
    throw new TileDslError('hand is empty', dsl);
  }
  return hand;
}

/** All known face tiles in the hand (standing, drawn, melds incl. hidden closed-kan tiles); `'b'` excluded. */
export function extractAllTiles(parsed: ParsedHand): FaceTileCode[] {
  const out: FaceTileCode[] = [];
  for (const t of parsed.standing) if (isFaceTile(t.tile)) out.push(t.tile);
  if (parsed.drawn && isFaceTile(parsed.drawn.tile)) out.push(parsed.drawn.tile);
  for (const meld of parsed.melds) out.push(...meld.faceTiles);
  return out;
}

/** Number of tiles the hand counts as (kans count as 3, kita as 0), excluding the drawn tile. */
export function handTileCount(parsed: ParsedHand): number {
  let n = parsed.standing.length;
  for (const m of parsed.melds) if (m.kind !== 'kita') n += 3;
  return n;
}

/** Serializes standing tiles back to compact sorted notation, e.g. `123m456p11z`. */
export function toCompactNotation(tiles: readonly TileCode[]): string {
  let out = '';
  let run = '';
  let runSuit = '';
  for (const t of sortTiles(tiles)) {
    const suit = tileSuit(t);
    if (suit === 'b') {
      if (run) out += run + runSuit;
      run = '';
      runSuit = '';
      out += 'b';
      continue;
    }
    if (suit !== runSuit && run) {
      out += run + runSuit;
      run = '';
    }
    runSuit = suit;
    run += t[0];
  }
  if (run) out += run + runSuit;
  return out;
}

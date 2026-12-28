/**
 * Hand input normalization (DSL string / ParsedHand / RulesHand / tile list -> HandModel).
 *
 * PORTABILITY: browser-safe, no Node imports.
 */

import { type FaceTileCode, type ParsedHand, isFaceTile, isNumbered, normalizeTile, parseTileDsl, tileNumber, tileSuit } from '../tiles/index.js';
import type { HandInput, HandModel, RulesHand, RulesMeld } from './types.js';

export class RulesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RulesError';
  }
}

function isParsedHand(x: unknown): x is ParsedHand {
  return typeof x === 'object' && x !== null && !Array.isArray(x) && 'standing' in x;
}

/** Throws a RulesError if the meld is not a legal chi/pon/kan shape. */
export function assertMeldShape(meld: RulesMeld): void {
  const tiles = meld.tiles;
  for (const t of tiles) if (!isFaceTile(t)) throw new RulesError(`Meld contains an invalid tile "${String(t)}"`);
  const label = `${meld.kind}(${tiles.join('')})`;
  if (meld.kind === 'chi') {
    if (tiles.length !== 3) throw new RulesError(`${label}: chi needs exactly 3 tiles`);
    const suit = tileSuit(tiles[0] as FaceTileCode);
    if (!tiles.every((t) => isNumbered(t) && tileSuit(t) === suit)) {
      throw new RulesError(`${label}: chi tiles must be numbered tiles of one suit`);
    }
    const nums = tiles.map(tileNumber).sort((a, b) => a - b);
    if (nums[1] !== (nums[0] ?? 0) + 1 || nums[2] !== (nums[1] ?? 0) + 1) {
      throw new RulesError(`${label}: chi tiles must form a sequence`);
    }
    return;
  }
  const expected = meld.kind === 'pon' ? 3 : 4;
  if (tiles.length !== expected) throw new RulesError(`${label}: ${meld.kind} needs exactly ${expected} tiles`);
  const kind = normalizeTile(tiles[0] as FaceTileCode);
  if (!tiles.every((t) => normalizeTile(t) === kind)) throw new RulesError(`${label}: tiles must all be the same kind`);
}

export function fromParsedHand(parsed: ParsedHand): HandModel {
  const concealed: FaceTileCode[] = [];
  for (const t of parsed.standing) {
    if (!isFaceTile(t.tile)) throw new RulesError('Face-down "b" tiles cannot be evaluated by the rules engine');
    concealed.push(t.tile);
  }
  const model: HandModel = { concealed, melds: [], kita: 0 };
  if (parsed.drawn) {
    if (!isFaceTile(parsed.drawn.tile)) throw new RulesError('The winning tile cannot be face-down');
    model.winningTile = parsed.drawn.tile;
    if (parsed.drawn.kind === 'tsumo' || parsed.drawn.kind === 'ron') model.winType = parsed.drawn.kind;
  }
  for (const m of parsed.melds) {
    if (m.kind === 'kita') {
      model.kita++;
      continue;
    }
    const meld: RulesMeld = { kind: m.kind, tiles: [...m.faceTiles] };
    if (m.kind === 'kan') meld.closed = m.closed;
    model.melds.push(meld);
  }
  return model;
}

/** Normalizes any supported hand input into a {@link HandModel}. Throws RulesError / TileDslError. */
export function toHandModel(input: HandInput): HandModel {
  if (typeof input === 'string') return fromParsedHand(parseTileDsl(input));
  if (Array.isArray(input)) {
    const tiles = input as readonly FaceTileCode[];
    for (const t of tiles) if (!isFaceTile(t)) throw new RulesError(`Invalid tile "${String(t)}"`);
    return { concealed: [...tiles], melds: [], kita: 0 };
  }
  if (isParsedHand(input)) return fromParsedHand(input);
  const h = input as RulesHand;
  if (!Array.isArray(h.concealed)) throw new RulesError('Hand object needs a "concealed" tile array');
  for (const t of h.concealed) if (!isFaceTile(t)) throw new RulesError(`Invalid tile "${String(t)}"`);
  if (h.winningTile !== undefined && !isFaceTile(h.winningTile)) {
    throw new RulesError(`Invalid winning tile "${String(h.winningTile)}"`);
  }
  const melds = (h.melds ?? []).map((m) => ({ ...m, tiles: [...m.tiles] }));
  for (const m of melds) assertMeldShape(m);
  const model: HandModel = { concealed: [...h.concealed], melds, kita: h.kita ?? 0 };
  if (h.winningTile !== undefined) model.winningTile = h.winningTile;
  if (h.winType !== undefined) model.winType = h.winType;
  return model;
}

/** Every physical tile of the hand (concealed + winning + meld tiles), red fives preserved, kita excluded. */
export function handTilesRaw(hand: HandModel): FaceTileCode[] {
  const out = [...hand.concealed];
  if (hand.winningTile) out.push(hand.winningTile);
  for (const m of hand.melds) out.push(...m.tiles);
  return out;
}

/** Hand-shape size: concealed + winning tile + 3 per meld (kans count as 3, kita excluded). */
export function effectiveSize(hand: HandModel): number {
  return hand.concealed.length + (hand.winningTile ? 1 : 0) + 3 * hand.melds.length;
}

export function isClosedHand(hand: HandModel): boolean {
  return hand.melds.every((m) => m.kind === 'kan' && m.closed === true);
}

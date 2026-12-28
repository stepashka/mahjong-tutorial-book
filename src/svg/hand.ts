/**
 * `renderHandSvg`: a Riichi hand (standing tiles, drawn tile, called melds, kita) with
 * optional captions and labelled brackets (Sequence / Triplet / Pair ...).
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import { type ParsedHand, type TileCode, normalizeTile, parseTileDsl } from '../tiles/index.js';
import type { TileFaceMap } from './faces.js';
import { BRACKET_COLORS, PALETTE } from './palette.js';
import { drawTile, highlightOutset, tileFootprint, tileGeometry, tileLabel } from './tile.js';
import { Bounds, arrowHead, el, estimateTextWidth, fitFontSize, num, svgDocument, textEl } from './util.js';

export interface HandBracket {
  /** Index into the standing tiles (inclusive). */
  startIndex: number;
  /** Index into the standing tiles (inclusive). */
  endIndex: number;
  label: string;
  color?: string;
}

export interface HandSvgOptions {
  tileWidth?: number;
  /** Map tile code -> short helper label shown under matching tiles (exact code first, then normalized). */
  captions?: Partial<Record<string, string>>;
  /** Defaults to `true` when `captions` is given. */
  showCaptions?: boolean;
  /** Label over the drawn/winning tile, e.g. "Tsumo" / "Ron" / "Win". */
  drawnLabel?: string;
  /** Gold halo on the drawn tile. Defaults to true for win/tsumo/ron. */
  highlightDrawn?: boolean;
  brackets?: readonly HandBracket[];
  label?: string;
}

interface Placed {
  tile: TileCode;
  x: number;
  width: number;
}

function captionFor(captions: HandSvgOptions['captions'], tile: TileCode): string | undefined {
  if (!captions || tile === 'b') return undefined;
  return captions[tile] ?? captions[normalizeTile(tile)];
}

/** Renders a hand from DSL text or a `ParsedHand`. */
export function renderHandSvg(faces: TileFaceMap, handOrDsl: string | ParsedHand, options: HandSvgOptions = {}): string {
  const hand = typeof handOrDsl === 'string' ? parseTileDsl(handOrDsl) : handOrDsl;
  const tw = options.tileWidth ?? 44;
  const g = tileGeometry(tw);
  const halo = highlightOutset(tw);
  const gapStanding = tw * 0.05;
  const gapInMeld = tw * 0.04;
  const parts: string[] = [];
  const bounds = new Bounds();
  const placed: Placed[] = [];
  const standingPlaced: Placed[] = [];

  // Baseline = bottom edge of every upright/sideways tile (kakan stacks rise above it).
  const hasKakan = hand.melds.some((m) => m.kind === 'kakan');
  const uprightH = tileFootprint(tw).height;
  const stackedH = hasKakan ? 2 * tileFootprint(tw, true).height - g.depth * 0.4 : 0;
  const baseline = Math.max(uprightH, stackedH);

  const put = (tile: TileCode, x: number, opts: { rotated?: boolean; highlighted?: boolean; yOffset?: number }): Placed => {
    const fp = tileFootprint(tw, opts.rotated);
    const t = drawTile(faces, tile, x, baseline - fp.height - (opts.yOffset ?? 0), tw, opts);
    parts.push(t.markup);
    bounds.add(t.bounds.minX, t.bounds.minY, t.bounds.width, t.bounds.height);
    return { tile, x, width: fp.width };
  };

  let x = 0;
  hand.standing.forEach((t, i) => {
    if (i > 0) x += gapStanding;
    const p = put(t.tile, x, { rotated: t.rotated, highlighted: t.highlighted });
    placed.push(p);
    standingPlaced.push(p);
    x += p.width;
  });

  if (hand.drawn) {
    if (hand.standing.length > 0) x += tw * 0.42;
    const winning = hand.drawn.kind !== 'draw';
    const p = put(hand.drawn.tile, x, { highlighted: hand.drawn.highlighted ?? options.highlightDrawn ?? winning });
    placed.push(p);
    if (options.drawnLabel) {
      const size = Math.max(9, tw * 0.28);
      const cx = p.x + p.width / 2;
      const tipY = baseline - uprightH - halo - tw * 0.06;
      const ty = tipY - tw * 0.2 - size * 0.25;
      parts.push(arrowHead(cx, tipY, Math.PI / 2, tw * 0.16, PALETTE.gold));
      parts.push(textEl(cx, ty, options.drawnLabel, { size, weight: 'bold', fill: PALETTE.goldText, anchor: 'middle' }));
      bounds.addText(cx, ty, [options.drawnLabel], size, 'middle', true);
    }
    x += p.width;
  }

  const regular = hand.melds.filter((m) => m.kind !== 'kita');
  const kitas = hand.melds.filter((m) => m.kind === 'kita');
  regular.forEach((meld, mi) => {
    x += mi === 0 ? (x > 0 ? tw * 0.6 : 0) : tw * 0.28;
    meld.tiles.forEach((mt, ti) => {
      if (ti > 0) x += gapInMeld;
      if (mt.stacked) {
        const lowerH = tileFootprint(tw, true).height;
        // Draw the upper (added) tile first so the lower tile's face covers its rim.
        const up = put(mt.stacked, x, { rotated: true, yOffset: lowerH - g.depth * 0.4 });
        placed.push(up);
      }
      const p = put(mt.tile, x, { rotated: mt.rotated });
      placed.push(p);
      x += p.width;
    });
  });

  kitas.forEach((meld, ki) => {
    x += ki === 0 ? (x > 0 ? tw * 0.6 : 0) : tw * 0.14;
    for (const mt of meld.tiles) {
      const p = put(mt.tile, x, { rotated: mt.rotated });
      placed.push(p);
      x += p.width;
    }
  });

  // Captions under tiles.
  const showCaptions = options.showCaptions ?? options.captions !== undefined;
  let below = baseline + halo;
  if (showCaptions && options.captions) {
    const maxSize = Math.max(9, tw * 0.26);
    let lines = 0;
    const seen = new Set<number>();
    for (const p of placed) {
      const caption = captionFor(options.captions, p.tile);
      if (!caption || seen.has(p.x)) continue;
      seen.add(p.x);
      const pitch = p.width + gapStanding;
      const size = fitFontSize(caption, pitch, maxSize, maxSize * 0.72);
      const capLines = estimateTextWidth(caption, size) > pitch * 1.05 ? caption.split(/\s+/) : [caption];
      lines = Math.max(lines, capLines.length);
      const cx = p.x + p.width / 2;
      const ty = below + maxSize;
      parts.push(textEl(cx, ty, capLines, { size, fill: PALETTE.inkSoft, anchor: 'middle', lineHeight: maxSize * 1.1 }));
      bounds.addText(cx, ty, capLines, size, 'middle', false, maxSize * 1.1);
    }
    if (lines > 0) below += maxSize * 0.25 + lines * maxSize * 1.1;
  }

  // Brackets under standing tile ranges.
  if (options.brackets && options.brackets.length > 0) {
    const size = Math.max(9, tw * 0.27);
    const tick = tw * 0.14;
    const levelH = tick + size * 1.45 + tw * 0.08;
    const levels: Array<Array<[number, number]>> = [];
    const top = below + tw * 0.12;
    options.brackets.forEach((b, bi) => {
      if (!Number.isInteger(b.startIndex) || !Number.isInteger(b.endIndex) || b.startIndex < 0 || b.endIndex < b.startIndex || b.endIndex >= standingPlaced.length) {
        throw new Error(
          `renderHandSvg: bracket "${b.label}" range ${b.startIndex}..${b.endIndex} is outside the ${standingPlaced.length} standing tiles`,
        );
      }
      const first = standingPlaced[b.startIndex];
      const last = standingPlaced[b.endIndex];
      if (!first || !last) return;
      const x1 = first.x + tw * 0.06;
      const x2 = last.x + last.width - tw * 0.06;
      const labelW = estimateTextWidth(b.label, size, true);
      const cx = (x1 + x2) / 2;
      const span: [number, number] = [Math.min(x1, cx - labelW / 2) - 1.5, Math.max(x2, cx + labelW / 2) + 1.5];
      let level = levels.findIndex((spans) => spans.every(([a, z]) => span[1] < a || span[0] > z));
      if (level === -1) {
        levels.push([]);
        level = levels.length - 1;
      }
      levels[level]?.push(span);
      const color = b.color ?? BRACKET_COLORS[bi % BRACKET_COLORS.length] ?? PALETTE.felt;
      const y = top + tick + level * levelH;
      parts.push(
        el('path', {
          d: `M${num(x1)} ${num(y - tick)}V${num(y)}H${num(x2)}V${num(y - tick)}`,
          fill: 'none',
          stroke: color,
          'stroke-width': Math.max(1.2, tw * 0.05),
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }),
      );
      const ty = y + size * 1.15;
      parts.push(textEl(cx, ty, b.label, { size, weight: 'bold', fill: color, anchor: 'middle' }));
      bounds.add(x1, y - tick, x2 - x1, tick);
      bounds.addText(cx, ty, [b.label], size, 'middle', true);
    });
  }

  const describe = [
    hand.standing.map((t) => tileLabel(t.tile)).join(', '),
    hand.drawn ? `${hand.drawn.kind}: ${tileLabel(hand.drawn.tile)}` : '',
    ...hand.melds.map((m) => m.source),
  ]
    .filter(Boolean)
    .join(' | ');

  return svgDocument({
    bounds,
    padding: Math.max(2, tw * 0.08),
    label: options.label ?? describe,
    body: parts.join(''),
  });
}

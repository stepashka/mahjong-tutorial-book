/**
 * Tile drawing primitive and `renderSingleTileSvg`.
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import { type TileCode, isFaceTile, TILE_ROMAJI } from '../tiles/index.js';
import type { TileFaceMap } from './faces.js';
import { TILE_FACE_WIDTH } from './faces.js';
import { PALETTE } from './palette.js';
import { Bounds, el, estimateTextWidth, num, svgDocument, textEl } from './util.js';

export interface TileGeometry {
  /** Face width. */
  w: number;
  /** Face height (w * 4/3). */
  h: number;
  /** Jade rim depth visible below the face. */
  depth: number;
  /** Corner radius. */
  r: number;
}

export function tileGeometry(width: number): TileGeometry {
  if (!(width > 0) || !Number.isFinite(width)) throw new Error(`Invalid tile width: ${width}`);
  return { w: width, h: (width * 4) / 3, depth: Math.max(2, width * 0.09), r: width * 0.12 };
}

/** Outer footprint (including jade depth) of an upright or sideways tile. */
export function tileFootprint(width: number, rotated = false): { width: number; height: number } {
  const g = tileGeometry(width);
  return rotated ? { width: g.h, height: g.w + g.depth } : { width: g.w, height: g.h + g.depth };
}

/** Outset of the gold highlight halo around a tile. */
export function highlightOutset(width: number): number {
  return width * 0.1;
}

export interface DrawTileOptions {
  rotated?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  badge?: string;
  badgeColor?: string;
  /** Dashed gold outline (e.g. an empty Kan-Dora slot). */
  slotOutline?: boolean;
}

export interface DrawnTileResult {
  markup: string;
  width: number;
  height: number;
  /** Area occupied including halo and badge. */
  bounds: Bounds;
}

function faceFor(faces: TileFaceMap, tile: TileCode): string {
  if (!isFaceTile(tile)) return '';
  const face = faces[tile];
  if (typeof face !== 'string') throw new Error(`Missing tile face markup for "${tile}"`);
  return face;
}

/**
 * Draws one tile with its top-left footprint corner at (x, y).
 * Upright tiles occupy `w × (h + depth)`; rotated tiles `h × (w + depth)`.
 */
export function drawTile(
  faces: TileFaceMap,
  tile: TileCode,
  x: number,
  y: number,
  width: number,
  o: DrawTileOptions = {},
): DrawnTileResult {
  const g = tileGeometry(width);
  const fw = o.rotated ? g.h : g.w; // face width on screen
  const fh = o.rotated ? g.w : g.h; // face height on screen
  const sw = Math.max(0.6, width * 0.028);
  const bounds = new Bounds().add(x, y, fw, fh + g.depth);
  const parts: string[] = [];

  if (o.highlighted) {
    const out = highlightOutset(width);
    parts.push(
      el('rect', {
        x: x - out,
        y: y - out,
        width: fw + out * 2,
        height: fh + g.depth + out * 2,
        rx: g.r + out,
        fill: PALETTE.goldSoft,
        stroke: PALETTE.gold,
        'stroke-width': Math.max(1.2, width * 0.05),
      }),
    );
    bounds.add(x - out, y - out, fw + out * 2, fh + g.depth + out * 2);
  }

  // 3D depth edge: deep amber shadow, yellow back body, then the face on top.
  parts.push(
    el('rect', { x, y, width: fw, height: fh + g.depth, rx: g.r, fill: PALETTE.backRim, stroke: PALETTE.backShadow, 'stroke-width': sw }),
    el('rect', { x: x + sw * 0.5, y: y + g.depth * 0.25, width: fw - sw, height: fh + g.depth * 0.45, rx: g.r, fill: PALETTE.back }),
  );

  const inset = width * 0.055;
  if (tile === 'b') {
    parts.push(
      el('rect', { x, y, width: fw, height: fh, rx: g.r, fill: PALETTE.back, stroke: PALETTE.backRim, 'stroke-width': sw }),
      el('rect', {
        x: x + inset * 1.4,
        y: y + inset * 1.4,
        width: fw - inset * 2.8,
        height: fh - inset * 2.8,
        rx: g.r * 0.6,
        fill: 'none',
        stroke: PALETTE.backInner,
        'stroke-width': Math.max(0.8, width * 0.045),
      }),
      el('rect', {
        x: x + sw,
        y: y + sw,
        width: fw - sw * 2,
        height: fh * 0.18,
        rx: g.r * 0.8,
        fill: '#FFFFFF',
        opacity: 0.12,
      }),
    );
  } else {
    parts.push(
      el('rect', { x, y, width: fw, height: fh, rx: g.r, fill: PALETTE.ivory, stroke: PALETTE.tileStroke, 'stroke-width': sw }),
      el('rect', {
        x: x + inset,
        y: y + inset,
        width: fw - inset * 2,
        height: fh - inset * 2,
        rx: g.r * 0.65,
        fill: 'none',
        stroke: PALETTE.bevel,
        'stroke-width': Math.max(0.5, width * 0.022),
      }),
    );
    const face = faceFor(faces, tile);
    if (face) {
      const k = 0.94; // artwork slightly inset inside the bevel
      const s = (g.w * k) / TILE_FACE_WIDTH;
      const ox = (g.w * (1 - k)) / 2;
      const oy = (g.h * (1 - k)) / 2;
      const local = `translate(${num(ox)} ${num(oy)}) scale(${Number(s.toFixed(5))})`;
      const transform = o.rotated
        ? `translate(${num(x)} ${num(y + g.w)}) rotate(-90) ${local}`
        : `translate(${num(x)} ${num(y)}) ${local}`;
      parts.push(`<g transform="${transform}">${face}</g>`);
    }
  }

  if (o.slotOutline) {
    const out = highlightOutset(width) * 0.8;
    parts.push(
      el('rect', {
        x: x - out,
        y: y - out,
        width: fw + out * 2,
        height: fh + g.depth + out * 2,
        rx: g.r + out,
        fill: 'none',
        stroke: PALETTE.gold,
        'stroke-width': Math.max(1, width * 0.04),
        'stroke-dasharray': `${num(width * 0.12)} ${num(width * 0.08)}`,
      }),
    );
    bounds.add(x - out, y - out, fw + out * 2, fh + g.depth + out * 2);
  }

  if (o.dimmed) {
    parts.push(el('rect', { x, y, width: fw, height: fh + g.depth, rx: g.r, fill: '#FFFFFF', opacity: 0.55 }));
  }

  if (o.badge) {
    const size = Math.max(8, width * 0.3);
    const tw = estimateTextWidth(o.badge, size, true);
    const bh = size * 1.45;
    const bw = Math.max(bh, tw + size * 0.8);
    const cx = x + fw - width * 0.04;
    const cy = y + width * 0.04;
    parts.push(
      el('rect', {
        x: cx - bw / 2,
        y: cy - bh / 2,
        width: bw,
        height: bh,
        rx: bh / 2,
        fill: o.badgeColor ?? PALETTE.red,
        stroke: '#FFFFFF',
        'stroke-width': Math.max(1, width * 0.035),
      }),
      textEl(cx, cy + size * 0.36, o.badge, { size, weight: 'bold', fill: '#FFFFFF', anchor: 'middle' }),
    );
    bounds.add(cx - bw / 2 - 1, cy - bh / 2 - 1, bw + 2, bh + 2);
  }

  return { markup: `<g>${parts.join('')}</g>`, width: fw, height: fh + g.depth, bounds };
}

export function tileLabel(tile: TileCode): string {
  return tile === 'b' ? 'face-down tile' : TILE_ROMAJI[tile];
}

export interface SingleTileOptions {
  width?: number;
  rotated?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  caption?: string;
  badge?: string;
  badgeColor?: string;
  /** Accessible label override (defaults to the tile name). */
  label?: string;
}

/** One tile as a standalone SVG (optionally rotated, highlighted, dimmed, captioned, badged). */
export function renderSingleTileSvg(faces: TileFaceMap, tile: TileCode, options: SingleTileOptions = {}): string {
  const width = options.width ?? 44;
  const drawn = drawTile(faces, tile, 0, 0, width, options);
  const bounds = drawn.bounds;
  let body = drawn.markup;
  if (options.caption) {
    const size = Math.max(9, width * 0.27);
    const lines = options.caption.split('\n');
    const y = drawn.height + highlightOutset(width) + size * 1.05;
    body += textEl(drawn.width / 2, y, lines, { size, fill: PALETTE.ink, anchor: 'middle' });
    bounds.addText(drawn.width / 2, y, lines, size, 'middle');
  }
  return svgDocument({
    bounds,
    padding: Math.max(2, width * 0.06),
    label: options.label ?? (options.caption ? `${tileLabel(tile)} – ${options.caption}` : tileLabel(tile)),
    body,
  });
}

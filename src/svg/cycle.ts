/**
 * Shared "cycle row" building block: tiles joined by arrows plus a curved return arrow
 * from the last tile back to the first. Used by the Dora cycle and the dealer rotation.
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import type { TileCode } from '../tiles/index.js';
import type { TileFaceMap } from './faces.js';
import { PALETTE } from './palette.js';
import { drawTile, highlightOutset, tileFootprint } from './tile.js';
import { Bounds, arrowHead, el, estimateTextWidth, num, textEl } from './util.js';

export interface CycleRowOptions {
  tileWidth: number;
  captions?: readonly (string | undefined)[];
  /** Draw the curved return arrow (last -> first). Default true. */
  wrapArrow?: boolean;
  wrapLabel?: string;
  arrowColor?: string;
  wrapColor?: string;
  highlight?: readonly number[];
  badges?: readonly (string | undefined)[];
  badgeColor?: string;
  /** Horizontal gap reserved for each straight arrow. */
  arrowGap?: number;
}

export interface CycleRowResult {
  markup: string;
  bounds: Bounds;
  /** Bottom y of everything drawn. */
  bottom: number;
  centers: number[];
}

/** Draws a cycle row with its top-left at (x, y). */
export function drawCycleRow(faces: TileFaceMap, tiles: readonly TileCode[], x: number, y: number, o: CycleRowOptions): CycleRowResult {
  const tw = o.tileWidth;
  const fp = tileFootprint(tw);
  const halo = highlightOutset(tw);
  const capSize = Math.max(9, tw * 0.3);
  const arrowGap = o.arrowGap ?? tw * 0.7;
  const color = o.arrowColor ?? PALETTE.felt;
  const wrapColor = o.wrapColor ?? PALETTE.gold;
  const parts: string[] = [];
  const bounds = new Bounds();

  // Cell widths grow to fit captions so long RU/FR names never collide.
  const cellW = tiles.map((_, i) => {
    const cap = o.captions?.[i];
    return Math.max(fp.width, cap ? estimateTextWidth(cap, capSize, true) + 4 : 0);
  });
  const centers: number[] = [];
  let cx = x;
  tiles.forEach((tile, i) => {
    const w = cellW[i] ?? fp.width;
    const center = cx + w / 2;
    centers.push(center);
    const t = drawTile(faces, tile, center - fp.width / 2, y, tw, {
      highlighted: o.highlight?.includes(i),
      badge: o.badges?.[i],
      badgeColor: o.badgeColor,
    });
    parts.push(t.markup);
    bounds.add(t.bounds.minX, t.bounds.minY, t.bounds.width, t.bounds.height);
    if (i < tiles.length - 1) {
      const ax1 = cx + w / 2 + fp.width / 2 + arrowGap * 0.18;
      const nextW = cellW[i + 1] ?? fp.width;
      const ax2 = cx + w + arrowGap + nextW / 2 - fp.width / 2 - arrowGap * 0.18;
      const ay = y + fp.height / 2;
      const sw = Math.max(1.5, tw * 0.07);
      parts.push(
        el('line', { x1: ax1, y1: ay, x2: ax2 - tw * 0.16, y2: ay, stroke: color, 'stroke-width': sw, 'stroke-linecap': 'round' }),
        arrowHead(ax2, ay, 0, tw * 0.2, color),
      );
    }
    cx += w + arrowGap;
  });

  let bottom = y + fp.height + halo;
  const caps = o.captions ?? [];
  if (caps.some(Boolean)) {
    const ty = bottom + capSize * 1.05;
    caps.forEach((cap, i) => {
      const c = centers[i];
      if (!cap || c === undefined) return;
      parts.push(textEl(c, ty, cap, { size: capSize, weight: 'bold', fill: PALETTE.ink, anchor: 'middle' }));
      bounds.addText(c, ty, [cap], capSize, 'middle', true);
    });
    bottom = ty + capSize * 0.35;
  }

  const first = centers[0];
  const last = centers[centers.length - 1];
  if ((o.wrapArrow ?? true) && first !== undefined && last !== undefined && centers.length > 1) {
    const y1 = bottom + tw * 0.12;
    const depth = tw * 0.62;
    const sw = Math.max(1.8, tw * 0.08);
    const startX = last;
    const endX = first;
    const tipY = y1;
    const d = `M${num(startX)} ${num(y1)}C${num(startX)} ${num(y1 + depth)} ${num(endX)} ${num(y1 + depth)} ${num(endX)} ${num(tipY + tw * 0.2)}`;
    parts.push(
      el('path', { d, fill: 'none', stroke: wrapColor, 'stroke-width': sw, 'stroke-linecap': 'round' }),
      arrowHead(endX, tipY, -Math.PI / 2, tw * 0.24, wrapColor),
    );
    bounds.add(endX - tw * 0.2, y1, startX - endX + tw * 0.4, depth * 0.78);
    bottom = y1 + depth * 0.78;
    if (o.wrapLabel) {
      const size = Math.max(9, tw * 0.27);
      const lx = (startX + endX) / 2;
      const ly = bottom + size * 1.1;
      parts.push(textEl(lx, ly, o.wrapLabel, { size, fill: PALETTE.goldText, anchor: 'middle', weight: 'bold' }));
      bounds.addText(lx, ly, [o.wrapLabel], size, 'middle', true);
      bottom = ly + size * 0.35;
    }
  }

  return { markup: parts.join(''), bounds, bottom, centers };
}

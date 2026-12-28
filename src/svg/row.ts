/**
 * `renderTileRowSvg`: a captioned row (or wrapped rows) of tiles.
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import type { TileCode } from '../tiles/index.js';
import type { TileFaceMap } from './faces.js';
import { PALETTE } from './palette.js';
import { drawTile, highlightOutset, tileFootprint, tileLabel } from './tile.js';
import { Bounds, estimateTextWidth, svgDocument, textEl } from './util.js';

export interface TileRowItem {
  tile: TileCode;
  caption?: string;
  subcaption?: string;
  highlighted?: boolean;
  rotated?: boolean;
  dimmed?: boolean;
  badge?: string;
  badgeColor?: string;
  /** Extra horizontal space before this tile (px). */
  gapBefore?: number;
}

export interface TileRowOptions {
  tileWidth?: number;
  gap?: number;
  /** Max items per row; further items wrap onto new rows. */
  wrapAfter?: number;
  /** Horizontal alignment of wrapped rows. Default `center`. */
  align?: 'left' | 'center';
  captionSize?: number;
  label?: string;
}

/** A row of tiles with optional captions/subcaptions, bottom-aligned, wrapping cleanly. */
export function renderTileRowSvg(faces: TileFaceMap, items: readonly TileRowItem[], options: TileRowOptions = {}): string {
  const tw = options.tileWidth ?? 44;
  const gap = options.gap ?? tw * 0.14;
  const capSize = options.captionSize ?? Math.max(9, tw * 0.27);
  const subSize = capSize * 0.85;
  const per = options.wrapAfter && options.wrapAfter > 0 ? Math.floor(options.wrapAfter) : Math.max(1, items.length);
  const halo = highlightOutset(tw);

  const rows: TileRowItem[][] = [];
  for (let i = 0; i < items.length; i += per) rows.push(items.slice(i, i + per));

  // Measure rows first.
  const measured = rows.map((row) => {
    const cells = row.map((item, i) => {
      const fp = tileFootprint(tw, item.rotated);
      const capW = item.caption ? Math.max(...item.caption.split('\n').map((l) => estimateTextWidth(l, capSize))) : 0;
      const subW = item.subcaption ? estimateTextWidth(item.subcaption, subSize) : 0;
      const cellW = Math.max(fp.width, capW + gap * 0.5, subW + gap * 0.5);
      return { item, fp, cellW, lead: (i === 0 ? 0 : gap) + (item.gapBefore ?? 0) };
    });
    const width = cells.reduce((s, c) => s + c.lead + c.cellW, 0);
    const tileH = Math.max(...cells.map((c) => c.fp.height));
    const capLines = Math.max(0, ...row.map((it) => (it.caption ? it.caption.split('\n').length : 0)));
    const hasSub = row.some((it) => it.subcaption);
    const textH = (capLines > 0 ? halo + capLines * capSize * 1.2 : 0) + (hasSub ? subSize * 1.25 : 0);
    return { cells, width, tileH, textH, capLines };
  });
  const maxW = Math.max(0, ...measured.map((m) => m.width));

  const bounds = new Bounds();
  const parts: string[] = [];
  let top = 0;
  for (const row of measured) {
    let x = options.align === 'left' ? 0 : (maxW - row.width) / 2;
    const baseline = top + row.tileH;
    for (const cell of row.cells) {
      x += cell.lead;
      const tx = x + (cell.cellW - cell.fp.width) / 2;
      const t = drawTile(faces, cell.item.tile, tx, baseline - cell.fp.height, tw, cell.item);
      parts.push(t.markup);
      bounds.add(t.bounds.minX, t.bounds.minY, t.bounds.width, t.bounds.height);
      const cx = x + cell.cellW / 2;
      let ty = baseline + halo + capSize;
      if (cell.item.caption) {
        const lines = cell.item.caption.split('\n');
        parts.push(textEl(cx, ty, lines, { size: capSize, fill: PALETTE.ink, anchor: 'middle', weight: 'bold' }));
        bounds.addText(cx, ty, lines, capSize, 'middle', true);
      }
      ty += row.capLines * capSize * 1.2;
      if (cell.item.subcaption) {
        const sy = row.capLines > 0 ? ty - capSize * 0.15 : baseline + halo + subSize;
        parts.push(textEl(cx, sy, cell.item.subcaption, { size: subSize, fill: PALETTE.inkSoft, anchor: 'middle' }));
        bounds.addText(cx, sy, [cell.item.subcaption], subSize, 'middle');
      }
      x += cell.cellW;
    }
    top = baseline + row.textH + tw * 0.35;
  }

  return svgDocument({
    bounds,
    padding: Math.max(2, tw * 0.08),
    label: options.label ?? items.map((i) => (i.caption ? `${tileLabel(i.tile)} (${i.caption})` : tileLabel(i.tile))).join(', '),
    body: parts.join(''),
  });
}

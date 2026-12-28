/**
 * Dora diagrams: the Dead Wall with its indicator, and the wrap-around Dora cycle.
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import { type FaceTileCode, type TileCode, isFaceTile, nextDoraTile, TILE_ROMAJI } from '../tiles/index.js';
import { drawCycleRow } from './cycle.js';
import type { TileFaceMap } from './faces.js';
import { PALETTE } from './palette.js';
import { drawTile, highlightOutset, tileFootprint, tileGeometry } from './tile.js';
import { Bounds, arrowHead, el, estimateTextWidth, num, svgDocument, textEl, wrapText } from './util.js';

// ---------------------------------------------------------------------------
// Dead Wall
// ---------------------------------------------------------------------------

export interface WallAndDoraOptions {
  doraIndicator: FaceTileCode;
  /** Revealed Kan-Dora indicators (up to 4), flipped left of the main indicator. */
  kanDoraIndicators?: readonly FaceTileCode[];
  /** Show the 4 Kan-Dora slots with a dashed outline. Default true. */
  showKanDoraSlots?: boolean;
  tileWidth?: number;
  /** Number of live-wall stacks sketched to the left. Default 3 (0 hides the live wall). */
  liveWallStacks?: number;
  deadWallLabel?: string;
  doraIndicatorLabel?: string;
  replacementLabel?: string;
  liveWallArrowLabel?: string;
  kanDoraLabel?: string;
  /** When set, shows "indicator -> dora" result tile on the right with this label. */
  doraLabel?: string;
  label?: string;
}

/** 14-tile Dead Wall (7 stacks x 2) with Dora indicator, Kan-Dora slots and Rinshan area. */
export function renderWallAndDoraSvg(faces: TileFaceMap, options: WallAndDoraOptions): string {
  if (!isFaceTile(options.doraIndicator)) {
    throw new Error(`renderWallAndDoraSvg: invalid doraIndicator "${String(options.doraIndicator)}"`);
  }
  const kanDora = options.kanDoraIndicators ?? [];
  if (kanDora.length > 4) throw new Error('renderWallAndDoraSvg: at most 4 Kan-Dora indicators');
  const tw = options.tileWidth ?? 40;
  const g = tileGeometry(tw);
  const fp = tileFootprint(tw);
  const halo = highlightOutset(tw);
  const gap = tw * 0.08;
  const pitch = tw + gap;
  const lift = g.h * 0.3;
  const labelSize = Math.max(10, tw * 0.3);
  const smallSize = labelSize * 0.9;
  const parts: string[] = [];
  const bounds = new Bounds();
  const showSlots = options.showKanDoraSlots ?? true;

  const labels = {
    deadWall: options.deadWallLabel ?? 'Dead Wall',
    indicator: options.doraIndicatorLabel ?? 'Dora indicator',
    replacement: options.replacementLabel ?? 'Replacement draws',
    live: options.liveWallArrowLabel ?? 'Live wall',
  };

  const liveCount = Math.max(0, Math.floor(options.liveWallStacks ?? 3));
  const breakGap = tw * 1.1;
  const deadX0 = liveCount > 0 ? liveCount * pitch - gap + breakGap : 0;
  const topY = 0;
  const stackBottom = topY + lift + fp.height;
  const indicatorIndex = 4; // 3rd stack from the right
  const rinshan = [5, 6];

  // Felt panel behind the dead wall.
  const panelPad = tw * 0.32;
  const deadW = 7 * pitch - gap;
  // Rinshan accent.
  const rx0 = deadX0 + (rinshan[0] ?? 5) * pitch - gap * 0.5 - tw * 0.08;
  const rW = 2 * pitch + tw * 0.16;

  parts.push(
    el('rect', {
      x: deadX0 - panelPad,
      y: topY - panelPad,
      width: deadW + panelPad * 2,
      height: stackBottom - topY + panelPad * 2,
      rx: tw * 0.22,
      fill: PALETTE.sage,
      stroke: PALETTE.felt,
      'stroke-width': Math.max(1.2, tw * 0.045),
    }),
    el('rect', {
      x: rx0,
      y: topY - panelPad * 0.6,
      width: rW,
      height: stackBottom - topY + panelPad * 1.2,
      rx: tw * 0.18,
      fill: PALETTE.sageLine,
      opacity: 0.55,
      stroke: PALETTE.felt,
      'stroke-width': Math.max(1, tw * 0.035),
      'stroke-dasharray': `${num(tw * 0.14)} ${num(tw * 0.09)}`,
    }),
  );
  bounds.add(deadX0 - panelPad, topY - panelPad, deadW + panelPad * 2, stackBottom - topY + panelPad * 2);

  // Live wall stacks (dimmed) on the left.
  for (let i = 0; i < liveCount; i++) {
    const x = i * pitch;
    const lower = drawTile(faces, 'b', x, topY + lift, tw, { dimmed: true });
    const upper = drawTile(faces, 'b', x, topY, tw, { dimmed: true });
    parts.push(lower.markup, upper.markup);
    bounds.add(x, topY, fp.width, lift + fp.height);
  }

  // Dead wall stacks.
  const kanSlots = [3, 2, 1, 0];
  for (let i = 0; i < 7; i++) {
    const x = deadX0 + i * pitch;
    parts.push(drawTile(faces, 'b', x, topY + lift, tw).markup);
    let tile: TileCode = 'b';
    let highlighted = false;
    let slotOutline = false;
    if (i === indicatorIndex) {
      tile = options.doraIndicator;
      highlighted = true;
    } else {
      const k = kanSlots.indexOf(i);
      if (k !== -1) {
        const revealed = kanDora[k];
        if (revealed) {
          tile = revealed;
          highlighted = true;
        } else if (showSlots) {
          slotOutline = true;
        }
      }
    }
    const t = drawTile(faces, tile, x, topY, tw, { highlighted, slotOutline });
    parts.push(t.markup);
    bounds.add(t.bounds.minX, t.bounds.minY, t.bounds.width, t.bounds.height);
  }

  // Labels above: Dora indicator (with arrow) and optional Kan-Dora label.
  const indCx = deadX0 + indicatorIndex * pitch + tw / 2;
  const aboveY = topY - panelPad - tw * 0.18;
  const indLines = wrapText(labels.indicator, labelSize, pitch * 3.2, true);
  const indLineH = labelSize * 1.15;
  const indLastBaseline = aboveY - tw * 0.36;
  const indFirstBaseline = indLastBaseline - (indLines.length - 1) * indLineH;
  parts.push(
    textEl(indCx, indFirstBaseline, indLines, { size: labelSize, weight: 'bold', fill: PALETTE.goldText, anchor: 'middle', lineHeight: indLineH }),
    el('line', { x1: indCx, y1: indLastBaseline + labelSize * 0.3, x2: indCx, y2: topY - halo - tw * 0.2, stroke: PALETTE.gold, 'stroke-width': Math.max(1.4, tw * 0.05) }),
    arrowHead(indCx, topY - halo - tw * 0.02, Math.PI / 2, tw * 0.2, PALETTE.gold),
  );
  bounds.addText(indCx, indFirstBaseline, indLines, labelSize, 'middle', true, indLineH);

  if (options.kanDoraLabel && (showSlots || kanDora.length > 0)) {
    const kx = deadX0 + 1.5 * pitch + tw / 2;
    const kLines = wrapText(options.kanDoraLabel, smallSize, pitch * 3.6);
    const kLast = topY - panelPad - tw * 0.18;
    const kFirst = kLast - (kLines.length - 1) * smallSize * 1.15;
    parts.push(textEl(kx, kFirst, kLines, { size: smallSize, fill: PALETTE.goldText, anchor: 'middle', italic: true, lineHeight: smallSize * 1.15 }));
    bounds.addText(kx, kFirst, kLines, smallSize, 'middle', false, smallSize * 1.15);
  }

  // Below: Rinshan label, then dead-wall bracket.
  let belowY = stackBottom + panelPad + tw * 0.12;
  const rCx = rx0 + rW / 2;
  const rLines = wrapText(labels.replacement, smallSize, Math.max(rW + pitch * 1.2, estimateTextWidth('M', smallSize) * 8), true);
  parts.push(arrowHead(rCx, stackBottom + panelPad * 0.6 + tw * 0.02, -Math.PI / 2, tw * 0.18, PALETTE.felt));
  const rFirst = belowY + smallSize * 1.05;
  parts.push(textEl(rCx, rFirst, rLines, { size: smallSize, weight: 'bold', fill: PALETTE.felt, anchor: 'middle', lineHeight: smallSize * 1.15 }));
  bounds.addText(rCx, rFirst, rLines, smallSize, 'middle', true, smallSize * 1.15);
  belowY = rFirst + (rLines.length - 1) * smallSize * 1.15 + smallSize * 0.6;

  const bx1 = deadX0 - panelPad * 0.5;
  const bx2 = deadX0 + deadW + panelPad * 0.5;
  const tick = tw * 0.16;
  const by = belowY + tick;
  parts.push(
    el('path', {
      d: `M${num(bx1)} ${num(by - tick)}V${num(by)}H${num(bx2)}V${num(by - tick)}`,
      fill: 'none',
      stroke: PALETTE.felt,
      'stroke-width': Math.max(1.4, tw * 0.05),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
  const dwY = by + labelSize * 1.2;
  parts.push(textEl((bx1 + bx2) / 2, dwY, labels.deadWall, { size: labelSize * 1.1, weight: 'bold', fill: PALETTE.felt, anchor: 'middle' }));
  bounds.addText((bx1 + bx2) / 2, dwY, [labels.deadWall], labelSize * 1.1, 'middle', true);

  // Live wall arrow (draws continue away from the dead wall).
  if (liveCount > 0) {
    const ax2 = 0;
    const ax1 = liveCount * pitch - gap;
    const ay = stackBottom + panelPad + tw * 0.18;
    parts.push(
      el('line', { x1: ax1, y1: ay, x2: ax2 + tw * 0.2, y2: ay, stroke: PALETTE.inkSoft, 'stroke-width': Math.max(1.4, tw * 0.05), 'stroke-linecap': 'round' }),
      arrowHead(ax2, ay, Math.PI, tw * 0.22, PALETTE.inkSoft),
    );
    const lLines = wrapText(labels.live, smallSize, Math.max(ax1 - ax2 + breakGap * 0.6, tw * 2.2));
    const lx = (ax1 + ax2) / 2;
    const ly = ay + smallSize * 1.4;
    parts.push(textEl(lx, ly, lLines, { size: smallSize, fill: PALETTE.inkSoft, anchor: 'middle', lineHeight: smallSize * 1.15 }));
    bounds.add(ax2, ay - tw * 0.15, ax1 - ax2, tw * 0.3);
    bounds.addText(lx, ly, lLines, smallSize, 'middle', false, smallSize * 1.15);
  }

  // Optional result: indicator -> dora tile.
  if (options.doraLabel) {
    const dora = nextDoraTile(options.doraIndicator);
    const x0 = deadX0 + deadW + panelPad + tw * 0.9;
    const yMid = topY + (lift + fp.height) / 2;
    parts.push(
      el('line', { x1: x0, y1: yMid, x2: x0 + tw * 0.55, y2: yMid, stroke: PALETTE.gold, 'stroke-width': Math.max(1.6, tw * 0.07), 'stroke-linecap': 'round' }),
      arrowHead(x0 + tw * 0.8, yMid, 0, tw * 0.24, PALETTE.gold),
    );
    const dx = x0 + tw * 1.1;
    const t = drawTile(faces, dora, dx, yMid - fp.height / 2, tw * 1.1, { highlighted: true });
    parts.push(t.markup);
    bounds.add(t.bounds.minX, t.bounds.minY, t.bounds.width, t.bounds.height);
    const ly = yMid + fp.height / 2 + tw * 0.15 + halo + labelSize;
    parts.push(textEl(dx + (tw * 1.1) / 2, ly, options.doraLabel, { size: labelSize, weight: 'bold', fill: PALETTE.goldText, anchor: 'middle' }));
    bounds.addText(dx + (tw * 1.1) / 2, ly, [options.doraLabel], labelSize, 'middle', true);
  }

  return svgDocument({
    bounds,
    padding: Math.max(3, tw * 0.15),
    label:
      options.label ??
      `${labels.deadWall}: ${labels.indicator} ${TILE_ROMAJI[options.doraIndicator]}, Dora ${TILE_ROMAJI[nextDoraTile(options.doraIndicator)]}`,
    body: parts.join(''),
  });
}

// ---------------------------------------------------------------------------
// Dora cycle
// ---------------------------------------------------------------------------

export interface DoraCycleLabels {
  title?: string;
  numbersTitle: string;
  windsTitle: string;
  dragonsTitle: string;
  /** Caption under indicator tiles in the examples, e.g. "Indicator". */
  indicatorLabel?: string;
  /** Caption under dora tiles in the examples, e.g. "Dora". */
  doraLabel?: string;
  /** Small label on the 9 -> 1 return arrow, e.g. "9 wraps to 1". */
  numbersWrapLabel?: string;
  windNames?: readonly [string, string, string, string];
  dragonNames?: readonly [string, string, string];
  tileWidth?: number;
}

/** All three Dora wrap-around rules (numbers, winds, dragons) with real tiles and curved arrows. */
export function renderDoraCycleSvg(faces: TileFaceMap, labels: DoraCycleLabels): string {
  const tw = labels.tileWidth ?? 36;
  const titleSize = Math.max(11, tw * 0.42);
  const parts: string[] = [];
  const bounds = new Bounds();
  let y = 0;

  if (labels.title) {
    parts.push(textEl(0, titleSize * 1.2, labels.title, { size: titleSize * 1.25, weight: 'bold', fill: PALETTE.felt }));
    bounds.addText(0, titleSize * 1.2, [labels.title], titleSize * 1.25, 'start', true);
    y = titleSize * 2;
  }

  const sectionTitle = (text: string, x: number, yy: number): number => {
    const baseline = yy + titleSize;
    parts.push(
      el('rect', { x, y: yy + titleSize * 0.12, width: tw * 0.12, height: titleSize * 1.05, rx: tw * 0.04, fill: PALETTE.gold }),
      textEl(x + tw * 0.28, baseline, text, { size: titleSize, weight: 'bold', fill: PALETTE.felt }),
    );
    bounds.addText(x + tw * 0.28, baseline, [text], titleSize, 'start', true);
    bounds.add(x, yy, 1, titleSize);
    return yy + titleSize * 1.75;
  };

  // 1) Numbers 1..9 (manzu) with 9 -> 1 wrap.
  y = sectionTitle(labels.numbersTitle, 0, y);
  const numbers: FaceTileCode[] = ['1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m'];
  const nRow = drawCycleRow(faces, numbers, 0, y, {
    tileWidth: tw,
    arrowGap: tw * 0.42,
    wrapLabel: labels.numbersWrapLabel,
    highlight: [8, 0],
  });
  parts.push(nRow.markup);
  bounds.add(nRow.bounds.minX, nRow.bounds.minY, nRow.bounds.width, nRow.bounds.height);
  const rowWidth = nRow.bounds.maxX;
  y = nRow.bottom + tw * 0.45;

  // Example pairs: 5p -> 6p, 9p -> 1p.
  const pairs: Array<[FaceTileCode, FaceTileCode]> = [
    ['5p', nextDoraTile('5p')],
    ['9p', nextDoraTile('9p')],
  ];
  const pairCaps = [labels.indicatorLabel, labels.doraLabel];
  const pairRows = pairs.map((pair) =>
    drawCycleRow(faces, pair, 0, 0, { tileWidth: tw, wrapArrow: false, captions: pairCaps, highlight: [1], arrowGap: tw * 0.8 }),
  );
  const pairWidths = pairRows.map((r) => r.bounds.width);
  const totalPairs = pairWidths.reduce((a, b) => a + b, 0) + tw * 1.4;
  let px = Math.max(0, (rowWidth - totalPairs) / 2);
  let pairBottom = y;
  pairs.forEach((pair, i) => {
    const r = drawCycleRow(faces, pair, px, y, { tileWidth: tw, wrapArrow: false, captions: pairCaps, highlight: [1], arrowGap: tw * 0.8 });
    parts.push(r.markup);
    bounds.add(r.bounds.minX, r.bounds.minY, r.bounds.width, r.bounds.height);
    pairBottom = Math.max(pairBottom, r.bottom);
    px += (pairWidths[i] ?? 0) + tw * 1.4;
  });
  y = pairBottom + tw * 0.7;

  // Divider.
  parts.push(el('line', { x1: 0, y1: y - tw * 0.3, x2: Math.max(rowWidth, totalPairs), y2: y - tw * 0.3, stroke: PALETTE.sageLine, 'stroke-width': 1 }));

  // 2) Winds and 3) Dragons side by side.
  const winds: FaceTileCode[] = ['1z', '2z', '3z', '4z'];
  const dragons: FaceTileCode[] = ['5z', '6z', '7z'];
  const wy = sectionTitle(labels.windsTitle, 0, y);
  const wRow = drawCycleRow(faces, winds, 0, wy, { tileWidth: tw, captions: labels.windNames, arrowGap: tw * 0.55 });
  parts.push(wRow.markup);
  bounds.add(wRow.bounds.minX, wRow.bounds.minY, wRow.bounds.width, wRow.bounds.height);

  const dx = wRow.bounds.maxX + tw * 1.2;
  const dy = sectionTitle(labels.dragonsTitle, dx, y);
  const dRow = drawCycleRow(faces, dragons, dx, dy, { tileWidth: tw, captions: labels.dragonNames, arrowGap: tw * 0.55 });
  parts.push(dRow.markup);
  bounds.add(dRow.bounds.minX, dRow.bounds.minY, dRow.bounds.width, dRow.bounds.height);

  return svgDocument({
    bounds,
    padding: Math.max(4, tw * 0.25),
    label: [labels.title, `${labels.numbersTitle}: 9 → 1`, `${labels.windsTitle}: E → S → W → N → E`, `${labels.dragonsTitle}: White → Green → Red → White`]
      .filter(Boolean)
      .join('. '),
    body: parts.join(''),
  });
}

/**
 * Browser-safe top-down tabletop diagrams and wall-building sequence strip.
 *
 * PORTABILITY: ZERO Node imports. Pure TypeScript + SVG strings.
 */
import type { FaceTileCode, TileCode } from '../tiles/index.js';
import type { TileFaceMap } from './faces.js';
import { PALETTE } from './palette.js';
import { drawTile, tileFootprint } from './tile.js';
import { Bounds, el, num, svgDocument, textEl } from './util.js';

export type TableSetupMode = 'pile' | 'first_turn' | 'called_meld' | 'full_wall';

export interface TableSetupConfig {
  mode: TableSetupMode;
  labels: Record<string, string>;
  /** Seat labels in counter-clockwise order: [bottom, right, top, left]. */
  seatLabels?: [string, string, string, string];
  handCount?: number;
  openHands?: FaceTileCode[][];
  bottomHand?: FaceTileCode[];
  pileLabel?: string;
  callKind?: 'chii' | 'pon';
  callerFrom?: 'left' | 'across' | 'right';
  meldTiles?: [FaceTileCode, FaceTileCode, FaceTileCode];
  handTiles?: FaceTileCode[];
  doraIndicator?: FaceTileCode;
}

export interface WallBuildSequenceConfig {
  labels: Record<string, string>;
  doraIndicator?: FaceTileCode;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function feltTable(x: number, y: number, w: number, h: number): string {
  return (
    el('rect', { x: x + 3, y: y + 4, width: w, height: h, rx: 14, fill: '#000000', opacity: 0.1 }) +
    el('rect', { x, y, width: w, height: h, rx: 14, fill: PALETTE.felt, stroke: '#15382A', 'stroke-width': 2.4 }) +
    el('rect', { x: x + 6, y: y + 6, width: w - 12, height: h - 12, rx: 10, fill: 'none', stroke: PALETTE.jadeSoft, 'stroke-width': 1, opacity: 0.55 })
  );
}

function pill(cx: number, cy: number, text: string, bg: string, fg = '#FFFFFF', size = 8): string {
  if (!text) return '';
  const padX = Math.max(7, size * 0.85);
  const w = Math.max(text.length * size * 0.57 + padX * 2, 26);
  const h = size + 7;
  return (
    el('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: h / 2, fill: bg, stroke: '#FFFFFF', 'stroke-width': 0.9 }) +
    textEl(cx, cy + size * 0.34, text, { size, weight: 'bold', fill: fg, anchor: 'middle' })
  );
}

function arrowHead(x: number, y: number, angleRad: number, size = 7, color: string = PALETTE.gold): string {
  const s = size;
  const x1 = x - s * Math.cos(angleRad - 0.45);
  const y1 = y - s * Math.sin(angleRad - 0.45);
  const x2 = x - s * Math.cos(angleRad + 0.45);
  const y2 = y - s * Math.sin(angleRad + 0.45);
  return el('polygon', { points: `${num(x)},${num(y)} ${num(x1)},${num(y1)} ${num(x2)},${num(y2)}`, fill: color });
}

function curvedArrow(x1: number, y1: number, x2: number, y2: number, bend: number, color: string = PALETTE.gold, width = 2.4, head = 8): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = mx + nx * bend;
  const cy = my + ny * bend;
  const endAngle = Math.atan2(y2 - cy, x2 - cx);
  const d = `M${num(x1)} ${num(y1)} Q${num(cx)} ${num(cy)} ${num(x2)} ${num(y2)}`;
  return el('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round' }) + arrowHead(x2, y2, endAngle, head, color);
}

function horizRow(faces: TileFaceMap, tiles: readonly TileCode[], x: number, y: number, tw: number, gapRatio = 0.08): { markup: string; width: number; height: number } {
  const gap = tw * gapRatio;
  const fp = tileFootprint(tw);
  let cur = x;
  const parts: string[] = [];
  for (const t of tiles) {
    parts.push(drawTile(faces, t, cur, y, tw).markup);
    cur += tw + gap;
  }
  return { markup: parts.join(''), width: tiles.length > 0 ? cur - x - gap : 0, height: fp.height };
}

/** Vertical column of rotated (sideways) yellow-backed tiles for Left/Right players. */
function vertHand(faces: TileFaceMap, count: number, x: number, centerY: number, tw: number, gapRatio = 0.08): { markup: string; width: number; height: number } {
  const fpRot = tileFootprint(tw, true);
  const gap = tw * gapRatio;
  const totalH = count * fpRot.height + Math.max(0, count - 1) * gap;
  let cy = centerY - totalH / 2;
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    parts.push(drawTile(faces, 'b', x, cy, tw, { rotated: true }).markup);
    cy += fpRot.height + gap;
  }
  return { markup: parts.join(''), width: fpRot.width, height: totalH };
}

/** Draws a 2-tile-high yellow-backed wall stack (lower tile offset down-right + raised upper tile). */
function drawWallStack(
  faces: TileFaceMap,
  x: number,
  y: number,
  tw: number,
  opts: { rotated?: boolean; topTile?: TileCode; dimmed?: boolean; highlighted?: boolean } = {},
): string {
  const drop = Math.max(2.2, tw * 0.24);
  const bottom = drawTile(faces, 'b', x, y + drop, tw, { rotated: opts.rotated, dimmed: opts.dimmed }).markup;
  const top = drawTile(faces, opts.topTile ?? 'b', x, y, tw, { rotated: opts.rotated, dimmed: opts.dimmed, highlighted: opts.highlighted }).markup;
  return `<g class="wall-stack">${bottom}${top}</g>`;
}

/** Non-overlapping neatly scattered yellow-backed tiles in the center (spaced grid + gentle natural angle). */
function scatteredPile(faces: TileFaceMap, cx: number, cy: number, cols: number, rows: number, tw: number): string {
  const fp = tileFootprint(tw);
  const stepX = tw + 6;
  const stepY = fp.height + 5;
  const startX = cx - ((cols - 1) * stepX) / 2;
  const startY = cy - ((rows - 1) * stepY) / 2;
  const angles = [-14, 9, -6, 15, 7, -11, 12, -8, 10, -13, 6, -9, 14, -7, 8, -12];
  const jx = [-1.5, 1.8, -0.8, 1.4, 1.2, -1.6, 0.9, -1.2, -1.0, 1.5, -1.4, 1.1];
  const jy = [1.2, -1.3, 1.5, -0.9, -1.4, 1.0, -1.1, 1.3, 0.8, -1.2, 1.4, -1.0];
  const parts: string[] = [];
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Skip outer corners on 4×3 for an organic oval cluster
      if (cols === 4 && rows === 3 && ((r === 0 && (c === 0 || c === 3)) || (r === 2 && (c === 0 || c === 3)))) continue;
      const x = startX + c * stepX + (jx[idx % jx.length] ?? 0);
      const y = startY + r * stepY + (jy[idx % jy.length] ?? 0);
      const rot = angles[idx % angles.length] ?? 0;
      parts.push(
        `<g transform="translate(${num(x - tw / 2)} ${num(y - fp.height / 2)}) rotate(${num(rot)} ${num(tw / 2)} ${num(fp.height / 2)})">` +
        drawTile(faces, 'b', 0, 0, tw).markup +
        `</g>`,
      );
      idx++;
    }
  }
  return parts.join('');
}

// ---------------------------------------------------------------------------
// MODE 1: pile (e.g. Step 2 — Starting Setup for 7 + 1 Mahjong)
// ---------------------------------------------------------------------------

function renderPileMode(faces: TileFaceMap, cfg: TableSetupConfig): string {
  const handCount = cfg.handCount ?? 7;
  const labels = cfg.seatLabels ?? ['', '', '', ''];
  const W = 380;
  const H = 310;
  const tx = 66;
  const ty = 32;
  const twTable = W - tx * 2;
  const thTable = H - ty * 2;
  const cx = W / 2;
  const cy = H / 2;
  const parts: string[] = [];

  parts.push(feltTable(tx, ty, twTable, thTable));

  // Center non-overlapping scattered yellow pile
  parts.push(scatteredPile(faces, cx, cy - 6, 4, 3, 14));
  if (cfg.pileLabel) {
    parts.push(pill(cx, cy + 44, cfg.pileLabel, PALETTE.goldText, '#FFFFFF', 7.8));
  }

  // Bottom player (seat 0): face-up bottomHand or closed
  const bTiles: TileCode[] = cfg.bottomHand && cfg.bottomHand.length > 0
    ? (cfg.bottomHand as TileCode[])
    : (Array(handCount).fill('b') as TileCode[]);
  const bTw = 18;
  const bFp = tileFootprint(bTw);
  const bW = bTiles.length * (bTw * 1.08) - bTw * 0.08;
  const bY = ty + thTable - bFp.height - 10;
  parts.push(horizRow(faces, bTiles, cx - bW / 2, bY, bTw).markup);
  if (labels[0]) parts.push(pill(cx, ty + thTable + 14, labels[0], PALETTE.felt, '#FFFFFF', 8));

  // Top player (seat 2): closed row
  const tTw = 14;
  const tW = handCount * (tTw * 1.08) - tTw * 0.08;
  parts.push(horizRow(faces, Array(handCount).fill('b') as TileCode[], cx - tW / 2, ty + 10, tTw).markup);
  if (labels[2]) parts.push(pill(cx, ty - 14, labels[2], PALETTE.felt, '#FFFFFF', 8));

  // Right player (seat 1): vertical closed column
  const sTw = 13;
  const sFpRot = tileFootprint(sTw, true);
  parts.push(vertHand(faces, handCount, tx + twTable - sFpRot.width - 10, cy, sTw).markup);
  if (labels[1]) parts.push(pill(tx + twTable + 30, cy, labels[1], PALETTE.felt, '#FFFFFF', 8));

  // Left player (seat 3): vertical closed column
  parts.push(vertHand(faces, handCount, tx + 10, cy, sTw).markup);
  if (labels[3]) parts.push(pill(tx - 30, cy, labels[3], PALETTE.felt, '#FFFFFF', 8));

  const bounds = new Bounds().add(-10, -4, W + 20, H + 12);
  return svgDocument({ bounds, padding: 6, label: cfg.labels.title ?? 'Table setup', body: parts.join('') });
}

// ---------------------------------------------------------------------------
// MODE 2: first_turn (TWO CLEAN SEPARATE STEPS: Panel A = Draw, Panel B = Discard)
// ---------------------------------------------------------------------------

function renderFirstTurnMode(faces: TileFaceMap, cfg: TableSetupConfig): string {
  const L = cfg.labels;
  const pW = 216;
  const pH = 196;
  const gap = 28;
  const parts: string[] = [];
  const bottomSample: FaceTileCode[] = (cfg.bottomHand && cfg.bottomHand.length >= 4)
    ? cfg.bottomHand.slice(0, 4)
    : ['2p', '3p', '4p', '7s'];

  function panelHeader(ox: number, title: string, numBadge: string): void {
    parts.push(
      el('circle', { cx: ox + 12, cy: 13, r: 9, fill: PALETTE.vermilion }) +
      textEl(ox + 12, 16.5, numBadge, { size: 9, weight: 'bold', fill: '#FFFFFF', anchor: 'middle' }) +
      textEl(ox + 26, 16.5, title, { size: 9.2, weight: 'bold', fill: PALETTE.jade }),
    );
  }

  function baseMiniTable(ox: number, oy: number): { cx: number; cy: number; bY: number; handW: number } {
    const cx = ox + pW / 2;
    const cy = oy + pH / 2;
    parts.push(feltTable(ox, oy, pW, pH));
    // Non-overlapping center yellow tiles (3x2 spaced cluster)
    parts.push(scatteredPile(faces, cx, cy - 16, 3, 2, 12));
    // Top, Left, Right opponents (4 closed tiles each)
    const oppTw = 10;
    const oppW = 4 * (oppTw * 1.08) - oppTw * 0.08;
    parts.push(horizRow(faces, ['b', 'b', 'b', 'b'], cx - oppW / 2, oy + 9, oppTw).markup);
    const sFpRot = tileFootprint(oppTw, true);
    parts.push(vertHand(faces, 4, ox + 9, cy, oppTw).markup);
    parts.push(vertHand(faces, 4, ox + pW - sFpRot.width - 9, cy, oppTw).markup);
    // Bottom player's 4 tiles (face-up so beginners see their hand!)
    const bTw = 15;
    const bFp = tileFootprint(bTw);
    const handW = 4 * (bTw * 1.08) - bTw * 0.08;
    const bY = oy + pH - bFp.height - 10;
    parts.push(horizRow(faces, bottomSample, cx - handW / 2 - 10, bY, bTw).markup);
    return { cx, cy, bY, handW };
  }

  const oy = 26;

  // PANEL 1: Step A — Draw 1 tile (drawn tile lands RIGHT NEXT TO the hand!)
  panelHeader(0, L.step1Title ?? '1. Draw 1 tile', '1');
  const p1 = baseMiniTable(0, oy);
  const drawnTw = 15;
  const drawnX = p1.cx + p1.handW / 2 + 2; // right beside the 4-tile hand!
  const drawnY = p1.bY;
  parts.push(drawTile(faces, '9p', drawnX, drawnY, drawnTw, { highlighted: true }).markup);
  parts.push(curvedArrow(p1.cx + 16, p1.cy + 4, drawnX + drawnTw / 2, drawnY - 3, -18, PALETTE.gold, 2.3, 7.5));
  if (L.drawLabel) parts.push(pill(drawnX + 4, drawnY - 22, L.drawLabel, PALETTE.gold, '#FFFFFF', 7.2));
  if (L.beforeLabel) parts.push(textEl(p1.cx, oy + pH + 15, L.beforeLabel, { size: 8, italic: true, fill: PALETTE.inkSoft, anchor: 'middle' }));

  // Connector arrow between Step 1 and Step 2
  parts.push(curvedArrow(pW + 4, oy + pH / 2, pW + gap - 4, oy + pH / 2, 0, PALETTE.jade, 2.4, 8));

  // PANEL 2: Step B — Discard 1 tile (unwanted tile placed INWARD toward center, face-up!)
  const ox2 = pW + gap;
  panelHeader(ox2, L.step2Title ?? '2. Discard 1 tile', '2');
  const p2 = baseMiniTable(ox2, oy);
  const discTw = 14;
  const discFp = tileFootprint(discTw);
  const discX = p2.cx - discTw / 2;
  const discY = p2.bY - discFp.height - 20; // closer to center than the hand!
  parts.push(drawTile(faces, '9p', discX, discY, discTw, { highlighted: true }).markup);
  parts.push(curvedArrow(p2.cx + 16, p2.bY - 2, discX + discTw + 2, discY + discFp.height / 2, 16, PALETTE.vermilion, 2.2, 7.5));
  if (L.discardLabel) parts.push(pill(discX - 36, discY + discFp.height / 2, L.discardLabel, PALETTE.vermilion, '#FFFFFF', 7.2));
  if (L.afterLabel) parts.push(textEl(p2.cx, oy + pH + 15, L.afterLabel, { size: 8, italic: true, fill: PALETTE.inkSoft, anchor: 'middle' }));

  const bounds = new Bounds().add(-4, 0, pW * 2 + gap + 8, oy + pH + 24);
  return svgDocument({ bounds, padding: 4, label: cfg.labels.title ?? 'First turn', body: parts.join('') });
}

// ---------------------------------------------------------------------------
// MODE 3: called_meld (Chii from LEFT or Pon from LEFT/ACROSS/RIGHT)
// Explicit coordinates — zero seat-rotation bugs!
// ---------------------------------------------------------------------------

function renderCalledMeldMode(faces: TileFaceMap, cfg: TableSetupConfig): string {
  const L = cfg.labels;
  const callerFrom = cfg.callerFrom ?? 'left';
  const meld: [FaceTileCode, FaceTileCode, FaceTileCode] = cfg.meldTiles ?? ['2p', '3p', '4p'];
  const labels = cfg.seatLabels ?? ['', '', '', ''];
  const W = 430;
  const H = 310;
  const tx = 84;
  const ty = 28;
  const twTable = W - tx * 2;
  const thTable = H - ty * 2 - 14;
  const cx = W / 2;
  const cy = ty + thTable / 2;
  const parts: string[] = [];

  parts.push(feltTable(tx, ty, twTable, thTable));

  // Opponents' hands: Top (Across), Right, Left — neatly tucked at their own edges!
  const oppTw = 12;
  const oppCount = 8;
  const oppW = oppCount * (oppTw * 1.08) - oppTw * 0.08;
  const oppFp = tileFootprint(oppTw);
  const oppFpRot = tileFootprint(oppTw, true);

  // Top (Across = seat 2)
  parts.push(horizRow(faces, Array(oppCount).fill('b') as TileCode[], cx - oppW / 2, ty + 10, oppTw).markup);
  if (labels[2]) parts.push(pill(cx, ty - 13, labels[2], callerFrom === 'across' ? PALETTE.gold : PALETTE.felt, '#FFFFFF', 8));

  // Right (seat 1)
  parts.push(vertHand(faces, oppCount, tx + twTable - oppFpRot.width - 10, cy, oppTw).markup);
  if (labels[1]) parts.push(pill(tx + twTable + 36, cy, labels[1], callerFrom === 'right' ? PALETTE.gold : PALETTE.felt, '#FFFFFF', 8));

  // Left (seat 3)
  parts.push(vertHand(faces, oppCount, tx + 10, cy, oppTw).markup);
  if (labels[3]) parts.push(pill(tx - 40, cy, labels[3], callerFrom === 'left' ? PALETTE.gold : PALETTE.felt, '#FFFFFF', 8));

  // Bottom (You / Caller = seat 0): standing concealed tiles closer to center + compact called meld in bottom-right corner!
  const bTiles: FaceTileCode[] = (cfg.bottomHand && cfg.bottomHand.length > 0)
    ? cfg.bottomHand.slice(0, 4)
    : ['5s', '6s', '7s', '8p'];
  const bTw = 17;
  const bFp = tileFootprint(bTw);
  const bW = bTiles.length * (bTw * 1.08) - bTw * 0.08;
  const bY = ty + thTable - bFp.height - 12;
  const bX = cx - bW / 2 - 22;
  parts.push(horizRow(faces, bTiles, bX, bY, bTw).markup);
  if (labels[0]) parts.push(pill(cx, ty + thTable + 14, labels[0], PALETTE.felt, '#FFFFFF', 8));

  // Bottom-right corner dashed box for the called 3-tile meld (slightly smaller so standing hand centers nicely)
  const meldTw = 13.5;
  const rotIdx = callerFrom === 'left' ? 0 : callerFrom === 'across' ? 1 : 2;
  const mFp = tileFootprint(meldTw, false);
  const mFpRot = tileFootprint(meldTw, true);
  const mGap = 1.6;
  const meldW = 2 * meldTw + mFpRot.width + mGap * 2;
  const meldH = Math.max(mFp.height, mFpRot.height);
  const boxPad = 5.5;
  const boxW = meldW + boxPad * 2;
  const boxH = meldH + boxPad * 2;
  const boxX = tx + twTable - boxW - 12;
  const boxY = ty + thTable - boxH - 10;

  parts.push(el('rect', {
    x: boxX, y: boxY, width: boxW, height: boxH, rx: 5,
    fill: '#14392B', stroke: PALETTE.gold, 'stroke-width': 1.8, 'stroke-dasharray': '5 3',
  }));

  let curX = boxX + boxPad;
  const mY = boxY + boxPad;
  for (let i = 0; i < 3; i++) {
    const isRot = i === rotIdx;
    const drawY = isRot ? mY + (mFp.height - mFpRot.height) : mY;
    parts.push(drawTile(faces, meld[i]!, curX, drawY, meldTw, { rotated: isRot, highlighted: isRot }).markup);
    curX += (isRot ? mFpRot.width : meldTw) + mGap;
  }

  // Discarded tile dropped in front of the exact discarder + curved gold arrow to bottom-right corner
  const discTw = 15;
  const discFp = tileFootprint(discTw);
  const discTile = meld[rotIdx]!;
  let discX: number;
  let discY: number;
  let bend: number;
  let labelX: number;
  let labelY: number;
  if (callerFrom === 'left') {
    discX = tx + oppFpRot.width + 22;
    discY = cy - discFp.height / 2;
    bend = 30;
    labelX = cx - 4;
    labelY = cy + 6;
  } else if (callerFrom === 'across') {
    discX = cx - discTw / 2;
    discY = ty + oppFp.height + 20;
    bend = -28;
    labelX = cx + 50;
    labelY = cy - 4;
  } else {
    discX = tx + twTable - oppFpRot.width - discTw - 22;
    discY = cy - discFp.height / 2;
    bend = -24;
    labelX = cx + 40;
    labelY = cy + 28;
  }
  parts.push(drawTile(faces, discTile, discX, discY, discTw, { highlighted: true }).markup);
  parts.push(curvedArrow(discX + discTw / 2, discY + discFp.height / 2, boxX + boxW * 0.35, boxY + 2, bend, PALETTE.gold, 2.5, 8));
  if (L.cornerLabel) {
    parts.push(pill(boxX + boxW / 2, boxY - 12, L.cornerLabel, PALETTE.gold, '#FFFFFF', 7.3));
  }
  if (L.arrowLabel) parts.push(pill(labelX, labelY, L.arrowLabel, PALETTE.gold, '#FFFFFF', 7.5));

  if (L.calloutText) {
    parts.push(textEl(cx, H - 2, L.calloutText, { size: 7.8, fill: PALETTE.inkSoft, anchor: 'middle' }));
  }

  const bounds = new Bounds().add(-14, -4, W + 28, H + 12);
  return svgDocument({ bounds, padding: 6, label: cfg.labels.title ?? 'Called meld', body: parts.join('') });
}

// ---------------------------------------------------------------------------
// MODE 4: full_wall (Realistic Mid-Game 4-Player Table Snapshot!)
// - Hands on outer edges (East face-up at bottom)
// - 4 Walls inside hands WITH realistic dealt/drawn stacks removed!
// - 6 unique realistic discards per player flush against the SQUARE Compass!
// - Crisp SQUARE Wind Compass in the center with localized seat labels!
// ---------------------------------------------------------------------------

function renderFullWallMode(faces: TileFaceMap, cfg: TableSetupConfig): string {
  const L = cfg.labels;
  const W = 500;
  const H = 450;
  const tx = 58;
  const ty = 26;
  const twTable = W - tx * 2;
  const thTable = H - ty * 2;
  const cx = W / 2;
  const cy = H / 2;
  const parts: string[] = [];

  parts.push(feltTable(tx, ty, twTable, thTable));

  // ---- Layer 1 (Center): SQUARE Wind Compass ----
  const cHalf = 50;
  parts.push(
    el('rect', { x: cx - cHalf, y: cy - cHalf, width: cHalf * 2, height: cHalf * 2, rx: 6, fill: PALETTE.sage, stroke: PALETTE.jade, 'stroke-width': 2 }),
    el('rect', { x: cx - cHalf + 5, y: cy - cHalf + 5, width: cHalf * 2 - 10, height: cHalf * 2 - 10, rx: 4, fill: 'none', stroke: PALETTE.goldSoft, 'stroke-width': 1, 'stroke-dasharray': '3 3' }),
    textEl(cx, cy + cHalf - 9, '東', { size: 13.5, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
    textEl(cx + cHalf - 11, cy + 4.5, '南', { size: 13, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
    textEl(cx, cy - cHalf + 17, '西', { size: 13.5, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
    textEl(cx - cHalf + 11, cy + 4.5, '北', { size: 13, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
  );
  if (L.compassLabel) {
    parts.push(pill(cx, cy + 0.5, L.compassLabel, PALETTE.jade, '#FFFFFF', 5.6));
  }

  // ---- Layer 2 (Flush against each edge of the Square Compass): 1 neat 6-tile discard row per player (24 realistic unique-looking discards) ----
  const dTw = 11.5;
  const dFp = tileFootprint(dTw);
  const dFpRot = tileFootprint(dTw, true);
  const dGap = 1.2;
  const dRowLen = 6 * dTw + 5 * dGap;
  const dColLen = 6 * dFpRot.height + 5 * dGap;
  const dMargin = 6;

  const eastDiscards: FaceTileCode[] = ['1m', '9p', '4z', '1s', '3z', '8m'];
  const westDiscards: FaceTileCode[] = ['9s', '2z', '1p', '9m', '4z', '2m'];
  const southDiscards: FaceTileCode[] = ['9m', '3z', '1s', '8p', '5z', '1m'];
  const northDiscards: FaceTileCode[] = ['1p', '2z', '9s', '7m', '6z', '3p'];

  // Bottom (East) discards directly below Square Compass
  parts.push(horizRow(faces, eastDiscards, cx - dRowLen / 2, cy + cHalf + dMargin, dTw, dGap / dTw).markup);
  // Top (West) discards directly above Square Compass
  parts.push(horizRow(faces, westDiscards, cx - dRowLen / 2, cy - cHalf - dMargin - dFp.height, dTw, dGap / dTw).markup);
  // Right (South) discards directly right of Square Compass (sideways facing South)
  {
    let dy = cy - dColLen / 2;
    for (const t of southDiscards) {
      parts.push(drawTile(faces, t, cx + cHalf + dMargin, dy, dTw, { rotated: true }).markup);
      dy += dFpRot.height + dGap;
    }
  }
  // Left (North) discards directly left of Square Compass (sideways facing North)
  {
    let dy = cy - dColLen / 2;
    for (const t of northDiscards) {
      parts.push(drawTile(faces, t, cx - cHalf - dMargin - dFpRot.width, dy, dTw, { rotated: true }).markup);
      dy += dFpRot.height + dGap;
    }
  }

  // ---- Layer 3 (Outside discards): Realistic Mid-Game Walls (AUTHENTIC CLOCKWISE DRAW!) ----
  // Sitting at West (Top) facing center: West's RIGHT end is on the LEFT (9 o'clock)!
  // Counting 11 from West's right end (= left side of top wall) rightward:
  // - Stacks 0..3 (far left of top wall): 4 live tail stacks (drawn at very end of hand)
  // - Stacks 4..10 (middle-left of top wall): 7-stack GOLD Dead Wall (Dora indicator = 3rd stack from split = index 8!)
  // - SPLIT GAP between stack 10 and stack 11!
  // - Stacks 11..16 (right side of top wall): ALREADY DRAWN (ghost outline)!
  // Continuing CLOCKWISE around the table:
  // - Right (South) wall: all 17 stacks ALREADY DRAWN (ghost outline)!
  // - Bottom (East) wall: right 13 stacks ALREADY DRAWN (ghost outline), left 4 live stacks still standing!
  // - Left (North) wall: all 17 live stacks still standing (drawn next)!
  const wTw = 9.5;
  const wGap = 0.7;
  const wPitch = wTw + wGap;
  const wFp = tileFootprint(wTw);
  const wFpRot = tileFootprint(wTw, true);
  const wPitchV = wFpRot.height + wGap;
  const wallStacks = 17;
  const wallLenH = wallStacks * wPitch - wGap;
  const wallLenV = wallStacks * wPitchV - wGap;
  const wallOffset = Math.max(cHalf + dMargin + dFp.height + 14, wallLenV / 2 + 8);
  const wallOffsetSide = Math.max(cHalf + dMargin + dFpRot.width + 14, (wallLenH + 10) / 2 + 8);

  // Top (West) wall: 0..3 live tail, 4..10 = 7-stack GOLD Dead Wall (index 8 = Dora!), GAP, 11..16 drawn (ghost)!
  const topWallY = cy - wallOffset - wFp.height;
  const topWallX0 = cx - (wallLenH + 10) / 2;
  for (let i = 0; i < wallStacks; i++) {
    const sx = topWallX0 + i * wPitch + (i >= 11 ? 10 : 0);
    if (i >= 11) {
      parts.push(el('rect', { x: sx, y: topWallY, width: wTw, height: wFp.height, rx: 1.5, fill: 'none', stroke: PALETTE.jadeSoft, 'stroke-width': 0.8, 'stroke-dasharray': '2 2', opacity: 0.45 }));
    } else if (i === 8 && cfg.doraIndicator) {
      parts.push(drawWallStack(faces, sx, topWallY, wTw, { topTile: cfg.doraIndicator, highlighted: true }));
    } else {
      parts.push(drawWallStack(faces, sx, topWallY, wTw));
    }
  }
  // Gold dashed highlight around the 7-stack Dead Wall (stacks 4..10)
  const dwX = topWallX0 + 4 * wPitch - 2.5;
  const dwW = 7 * wPitch - wGap + 5;
  parts.push(el('rect', { x: dwX, y: topWallY - 3, width: dwW, height: wFp.height + 8.5, rx: 3, fill: 'none', stroke: PALETTE.gold, 'stroke-width': 1.7, 'stroke-dasharray': '4 2.5' }));

  // Right (South) wall: all 17 stacks already drawn (ghost outline)
  const rightWallX = cx + wallOffsetSide;
  const rightWallY0 = cy - wallLenV / 2;
  for (let i = 0; i < wallStacks; i++) {
    parts.push(el('rect', { x: rightWallX, y: rightWallY0 + i * wPitchV, width: wFpRot.width, height: wFpRot.height, rx: 1.5, fill: 'none', stroke: PALETTE.jadeSoft, 'stroke-width': 0.8, 'stroke-dasharray': '2 2', opacity: 0.45 }));
  }

  // Bottom (East) wall: right 13 stacks already drawn (ghost), left 4 live stacks still standing (2 tiles high)!
  const botWallY = cy + wallOffset;
  const botWallX0 = cx - wallLenH / 2;
  for (let i = 0; i < wallStacks; i++) {
    const sx = botWallX0 + i * wPitch;
    if (i >= 4) {
      parts.push(el('rect', { x: sx, y: botWallY, width: wTw, height: wFp.height, rx: 1.5, fill: 'none', stroke: PALETTE.jadeSoft, 'stroke-width': 0.8, 'stroke-dasharray': '2 2', opacity: 0.45 }));
    } else {
      parts.push(drawWallStack(faces, sx, botWallY, wTw));
    }
  }

  // Left (North) wall: all 17 live stacks still standing (2 tiles high, drawn next clockwise!)
  const leftWallX = cx - wallOffsetSide - wFpRot.width;
  const leftWallY0 = cy - wallLenV / 2;
  for (let i = 0; i < wallStacks; i++) {
    parts.push(drawWallStack(faces, leftWallX, leftWallY0 + i * wPitchV, wTw, { rotated: true }));
  }

  // ---- Layer 4 (Outermost): All 4 Players' 13-Tile Hands ----
  const seatLabels4 = cfg.seatLabels ?? ['East', 'South', 'West', 'North'];
  const bottomHand: FaceTileCode[] = (cfg.bottomHand && cfg.bottomHand.length >= 13)
    ? cfg.bottomHand.slice(0, 13)
    : ['1m', '2m', '3m', '4p', '5p', '6p', '7s', '8s', '9s', '2p', '2p', '5s', '5s'];

  // Bottom (East): face-up 13 tiles
  const bHandTw = 17;
  const bHandFp = tileFootprint(bHandTw);
  const bHandW = 13 * (bHandTw * 1.07) - bHandTw * 0.07;
  const bHandY = ty + thTable - bHandFp.height - 10;
  parts.push(horizRow(faces, bottomHand, cx - bHandW / 2, bHandY, bHandTw, 0.07).markup);

  // Top (West): 13 closed yellow-backed tiles
  const oHandTw = 12;
  const oHandW = 13 * (oHandTw * 1.07) - oHandTw * 0.07;
  parts.push(horizRow(faces, Array(13).fill('b') as TileCode[], cx - oHandW / 2, ty + 10, oHandTw, 0.07).markup);

  // Right (South) & Left (North): 13 vertical yellow-backed tiles
  const oFpRot = tileFootprint(oHandTw, true);
  parts.push(vertHand(faces, 13, tx + twTable - oFpRot.width - 10, cy, oHandTw, 0.07).markup);
  parts.push(vertHand(faces, 13, tx + 10, cy, oHandTw, 0.07).markup);

  // ---- Clean Upright Seat Badges & Callout Labels ----
  if (seatLabels4[0]) parts.push(pill(cx, ty + thTable + 13, seatLabels4[0], PALETTE.gold, '#FFFFFF', 8));
  if (seatLabels4[1]) parts.push(pill(tx + twTable + 28, cy, seatLabels4[1], PALETTE.felt, '#FFFFFF', 8));
  if (seatLabels4[2]) parts.push(pill(cx, ty - 13, seatLabels4[2], PALETTE.felt, '#FFFFFF', 8));
  if (seatLabels4[3]) parts.push(pill(tx - 28, cy, seatLabels4[3], PALETTE.felt, '#FFFFFF', 8));

  if (L.deadWallLabel) parts.push(pill(dwX + dwW / 2, topWallY - 12, L.deadWallLabel, PALETTE.gold, '#FFFFFF', 6.8));
  if (L.wallLabel) parts.push(pill(leftWallX + wFpRot.width / 2, leftWallY0 - 11, L.wallLabel, PALETTE.jade, '#FFFFFF', 6.8));
  if (L.discardsLabel) parts.push(pill(cx + cHalf + dMargin + dFpRot.width / 2, cy - dColLen / 2 - 10, L.discardsLabel, PALETTE.jadeSoft, '#FFFFFF', 6.6));
  if (L.handsLabel) parts.push(pill(cx - bHandW / 2 + 28, bHandY - 11, L.handsLabel, PALETTE.vermilion, '#FFFFFF', 6.6));

  const bounds = new Bounds().add(-14, -4, W + 28, H + 12);
  return svgDocument({ bounds, padding: 6, label: cfg.labels.title ?? 'Full table', body: parts.join('') });
}

export function renderTableSetupSvg(faces: TileFaceMap, config: TableSetupConfig): string {
  switch (config.mode) {
    case 'pile': return renderPileMode(faces, config);
    case 'first_turn': return renderFirstTurnMode(faces, config);
    case 'called_meld': return renderCalledMeldMode(faces, config);
    case 'full_wall': return renderFullWallMode(faces, config);
  }
}

// ---------------------------------------------------------------------------
// 4-Panel Wall Build & Dice Split Sequence (Dice = 5 + 6 = 11, Localized Winds!)
// ---------------------------------------------------------------------------

export function renderWallBuildSequenceSvg(faces: TileFaceMap, config: WallBuildSequenceConfig): string {
  const L = config.labels;
  const panelW = 280;
  const panelH = 178;
  const colGap = 14;
  const rowGap = 14;
  const totalW = panelW * 2 + colGap;
  const totalH = panelH * 2 + rowGap;
  const parts: string[] = [];

  function panelBox(col: number, row: number): { ox: number; oy: number } {
    return { ox: col * (panelW + colGap), oy: row * (panelH + rowGap) };
  }
  function panelBg(ox: number, oy: number): void {
    parts.push(el('rect', { x: ox, y: oy, width: panelW, height: panelH, rx: 8, fill: PALETTE.sage, stroke: PALETTE.sageLine, 'stroke-width': 1.2 }));
  }
  function panelTitle(ox: number, oy: number, text: string, stepNum: number): void {
    parts.push(
      el('circle', { cx: ox + 17, cy: oy + 17, r: 8.5, fill: PALETTE.vermilion }) +
      textEl(ox + 17, oy + 20.5, String(stepNum), { size: 9, weight: 'bold', fill: '#FFFFFF', anchor: 'middle' }) +
      textEl(ox + 31, oy + 20.5, text, { size: 9.2, weight: 'bold', fill: PALETTE.jade }),
    );
  }
  function panelCaption(ox: number, oy: number, text: string): void {
    if (!text) return;
    parts.push(textEl(ox + 12, oy + panelH - 9, text, { size: 7.4, fill: PALETTE.inkSoft }));
  }

  // ---- Panel 1: Mix chaotically & flip yellow backs up ----
  {
    const { ox, oy } = panelBox(0, 0);
    panelBg(ox, oy);
    panelTitle(ox, oy, L.step1Title ?? '', 1);
    panelCaption(ox, oy, L.step1Caption ?? '');
    const cy = oy + 90;
    const tw = 16;
    const fp = tileFootprint(tw);
    const mixed: Array<[FaceTileCode, number, number, number]> = [
      ['1m', ox + 40, cy - 16, -15],
      ['7z', ox + 66, cy - 18, 12],
      ['5p', ox + 44, cy + 12, 10],
      ['1s', ox + 70, cy + 10, -12],
    ];
    for (const [tile, px, py, rot] of mixed) {
      parts.push(
        `<g transform="translate(${num(px - tw / 2)} ${num(py - fp.height / 2)}) rotate(${num(rot)} ${num(tw / 2)} ${num(fp.height / 2)})">` +
        drawTile(faces, tile, 0, 0, tw).markup +
        `</g>`,
      );
    }
    parts.push(curvedArrow(ox + 92, cy, ox + 136, cy, 0, PALETTE.jade, 2.2, 7.5));
    parts.push(scatteredPile(faces, ox + 195, cy, 3, 2, 14));
  }

  // ---- Panel 2: Build 4 yellow double-high walls together (17 × 2) ----
  {
    const { ox, oy } = panelBox(1, 0);
    panelBg(ox, oy);
    panelTitle(ox, oy, L.step2Title ?? '', 2);
    panelCaption(ox, oy, L.step2Caption ?? '');
    const artCx = ox + panelW / 2;
    const artCy = oy + 94;
    const tw = 8.0;
    const fp = tileFootprint(tw);
    const fpRot = tileFootprint(tw, true);
    const n = 9;
    const g = 0.7;
    const pitchH = tw + g;
    const pitchV = fpRot.height + g;
    const lenH = n * pitchH - g;
    const lenV = n * pitchV - g;
    const half = Math.max(lenH / 2 + 6, lenV / 2 + 6);
    // Top & Bottom 2-high walls
    for (let i = 0; i < n; i++) {
      parts.push(drawWallStack(faces, artCx - lenH / 2 + i * pitchH, artCy - half - fp.height, tw));
      parts.push(drawWallStack(faces, artCx - lenH / 2 + i * pitchH, artCy + half, tw));
    }
    // Left & Right 2-high walls
    for (let i = 0; i < n; i++) {
      parts.push(drawWallStack(faces, artCx - half - fpRot.width, artCy - lenV / 2 + i * pitchV, tw, { rotated: true }));
      parts.push(drawWallStack(faces, artCx + half, artCy - lenV / 2 + i * pitchV, tw, { rotated: true }));
    }
  }

  // ---- Panel 3: Roll 2 Dice (1 + 4 = 5) & Counter-Clockwise Compass Count (Localized Winds!) ----
  {
    const { ox, oy } = panelBox(0, 1);
    panelBg(ox, oy);
    panelTitle(ox, oy, L.step3Title ?? '', 3);
    panelCaption(ox, oy, L.step3Caption ?? '');
    const cy = oy + 88;
    const PIPS: Record<number, Array<[number, number]>> = {
      1: [[0.5, 0.5]],
      4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    };
    const drawMiniDie = (dx: number, dy: number, ds: number, val: number): string => {
      const dots = (PIPS[val] ?? []).map(([px, py]) =>
        el('circle', { cx: dx + px * ds, cy: dy + py * ds, r: val === 1 ? ds * 0.14 : ds * 0.095, fill: val === 1 ? PALETTE.red : PALETTE.ink }),
      ).join('');
      return el('rect', { x: dx, y: dy, width: ds, height: ds, rx: ds * 0.2, fill: '#FFFFFF', stroke: PALETTE.felt, 'stroke-width': 1.6 }) + dots;
    };
    const ds = 30;
    parts.push(drawMiniDie(ox + 14, cy - ds / 2 - 4, ds, 1));
    parts.push(drawMiniDie(ox + 14 + ds + 7, cy - ds / 2 - 4, ds, 4));
    parts.push(textEl(ox + 14 + ds * 2 + 13, cy + 2, '= 5', { size: 14, weight: 'bold', fill: PALETTE.jade }));
    if (L.step3DiceCaption) parts.push(textEl(ox + 14, cy + 32, L.step3DiceCaption, { size: 7.4, weight: 'bold', fill: PALETTE.goldText }));

    // Mini square compass with localized wind letters (E/S/W/N, В/Ю/З/С, E/S/O/N, O/S/W/N)
    const mcx = ox + 204;
    const mcy = cy + 2;
    const mr = 28;
    parts.push(el('rect', { x: mcx - mr, y: mcy - mr, width: mr * 2, height: mr * 2, rx: 5, fill: '#FFFFFF', stroke: PALETTE.jade, 'stroke-width': 1.4 }));
    const wE = L.windE ?? 'E';
    const wS = L.windS ?? 'S';
    const wW = L.windW ?? 'W';
    const wN = L.windN ?? 'N';
    parts.push(
      textEl(mcx, mcy + mr - 6, wE, { size: 9.5, weight: 'bold', fill: PALETTE.gold, anchor: 'middle' }),
      textEl(mcx + mr - 8, mcy + 3.5, wS, { size: 9.5, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
      textEl(mcx, mcy - mr + 12, wW, { size: 9.5, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
      textEl(mcx - mr + 8, mcy + 3.5, wN, { size: 9.5, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }),
    );
    parts.push(curvedArrow(mcx - 6, mcy + 8, mcx + 9, mcy - 5, 10, PALETTE.gold, 1.8, 5.5));

    const badges: Array<{ txt: string; x: number; y: number; gold?: boolean }> = [
      { txt: '1 · 5 · 9', x: mcx, y: mcy + mr + 12, gold: true },
      { txt: '2·6·10', x: mcx + mr + 23, y: mcy },
      { txt: '3 · 7 · 11', x: mcx, y: mcy - mr - 12 },
      { txt: '4·8', x: mcx - mr - 18, y: mcy },
    ];
    for (const b of badges) {
      parts.push(pill(b.x, b.y, b.txt, b.gold ? PALETTE.gold : PALETTE.jadeSoft, '#FFFFFF', 6.4));
    }
  }

  // ---- Panel 4: Dice = 5 → Count 5 from right edge → 7-stack Dead Wall wraps 5 + 2 around corner! ----
  {
    const { ox, oy } = panelBox(1, 1);
    panelBg(ox, oy);
    panelTitle(ox, oy, L.step4Title ?? '', 4);
    panelCaption(ox, oy, L.step4Caption ?? '');

    // Show East's wall (10 stacks on left of split + SPLIT GAP + 5 stacks right of split)
    // PLUS 2 stacks turning the 90° corner upward on South's neighboring wall so Dead Wall = 5 + 2 = 7 stacks!
    const tw4 = 12.2;
    const gap4 = 1.0;
    const pitch4 = tw4 + gap4;
    const fp4 = tileFootprint(tw4);
    const fpRot4 = tileFootprint(tw4, true);
    const pitchV4 = fpRot4.height + gap4;
    const splitGap = 11;
    const leftCount = 9; // representative live stacks left of split
    const rightCount = 5; // exact 5 stacks counted from right outer edge!
    const x0 = ox + 16;
    const y0 = oy + 104;

    // Live stacks left of split (deal ←)
    for (let i = 0; i < leftCount; i++) {
      parts.push(drawWallStack(faces, x0 + i * pitch4, y0, tw4, { dimmed: true }));
    }
    const splitX = x0 + leftCount * pitch4 + splitGap / 2;
    const rightStartX = x0 + leftCount * pitch4 + splitGap;

    // 5 stacks right of split (part 1 of 7-stack Dead Wall!) + right-to-left count 1..5 above!
    for (let i = 0; i < rightCount; i++) {
      const sx = rightStartX + i * pitch4;
      parts.push(drawWallStack(faces, sx, y0, tw4, { highlighted: true }));
      const countFromRight = rightCount - i; // 5, 4, 3, 2, 1
      parts.push(textEl(sx + tw4 / 2, y0 - 5, String(countFromRight), {
        size: countFromRight === 5 ? 7.4 : 6.4,
        weight: 'bold',
        fill: countFromRight === 5 ? PALETTE.vermilion : PALETTE.inkSoft,
        anchor: 'middle',
      }));
    }

    // Turn 90° corner onto neighboring wall (South's wall on East's right): 2 Dead Wall stacks + 2 dimmed live stacks continuing up!
    const cornerX = rightStartX + rightCount * pitch4 + 8;
    const cornerBottomY = y0 + fp4.height - fpRot4.height;
    for (let k = 0; k < 4; k++) {
      const sy = cornerBottomY - k * pitchV4;
      const isCornerDead = k < 2; // first 2 stacks around corner complete 5 + 2 = 7!
      parts.push(drawWallStack(faces, cornerX, sy, tw4, { rotated: true, highlighted: isCornerDead, dimmed: !isCornerDead }));
    }
    // Subtle "6, 7" labels next to the 2 corner Dead Wall stacks!
    parts.push(
      textEl(cornerX + fpRot4.width + 6, cornerBottomY + fpRot4.height * 0.65, '+1', { size: 6.4, weight: 'bold', fill: PALETTE.goldText }),
      textEl(cornerX + fpRot4.width + 6, cornerBottomY - pitchV4 + fpRot4.height * 0.65, '+2', { size: 6.4, weight: 'bold', fill: PALETTE.goldText }),
    );

    // Count arrow 1 → 5 from right outer edge of East's wall
    const eastRightEdgeX = rightStartX + rightCount * pitch4 - gap4;
    parts.push(curvedArrow(eastRightEdgeX, y0 - 16, splitX + 4, y0 - 16, 0, PALETTE.vermilion, 1.8, 6));
    if (L.countArrowLabel) {
      parts.push(textEl((eastRightEdgeX + splitX) / 2, y0 - 21, L.countArrowLabel, { size: 6.7, weight: 'bold', fill: PALETTE.vermilion, anchor: 'middle' }));
    }

    // Crisp vertical split line in the gap
    parts.push(el('line', { x1: splitX, y1: y0 - 12, x2: splitX, y2: y0 + fp4.height + 12, stroke: PALETTE.vermilion, 'stroke-width': 1.8, 'stroke-dasharray': '3 2' }));

    // Continuous L-shaped gold dashed box wrapping the 5 + 2 = 7 Dead Wall stacks around the corner!
    const dwL = rightStartX - 2.5;
    const dwB = y0 + fp4.height + 5;
    const dwR = cornerX + fpRot4.width + 3;
    const dwTopCorner = cornerBottomY - pitchV4 - 3;
    const dwMidX = cornerX - 3;
    const dwTopEast = y0 - 2.5;
    const lPath = `M${num(dwL)} ${num(dwTopEast)} L${num(dwMidX)} ${num(dwTopEast)} L${num(dwMidX)} ${num(dwTopCorner)} L${num(dwR)} ${num(dwTopCorner)} L${num(dwR)} ${num(dwB)} L${num(dwL)} ${num(dwB)} Z`;
    parts.push(el('path', { d: lPath, fill: 'none', stroke: PALETTE.gold, 'stroke-width': 1.6, 'stroke-dasharray': '4 2.5' }));

    // Dead Wall label cleanly under the 5+2 L-corner
    parts.push(textEl((dwL + dwR) / 2, dwB + 11, L.deadWallLabel ?? 'Dead Wall: 7 stacks (5 + 2)', { size: 6.8, weight: 'bold', fill: PALETTE.goldText, anchor: 'middle' }));

    // Emerald deal/draw arrow going LEFT from the split
    parts.push(curvedArrow(splitX - 6, dwB + 2, x0 + 4, dwB + 2, 0, PALETTE.jade, 1.9, 6));
    if (L.drawArrowLabel) {
      parts.push(textEl((x0 + splitX - 4) / 2, dwB + 13, L.drawArrowLabel, { size: 6.5, weight: 'bold', fill: PALETTE.jade, anchor: 'middle' }));
    }
  }

  const bounds = new Bounds().add(0, 0, totalW, totalH);
  return svgDocument({ bounds, padding: 4, label: L.title ?? 'Wall build sequence', body: parts.join('') });
}

/**
 * Printable tabletop Wind Compass mats (4P square, 3P equilateral triangle) and the companion
 * dealer-rotation strip.
 *
 * Geometry convention: screen angles in degrees, 0° = 3 o'clock, 90° = 6 o'clock (y points down).
 * Decreasing screen angle == counter-clockwise on paper, which is the Riichi turn order:
 *   4P: East 90° (bottom) -> South 0° (right) -> West -90° (top) -> North 180° (left)
 *   3P: East 90° (bottom) -> South -30° (2 o'clock) -> West -150° (10 o'clock)
 *
 * Every seat panel is drawn in a local frame whose +y axis points OUTWARD (toward the seated
 * player), then placed with `rotate(angle - 90)`. So each player reads their own seat panel
 * right-side up and lines their discards along their own edge of the mat:
 *   4P: East rotate(0), South rotate(-90), West rotate(180), North rotate(90)
 *   3P: East rotate(0), South rotate(-120), West rotate(120)
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import type { FaceTileCode } from '../tiles/index.js';
import { drawCycleRow } from './cycle.js';
import type { TileFaceMap } from './faces.js';
import { PALETTE } from './palette.js';
import { drawTile, tileFootprint } from './tile.js';
import {
  Bounds,
  arrowHead,
  el,
  estimateTextWidth,
  fitFontSize,
  num,
  rad,
  svgDocument,
  textEl,
  wrapText,
} from './util.js';

export type CompassMode = '4p' | '3p';
export type SeatWind = 'east' | 'south' | 'west' | 'north';

export interface SeatInfo {
  name: string;
  role?: string;
  positionHint: string;
}

interface WindCompassBase {
  /** Multi-line via `\n`, e.g. "4-PLAYER\nWIND COMPASS". */
  centerTitle: string;
  centerSubtitle: string;
  diceHint: string;
  /** Text inside the subtle dashed "(1)" pill on East, e.g. "start". */
  startBadge: string;
  /** Text in the discard guide strip outside each edge, e.g. "Place discards in rows of 6 along this edge". */
  discardEdgeHint?: string;
  /** When true, omits the outer discard-tile guides (used for exact 1:1 3D-print base glue-on cutouts). */
  omitDiscardGuide?: boolean;
  /**
   * Compact 1:1 cutout layout for the 3D-printed bases: drops the small duplicate text (seat role,
   * position hint, center dice hint), enlarges seat names and dice pills, and fills everything from
   * the mat frame out to the cut line with the frame color. The SVG viewBox is then exactly the cut
   * shape (square / equilateral triangle), so CSS can size it to the pocket cutout in mm.
   */
  cutout?: boolean;
  /** Center subtitle used instead of `centerSubtitle` in `cutout` mode. */
  cutoutSubtitle?: string;
  /**
   * @deprecated Seat panels now ALWAYS face their player (each edge of the square / triangle
   * faces outward). Kept so existing content files still type-check.
   */
  faceSeats?: boolean;
  label?: string;
}

export interface WindCompass4PConfig extends WindCompassBase {
  mode: '4p';
  seats: { east: SeatInfo; south: SeatInfo; west: SeatInfo; north: SeatInfo };
}

export interface WindCompass3PConfig extends WindCompassBase {
  mode: '3p';
  seats: { east: SeatInfo; south: SeatInfo; west: SeatInfo; north?: SeatInfo };
}

export type WindCompassConfig = WindCompass4PConfig | WindCompass3PConfig;

export const SEAT_ORDER: Record<CompassMode, readonly SeatWind[]> = {
  '4p': ['east', 'south', 'west', 'north'],
  '3p': ['east', 'south', 'west'],
};

/** Screen angle (degrees) of each seat; strictly decreasing along turn order (= counter-clockwise). */
export const SEAT_ANGLES: Record<CompassMode, readonly number[]> = {
  '4p': [90, 0, -90, -180],
  '3p': [90, -30, -150],
};

export const SEAT_TILES: Record<SeatWind, FaceTileCode> = { east: '1z', south: '2z', west: '3z', north: '4z' };

/** Two-dice totals that land on a seat when counting counter-clockwise from East (1 = East itself). */
export function diceNumbersForSeat(mode: CompassMode, seatIndex: number): number[] {
  const players = mode === '4p' ? 4 : 3;
  if (!Number.isInteger(seatIndex) || seatIndex < 0 || seatIndex >= players) {
    throw new Error(`diceNumbersForSeat: seat index ${seatIndex} out of range for ${mode}`);
  }
  const out: number[] = [];
  for (let n = 1; n <= 12; n++) if ((n - 1) % players === seatIndex) out.push(n);
  return out;
}

/** Normalizes degrees to (-180, 180]. */
function normDeg(d: number): number {
  let x = d % 360;
  if (x <= -180) x += 360;
  if (x > 180) x -= 360;
  return x;
}

/**
 * Rotation applied to a seat panel so its local +y (text baseline side) points outward along
 * `angleDeg`: East 0, South(4P) -90, West(4P) 180, North 90, South(3P) -120, West(3P) 120.
 */
export function seatPanelRotation(angleDeg: number): number {
  return normDeg(angleDeg - 90);
}

// ---------------------------------------------------------------------------
// Small primitives
// ---------------------------------------------------------------------------

type Pt = [number, number];

function dir(angleDeg: number): Pt {
  const x = Math.cos(rad(angleDeg));
  const y = Math.sin(rad(angleDeg));
  return [Math.abs(x) < 1e-12 ? 0 : x, Math.abs(y) < 1e-12 ? 0 : y];
}

function unit(a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

function add(a: Pt, b: Pt, k = 1): Pt {
  return [a[0] + b[0] * k, a[1] + b[1] * k];
}

/** Closed polygon path with corners rounded by cutting `cut` units along each adjacent edge. */
function roundedPolygonPath(points: readonly Pt[], cut: number): string {
  const n = points.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const prev = points[(i + n - 1) % n] as Pt;
    const cur = points[i] as Pt;
    const next = points[(i + 1) % n] as Pt;
    const a = add(cur, unit(cur, prev), cut);
    const b = add(cur, unit(cur, next), cut);
    d += `${i === 0 ? 'M' : 'L'}${num(a[0])} ${num(a[1])}Q${num(cur[0])} ${num(cur[1])} ${num(b[0])} ${num(b[1])}`;
  }
  return `${d}Z`;
}

/** Regular polygon whose edge midpoints sit at `inradius` along each seat angle. */
function polygonFromEdges(angles: readonly number[], inradius: number): Pt[] {
  const n = angles.length;
  return angles.map((a, i) => {
    const b = angles[(i + 1) % n] ?? 0;
    return trackCorner(a, b, inradius);
  });
}

/** Intersection of the two edge lines (normals at `a` and `b`, distance `t` from the origin). */
function trackCorner(aDeg: number, bDeg: number, t: number): Pt {
  const na = dir(aDeg);
  const nb = dir(bDeg);
  const dot = na[0] * nb[0] + na[1] * nb[1];
  const k = t / (1 + dot);
  return [(na[0] + nb[0]) * k, (na[1] + nb[1]) * k];
}

function dieGlyph(x: number, y: number, size: number, pips: number, fill: string, pip: string, stroke?: string): string {
  const positions: Record<number, Array<[number, number]>> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
    6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]],
  };
  const dots = (positions[pips] ?? []).map(([px, py]) =>
    el('circle', { cx: x + px * size, cy: y + py * size, r: size * 0.09, fill: pips === 1 ? PALETTE.red : pip }),
  );
  return (
    el('rect', { x, y, width: size, height: size, rx: size * 0.2, fill, stroke: stroke ?? 'none', 'stroke-width': stroke ? Math.max(1, size * 0.06) : undefined }) +
    dots.join('')
  );
}

function rotatedBox(cx: number, cy: number, w: number, h: number, rotDeg: number): [number, number, number, number] {
  const c = Math.abs(Math.cos(rad(rotDeg)));
  const s = Math.abs(Math.sin(rad(rotDeg)));
  const bw = w * c + h * s;
  const bh = w * s + h * c;
  return [cx - bw / 2, cy - bh / 2, bw, bh];
}

// ---------------------------------------------------------------------------
// Seat panel (local frame: centered at 0,0; +y = outward toward the seated player)
// ---------------------------------------------------------------------------

interface PanelLayout {
  /** Fixed panel width along the mat edge. */
  width: number;
  /** `stacked`: dice pills under the text; `wide`: dice pills in their own right-hand column. */
  style: 'stacked' | 'wide';
  /** Text scale factor. */
  k: number;
  /** Cutout mode: tile + big name + big dice pills only (no role / hint lines). */
  compact?: boolean;
}

interface Panel {
  w: number;
  h: number;
  /** Renders the panel body for a given final height (all panels share the tallest height). */
  draw(height: number): string;
}

function seatPanel(faces: TileFaceMap, wind: SeatWind, seat: SeatInfo, dice: number[], startBadge: string, isDealer: boolean, layout: PanelLayout): Panel {
  const k = layout.k;
  const compact = layout.compact === true;
  const W = layout.width;
  const P = 20 * k;
  const TW = 66 * k;
  const tfp = tileFootprint(TW);
  const tileGap = 22 * k;
  const pillH = (compact ? 50 : 38) * k;
  const pillSize = (compact ? 33 : 23) * k;
  const pillPad = (compact ? 13 : 12) * k;
  const pillGap = 8 * k;
  const dieSize = (compact ? 36 : 28) * k;
  const startSize = (compact ? 21 : 14) * k;

  const pills: Array<{ text: string; start: boolean; w: number }> = dice.map((n) => {
    if (n === 1) {
      const w = estimateTextWidth('1', pillSize * 0.85, true) + 6 * k + estimateTextWidth(startBadge, startSize) + pillPad * 2;
      return { text: '1', start: true, w };
    }
    return { text: String(n), start: false, w: Math.max(pillH + 6 * k, estimateTextWidth(String(n), pillSize, true) + pillPad * 2) };
  });
  const pillsW = dieSize + 10 * k + pills.reduce((s, p) => s + p.w, 0) + pillGap * Math.max(0, pills.length - 1);

  const pillColumnW = layout.style === 'wide' ? pillsW + 24 * k : 0;
  const colW = Math.max(120, W - P * 2 - TW - tileGap - pillColumnW);
  const nameSize = fitFontSize(seat.name, colW, (compact ? 46 : 36) * k, 18 * k, true);
  const roleSize = fitFontSize(seat.role ?? '', colW * 2, 19 * k, 14 * k, true);
  const hintSize = 17 * k;
  const roleLines = seat.role && !compact ? wrapText(seat.role, roleSize, colW, true) : [];
  const hintLines = compact ? [] : wrapText(seat.positionHint, hintSize, colW);
  const pillsBelow = layout.style === 'stacked';

  const textH =
    nameSize * 1.0 +
    (roleLines.length ? 6 * k + roleLines.length * roleSize * 1.2 : 0) +
    (hintLines.length ? 5 * k + hintLines.length * hintSize * 1.25 : 0) +
    (pillsBelow ? 14 * k + pillH : 0);
  const innerH = Math.max(tfp.height, textH, pillsBelow ? 0 : pillH);
  const h = P + innerH + P;

  const draw = (height: number): string => {
    const x0 = -W / 2;
    const y0 = -height / 2;
    const ih = height - P * 2;
    const parts: string[] = [];
    parts.push(
      el('rect', { x: x0 + 3, y: y0 + 5, width: W, height, rx: 20 * k, fill: '#000000', opacity: 0.07 }),
      el('rect', {
        x: x0,
        y: y0,
        width: W,
        height,
        rx: 20 * k,
        fill: isDealer ? '#FFFDF7' : PALETTE.paper,
        stroke: isDealer ? PALETTE.gold : PALETTE.felt,
        'stroke-width': isDealer ? 6 : 3,
      }),
      el('rect', { x: x0 + P * 0.45, y: y0 + P * 0.45, width: TW + P * 1.1, height: height - P * 0.9, rx: 14 * k, fill: PALETTE.sage }),
    );
    // Thin "outer edge" accent along the player-facing (+y) side of the panel.
    parts.push(
      el('rect', { x: x0 + W * 0.2, y: y0 + height - 7 * k, width: W * 0.6, height: 4 * k, rx: 2 * k, fill: isDealer ? PALETTE.gold : PALETTE.sageLine }),
    );
    parts.push(drawTile(faces, SEAT_TILES[wind], x0 + P, y0 + P + (ih - tfp.height) / 2, TW).markup);

    const tx = x0 + P + TW + tileGap;
    let ty = y0 + P + (ih - textH) / 2 + nameSize * 0.82;
    parts.push(textEl(tx, ty, seat.name, { size: nameSize, weight: 'bold', fill: PALETTE.felt }));
    ty += nameSize * 0.18;
    if (roleLines.length) {
      ty += 6 * k + roleSize * 0.95;
      parts.push(textEl(tx, ty, roleLines, { size: roleSize, weight: 'bold', fill: isDealer ? PALETTE.goldText : PALETTE.jade, lineHeight: roleSize * 1.2 }));
      ty += (roleLines.length - 1) * roleSize * 1.2 + roleSize * 0.25;
    }
    ty += 5 * k + hintSize * 0.95;
    if (hintLines.length) {
      parts.push(textEl(tx, ty, hintLines, { size: hintSize, fill: PALETTE.inkSoft, lineHeight: hintSize * 1.25 }));
      ty += (hintLines.length - 1) * hintSize * 1.25 + hintSize * 0.3;
    } else {
      ty -= 5 * k + hintSize * 0.95;
    }

    const px0 = pillsBelow ? tx : x0 + W - P - pillsW;
    const py = pillsBelow ? ty + 14 * k : y0 + (height - pillH) / 2;
    if (!pillsBelow) {
      parts.push(el('line', { x1: px0 - 14 * k, y1: y0 + P, x2: px0 - 14 * k, y2: y0 + height - P, stroke: PALETTE.sageLine, 'stroke-width': 2 }));
    }
    parts.push(dieGlyph(px0, py + (pillH - dieSize) / 2, dieSize, 5, '#FFFFFF', PALETTE.ink, PALETTE.felt));
    let px = px0 + dieSize + 10 * k;
    for (const pill of pills) {
      if (pill.start) {
        parts.push(
          el('rect', { x: px, y: py, width: pill.w, height: pillH, rx: pillH / 2, fill: 'none', stroke: PALETTE.inkMuted, 'stroke-width': 2, 'stroke-dasharray': '6 5' }),
          textEl(px + pillPad, py + pillH * 0.68, '1', { size: pillSize * 0.85, weight: 'bold', fill: PALETTE.inkMuted }),
          textEl(px + pillPad + estimateTextWidth('1', pillSize * 0.85, true) + 6 * k, py + pillH * 0.64, startBadge, { size: startSize, italic: true, fill: PALETTE.inkMuted }),
        );
      } else {
        parts.push(
          el('rect', { x: px, y: py, width: pill.w, height: pillH, rx: pillH / 2, fill: PALETTE.felt }),
          textEl(px + pill.w / 2, py + pillH * 0.71, pill.text, { size: pillSize, weight: 'bold', fill: '#FFFFFF', anchor: 'middle' }),
        );
      }
      px += pill.w + pillGap;
    }
    return parts.join('');
  };

  return { w: W, h, draw };
}

/** Clean 6-tile discard row silhouettes + larger readable caption outside each mat edge (no cramped pill box). */
function discardGuide(top: number, width: number, height: number, hint: string | undefined, k: number): string {
  const parts: string[] = [];
  const tileH = hint ? Math.max(28, height - 28) : height - 10;
  const tileW = Math.min(tileH * 0.74, (width - 40) / 6 - 10);
  const gap = 10;
  const rowW = tileW * 6 + gap * 5;
  const tileY = top + 2;

  // Six open, spaced semi-transparent 3D tile silhouettes showing one neat 6-tile discard row.
  for (let i = 0; i < 6; i++) {
    const tx = -rowW / 2 + i * (tileW + gap);
    parts.push(
      el('rect', { x: tx, y: tileY + 3, width: tileW, height: tileH, rx: 4.5, fill: '#D5CFC3', opacity: 0.6 }),
      el('rect', { x: tx, y: tileY, width: tileW, height: tileH - 1.5, rx: 4.5, fill: '#F7F4EC', stroke: '#AEA595', 'stroke-width': 1.5, opacity: 0.9 }),
      el('rect', { x: tx + 3.5, y: tileY + 3.5, width: tileW - 7, height: tileH - 8.5, rx: 2.5, fill: 'none', stroke: '#DFD8CA', 'stroke-width': 1, opacity: 0.8 }),
    );
  }
  if (hint) {
    const size = fitFontSize(hint, width + 30, 18.5 * k, 12.5, false);
    parts.push(textEl(0, tileY + tileH + size + 7, hint, { size, weight: 'bold', italic: false, fill: PALETTE.felt, anchor: 'middle', letterSpacing: 0.25 }));
  }
  return `<g class="discard-guide">${parts.join('')}</g>`;
}

// ---------------------------------------------------------------------------
// Center medallion text
// ---------------------------------------------------------------------------

interface CenterSizes {
  title: number;
  sub: number;
  hint: number;
  die: number;
}

function centerBlock(config: WindCompassBase, maxW: number, s: CenterSizes, omitTitle = false): { markup: (top: number) => string; height: number } {
  const compact = config.cutout === true;
  const titleLines = omitTitle ? [] : config.centerTitle.split('\n').map((l) => l.trim()).filter(Boolean);
  const titleSize = titleLines.length ? Math.min(s.title, ...titleLines.map((l) => fitFontSize(l, maxW, s.title, 16, true))) : 0;
  const subtitle = compact ? (config.cutoutSubtitle ?? config.centerSubtitle) : config.centerSubtitle;
  const subLines = wrapText(subtitle, s.sub, maxW);
  const subSize = Math.min(s.sub, ...subLines.map((l) => fitFontSize(l, maxW, s.sub, 12)));
  // Cutout mode drops the dice hint: the "1 start" pill on East already says East = 1.
  const hintLines = compact ? [] : wrapText(config.diceHint, s.hint, maxW, true);
  const hintSize = hintLines.length ? Math.min(s.hint, ...hintLines.map((l) => fitFontSize(l, maxW, s.hint, 11, true))) : 0;
  const height =
    titleLines.length * titleSize * 1.08 + 10 + subLines.length * subSize * 1.22 + (omitTitle ? 0 : 14 + s.die) + (hintLines.length ? 10 + hintLines.length * hintSize * 1.2 : 0);
  const markup = (top: number): string => {
    const parts: string[] = [];
    let cy = top + titleSize * 0.85;
    if (titleLines.length) {
      parts.push(textEl(0, cy, titleLines, { size: titleSize, weight: 'bold', fill: '#FFFFFF', anchor: 'middle', lineHeight: titleSize * 1.08, letterSpacing: 0.5 }));
      cy += (titleLines.length - 1) * titleSize * 1.08 + titleSize * 0.23;
    }
    cy += 10 + subSize * 0.95;
    parts.push(
      textEl(0, cy, subLines, titleLines.length
        ? { size: subSize, fill: PALETTE.sage, anchor: 'middle', lineHeight: subSize * 1.22, italic: true }
        : { size: subSize, weight: 'bold', fill: '#FFFFFF', anchor: 'middle', lineHeight: subSize * 1.22 }),
    );
    cy += (subLines.length - 1) * subSize * 1.22 + subSize * 0.27 + 14;
    // Compact triangle: the dice glyphs repeat the dice icons on every seat panel, so skip them.
    if (!omitTitle) parts.push(dieGlyph(-s.die - 6, cy, s.die, 3, '#FFFFFF', PALETTE.ink), dieGlyph(6, cy, s.die, 4, '#FFFFFF', PALETTE.ink));
    if (hintLines.length) {
      cy += s.die + 10 + hintSize * 0.95;
      parts.push(textEl(0, cy, hintLines, { size: hintSize, weight: 'bold', fill: PALETTE.goldSoft, anchor: 'middle', lineHeight: hintSize * 1.2 }));
    }
    return parts.join('');
  };
  return { markup, height };
}

// ---------------------------------------------------------------------------
// Counter-clockwise arrows along a polygonal track
// ---------------------------------------------------------------------------

function trackArrows(angles: readonly number[], t: number, opts: { gap: number; round: number; width: number; head: number }): string {
  const parts: string[] = [];
  const n = angles.length;
  for (let i = 0; i < n; i++) {
    const a = angles[i] ?? 0;
    const b = angles[(i + 1) % n] ?? 0;
    const p1: Pt = [dir(a)[0] * t, dir(a)[1] * t];
    const p2: Pt = [dir(b)[0] * t, dir(b)[1] * t];
    const c = trackCorner(a, b, t);
    const u1 = unit(p1, c);
    const u2 = unit(c, p2);
    const s = add(p1, u1, opts.gap);
    const bq = add(c, u1, -opts.round);
    const aq = add(c, u2, opts.round);
    const tip = add(p2, u2, -opts.gap);
    const end = add(tip, u2, -opts.head * 0.7);
    parts.push(
      el('path', {
        class: 'ccw-arrow',
        d: `M${num(s[0])} ${num(s[1])}L${num(bq[0])} ${num(bq[1])}Q${num(c[0])} ${num(c[1])} ${num(aq[0])} ${num(aq[1])}L${num(end[0])} ${num(end[1])}`,
        fill: 'none',
        stroke: PALETTE.gold,
        'stroke-width': opts.width,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
      arrowHead(tip[0], tip[1], Math.atan2(u2[1], u2[0]), opts.head, PALETTE.gold),
    );
  }
  return parts.join('');
}

function seatMarkers(angles: readonly number[], seats: readonly SeatInfo[], t: number, r: number): string {
  return angles
    .map((a, i) => {
      const [mx, my] = [dir(a)[0] * t, dir(a)[1] * t];
      const initial = (seats[i]?.name.trim()[0] ?? '?').toUpperCase();
      const rot = seatPanelRotation(a);
      return (
        `<g transform="translate(${num(mx)} ${num(my)})${rot ? ` rotate(${num(rot)})` : ''}">` +
        el('circle', { cx: 0, cy: 0, r, fill: i === 0 ? PALETTE.gold : PALETTE.felt, stroke: '#FFFFFF', 'stroke-width': 4 }) +
        textEl(0, r * 0.34, initial, { size: r * 0.95, weight: 'bold', fill: '#FFFFFF', anchor: 'middle' }) +
        `</g>`
      );
    })
    .join('');
}

// ---------------------------------------------------------------------------
// Compass
// ---------------------------------------------------------------------------

/** Geometry constants shared by both mats (exported for tests and print tuning). */
export const COMPASS_GEOMETRY = {
  '4p': { panelWidth: 540, medallion: 180, track: 216, centerClear: 252, k: 1 },
  '3p': { panelWidth: 840, medallion: 190, track: 226, centerClear: 258, k: 1.08 },
  inset: 22,
  rim: 14,
  guideGap: 18,
  guideHeight: 68,
} as const;

/** Frame-colored band (SVG units) between the mat rim and the cut line in `cutout` mode. */
const CUT_MARGIN = 6;

/**
 * Tighter 3P geometry for the compact cutout: a smaller medallion/track and narrower stacked seat
 * panels with a larger text scale, so the fixed 106 mm triangle carries much bigger text.
 */
const CUTOUT_3P_GEOMETRY = { panelWidth: 700, medallion: 175, track: 207, centerClear: 234, k: 1.5 } as const;

/** The showpiece tabletop Wind Compass mat: a SQUARE for 4 players, an EQUILATERAL TRIANGLE for 3. */
export function renderWindCompassSvg(faces: TileFaceMap, config: WindCompassConfig): string {
  const mode = config.mode;
  if (mode !== '4p' && mode !== '3p') throw new Error(`renderWindCompassSvg: unknown mode "${String(mode)}"`);
  const order = SEAT_ORDER[mode];
  const angles = SEAT_ANGLES[mode];
  const seats = order.map((wind) => {
    const seat = config.seats[wind];
    if (!seat) throw new Error(`renderWindCompassSvg: missing seat "${wind}" for ${mode}`);
    return seat;
  });
  const G = COMPASS_GEOMETRY;
  const cutout = config.cutout === true;
  const geo = cutout && mode === '3p' ? CUTOUT_3P_GEOMETRY : G[mode];
  const inset = G.inset;

  // 1) Seat panels at a fixed width; all share the tallest height so the mat stays symmetric.
  const layout: PanelLayout = { width: geo.panelWidth, style: mode === '4p' || cutout ? 'stacked' : 'wide', k: geo.k, compact: cutout };
  const panels = order.map((wind, i) => seatPanel(faces, wind, seats[i] as SeatInfo, diceNumbersForSeat(mode, i), config.startBadge, i === 0, layout));
  const D = Math.max(...panels.map((p) => p.h));
  const W = geo.panelWidth;

  // 2) Mat size: inradius (center -> edge midpoint) so that panels never collide at corners and
  //    the center medallion + arrow track keep clear of the panels.
  let inr: number;
  if (mode === '4p') {
    inr = inset + D + Math.max(W / 2 + 12, geo.centerClear);
  } else {
    // Equilateral triangle: side = 2√3·inr. Panels need W + 2√3·(inset + D) of edge length.
    const side = Math.max(W + 2 * Math.sqrt(3) * (inset + D) + 24, 2 * Math.sqrt(3) * (geo.centerClear + inset + D));
    inr = side / (2 * Math.sqrt(3));
  }
  const matCorners = polygonFromEdges(angles, inr);

  const parts: string[] = [];
  const bounds = new Bounds();

  // Cutout mode: solid frame-colored field from the mat out to the exact cut line (no white
  // margin to trim), with a light dashed cut guide on the edge. The viewBox is exactly this shape.
  const cutCorners = cutout ? polygonFromEdges(angles, inr + G.rim / 2 + CUT_MARGIN) : [];
  if (cutout) {
    const d = `M${cutCorners.map((c) => `${num(c[0])} ${num(c[1])}`).join('L')}Z`;
    parts.push(
      el('path', { d, fill: PALETTE.felt, class: 'cut-field' }),
      el('path', { d, fill: 'none', stroke: '#9A9A9A', 'stroke-width': 3, 'stroke-dasharray': '14 10', class: 'cut-line' }),
    );
  }

  // Mat body: emerald rim, felt-sage field.
  const matPath = mode === '4p' ? roundedPolygonPath(matCorners, 46) : roundedPolygonPath(matCorners, 90);
  parts.push(
    cutout ? '' : el('path', { d: matPath, fill: '#000000', opacity: 0.08, transform: 'translate(5 8)' }),
    el('path', { d: matPath, fill: PALETTE.sage, stroke: PALETTE.felt, 'stroke-width': G.rim, 'stroke-linejoin': 'round', class: `mat mat-${mode === '4p' ? 'square' : 'triangle'}` }),
  );
  const innerCorners = polygonFromEdges(angles, inr - G.rim - 2);
  parts.push(el('path', { d: roundedPolygonPath(innerCorners, mode === '4p' ? 36 : 70), fill: 'none', stroke: PALETTE.gold, 'stroke-width': 1.5, opacity: 0.7 }));
  if (cutout) for (const c of cutCorners) bounds.add(c[0], c[1]);
  else for (const c of matCorners) bounds.add(c[0] - G.rim, c[1] - G.rim, G.rim * 2, G.rim * 2);

  // Corner ornaments (small felt diamonds) in the free corner zones.
  for (const c of polygonFromEdges(angles, inr - inset - D / 2)) {
    const len = Math.hypot(c[0], c[1]);
    const pull = mode === '4p' ? 0 : len * 0.12;
    const [ox, oy] = [c[0] - (c[0] / len) * pull, c[1] - (c[1] / len) * pull];
    const s = 16;
    parts.push(el('path', { d: `M${num(ox)} ${num(oy - s)}L${num(ox + s)} ${num(oy)}L${num(ox)} ${num(oy + s)}L${num(ox - s)} ${num(oy)}Z`, fill: PALETTE.sageLine }));
  }

  // 3) Center medallion (square / triangle), arrows and seat markers.
  const m = geo.medallion;
  const medCorners = polygonFromEdges(angles, m);
  parts.push(
    el('path', { d: roundedPolygonPath(medCorners, mode === '4p' ? 34 : 46), fill: PALETTE.felt }),
    el('path', { d: roundedPolygonPath(polygonFromEdges(angles, m - 12), mode === '4p' ? 26 : 36), fill: 'none', stroke: PALETTE.sage, 'stroke-width': 2, opacity: 0.5 }),
  );
  parts.push(trackArrows(angles, geo.track, { gap: 34, round: mode === '4p' ? 34 : 52, width: 15, head: 36 }));
  if (!cutout) parts.push(seatMarkers(angles, seats, geo.track, 21));

  if (mode === '4p') {
    const block = centerBlock(config, m * 2 - 52, cutout ? { title: 46, sub: 26, hint: 17, die: 42 } : { title: 40, sub: 20, hint: 17, die: 38 });
    parts.push(block.markup(-block.height / 2));
  } else {
    // Triangle: the text block sits low, where the medallion is widest.
    const side = 2 * Math.sqrt(3) * m;
    const widthAt = (y: number) => (side * (y + 2 * m)) / (3 * m);
    const sizes: CenterSizes = cutout ? { title: 50, sub: 38, hint: 16, die: 48 } : { title: 40, sub: 19, hint: 16, die: 36 };
    const bottomGap = cutout ? 20 : 26;
    // The small cutout triangle has no room for the decorative title: keep the direction rule only.
    let block = centerBlock(config, 300, sizes, cutout);
    for (let pass = 0; pass < 3; pass++) {
      const top = m - bottomGap - block.height;
      block = centerBlock(config, Math.max(160, widthAt(top + 6) - 44), sizes, cutout);
    }
    parts.push(block.markup(m - bottomGap - block.height));
  }

  // 4) Seat panels + outer discard guides, each rotated to face its player.
  const guideTop = D / 2 + inset + G.rim / 2 + G.guideGap;
  const guideW = mode === '4p' ? Math.min(W, inr * 1.5) : W * 0.82;
  order.forEach((_, i) => {
    const a = angles[i] ?? 0;
    const panel = panels[i];
    if (!panel) return;
    const rot = seatPanelRotation(a);
    const dist = inr - inset - D / 2;
    const [cx, cy] = [dir(a)[0] * dist, dir(a)[1] * dist];
    const wind = order[i] ?? 'east';
    parts.push(
      `<g class="seat-panel" data-seat="${wind}" transform="translate(${num(cx)} ${num(cy)})${rot ? ` rotate(${num(rot)})` : ''}">` +
        panel.draw(D) +
        (config.omitDiscardGuide || cutout ? '' : discardGuide(guideTop, guideW, G.guideHeight, config.discardEdgeHint, geo.k)) +
        `</g>`,
    );
    if (!config.omitDiscardGuide && !cutout) {
      // Bounds of the guide strip (outermost element on that side).
      const gd = dist + guideTop + G.guideHeight / 2;
      const [gx, gy] = [dir(a)[0] * gd, dir(a)[1] * gd];
      const [bx, by, bw, bh] = rotatedBox(gx, gy, guideW + 40, G.guideHeight + 16, rot);
      bounds.add(bx, by, bw, bh);
    }
  });

  const summary = order.map((wind, i) => `${seats[i]?.name ?? wind}: ${diceNumbersForSeat(mode, i).join(', ')}`).join('; ');
  return svgDocument({
    bounds,
    padding: cutout ? 0 : 24,
    label: config.label ?? `${config.centerTitle.replace(/\n/g, ' ')} – ${config.centerSubtitle}. ${summary}`,
    body: parts.join(''),
  });
}

// ---------------------------------------------------------------------------
// Dealer rotation strip
// ---------------------------------------------------------------------------

export interface DealerRotationConfig {
  mode: CompassMode;
  /** Localized explanation, e.g. "Dealer didn't win? East passes to the player on the right." */
  caption: string;
  title?: string;
  /** Localized seat-wind names under the tiles. */
  windNames?: { east: string; south: string; west: string; north?: string };
  /** Small badge on the East tile, e.g. "D" / "親". */
  dealerBadge?: string;
  /** Label on the return arrow. */
  wrapLabel?: string;
  tileWidth?: number;
  label?: string;
}

/** Compact strip: E -> S -> W (-> N) -> back to E, showing how the dealer seat passes on. */
export function renderDealerRotationSvg(faces: TileFaceMap, config: DealerRotationConfig): string {
  const mode = config.mode;
  if (mode !== '4p' && mode !== '3p') throw new Error(`renderDealerRotationSvg: unknown mode "${String(mode)}"`);
  const tw = config.tileWidth ?? 46;
  const order = SEAT_ORDER[mode];
  const tiles = order.map((w) => SEAT_TILES[w]);
  const names = config.windNames;
  const captions = names ? order.map((w) => names[w]) : undefined;
  const parts: string[] = [];
  const bounds = new Bounds();
  let y = 0;
  const titleSize = Math.max(14, tw * 0.42);
  if (config.title) {
    parts.push(textEl(0, titleSize, config.title, { size: titleSize, weight: 'bold', fill: PALETTE.felt }));
    bounds.addText(0, titleSize, [config.title], titleSize, 'start', true);
    y = titleSize * 1.7;
  }
  const row = drawCycleRow(faces, tiles, 0, y + tw * 0.15, {
    tileWidth: tw,
    captions,
    badges: config.dealerBadge ? [config.dealerBadge] : undefined,
    badgeColor: PALETTE.gold,
    highlight: [0],
    wrapLabel: config.wrapLabel,
    arrowGap: tw * 0.9,
  });
  parts.push(row.markup);
  bounds.add(row.bounds.minX, row.bounds.minY, row.bounds.width, row.bounds.height);

  const capSize = Math.max(13, tw * 0.33);
  const rowW = row.bounds.maxX;
  const capX = rowW + tw * 0.7;
  const capLines = wrapText(config.caption, capSize, Math.max(260, rowW * 0.9));
  const capTop = row.bounds.minY + (row.bounds.height - capLines.length * capSize * 1.3) / 2 + capSize;
  parts.push(
    el('rect', {
      x: capX - tw * 0.3,
      y: capTop - capSize * 1.2,
      width: tw * 0.1,
      height: capLines.length * capSize * 1.3 + capSize * 0.4,
      rx: tw * 0.05,
      fill: PALETTE.gold,
    }),
    textEl(capX, capTop, capLines, { size: capSize, fill: PALETTE.ink, lineHeight: capSize * 1.3 }),
  );
  bounds.addText(capX, capTop, capLines, capSize, 'start', false, capSize * 1.3);

  return svgDocument({
    bounds,
    padding: Math.max(6, tw * 0.25),
    label: config.label ?? [config.title, config.caption].filter(Boolean).join('. '),
    body: parts.join(''),
  });
}

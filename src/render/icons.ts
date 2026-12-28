/**
 * Small decorative pictograms for inventory cards and compass setup/reminder cards.
 * Pure SVG string generation built on the shared SVG primitives.
 */
import { type TileFaceMap, Bounds, PALETTE, arrowHead, drawTile, el, svgDocument, textEl, tileFootprint } from '../svg/index.js';
import type { TileCode } from '../tiles/index.js';

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]],
  6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]],
};

function die(x: number, y: number, size: number, pips: number, rotate = 0): string {
  const dots = (PIPS[pips] ?? []).map(([px, py]) =>
    el('circle', { cx: x + px * size, cy: y + py * size, r: size * 0.09, fill: pips === 1 ? PALETTE.red : PALETTE.ink }),
  );
  const body =
    el('rect', { x: x + 2, y: y + 3, width: size, height: size, rx: size * 0.2, fill: '#000000', opacity: 0.08 }) +
    el('rect', { x, y, width: size, height: size, rx: size * 0.2, fill: '#FFFFFF', stroke: PALETTE.felt, 'stroke-width': size * 0.06 }) +
    dots.join('');
  return rotate ? `<g transform="rotate(${rotate} ${x + size / 2} ${y + size / 2})">${body}</g>` : body;
}

function wrap(bounds: Bounds, label: string, body: string, padding = 4): string {
  return svgDocument({ bounds, padding, label, body });
}

export function diceIconSvg(label = 'Two dice'): string {
  const s = 40;
  const b = new Bounds().add(-4, -4, s * 2 + 22, s + 12);
  return wrap(b, label, die(0, 4, s, 5, -8) + die(s + 12, 0, s, 3, 10));
}

const STICK_COLORS: Array<[string, string]> = [
  [PALETTE.red, PALETTE.ink],
  [PALETTE.red, PALETTE.ink],
  [PALETTE.red, PALETTE.red],
  [PALETTE.ink, PALETTE.ink],
];

export function tenbouIconSvg(label = 'Scoring sticks'): string {
  const len = 104;
  const t = 9;
  const parts: string[] = [];
  STICK_COLORS.forEach(([center, side], i) => {
    const y = i * (t + 7);
    const x = i * 4;
    parts.push(
      el('rect', { x: x + 1.5, y: y + 2, width: len, height: t, rx: t / 2, fill: '#000000', opacity: 0.08 }),
      el('rect', { x, y, width: len, height: t, rx: t / 2, fill: PALETTE.bone, stroke: PALETTE.boneStroke, 'stroke-width': 1 }),
      el('circle', { cx: x + len / 2, cy: y + t / 2, r: t * 0.26, fill: center }),
    );
    if (i < 2) {
      for (const s of [-1, 1]) parts.push(el('circle', { cx: x + len / 2 + s * t * 1.2, cy: y + t / 2, r: t * 0.14, fill: side }));
    }
    if (i === 3) {
      for (let k = 0; k < 4; k++) parts.push(el('circle', { cx: x + len / 2 + (k - 1.5) * 5, cy: y + t / 2, r: 1.2, fill: side }));
    }
  });
  const b = new Bounds().add(0, 0, len + 18, 4 * (t + 7));
  return wrap(b, label, parts.join(''));
}

/** Rectangular two-sided East/South round marker plate: dark bordeaux red plaque with ivory rim and gold `東`. */
export function markerIconSvg(label = 'Round marker'): string {
  const w = 74;
  const h = 46;
  const r = 7;
  const inset = 5;
  const body =
    el('rect', { x: 2.5, y: 3.5, width: w, height: h, rx: r, fill: '#000000', opacity: 0.12 }) +
    el('rect', { x: 0, y: 0, width: w, height: h, rx: r, fill: '#5C1822', stroke: '#3B0D14', 'stroke-width': 1.4 }) +
    el('rect', { x: inset, y: inset, width: w - inset * 2, height: h - inset * 2, rx: r * 0.55, fill: '#7A202D', stroke: PALETTE.goldSoft, 'stroke-width': 1.2 }) +
    textEl(w / 2, h / 2 + 9.5, '東', { size: 26, weight: 'bold', fill: '#FDFBF5', anchor: 'middle' });
  return wrap(new Bounds().add(0, 0, w + 2.5, h + 3.5), label, body);
}

function tileStrip(faces: TileFaceMap, tiles: readonly TileCode[], tw: number, opts: { stacked?: boolean; highlight?: number } = {}): { body: string; bounds: Bounds } {
  const fp = tileFootprint(tw);
  const gap = tw * 0.08;
  const bounds = new Bounds();
  const parts: string[] = [];
  const lift = fp.height * 0.28;
  tiles.forEach((tile, i) => {
    const x = i * (tw + gap);
    if (opts.stacked) {
      const lower = drawTile(faces, 'b', x, lift, tw);
      parts.push(lower.markup);
      bounds.add(lower.bounds.minX, lower.bounds.minY, lower.bounds.width, lower.bounds.height);
    }
    const t = drawTile(faces, tile, x, 0, tw, { highlighted: opts.highlight === i });
    parts.push(t.markup);
    bounds.add(t.bounds.minX, t.bounds.minY, t.bounds.width, t.bounds.height);
  });
  return { body: parts.join(''), bounds };
}

export type PictogramName = 'dice' | 'wall' | 'count' | 'dead_wall' | 'deal' | 'tiles' | 'no_chii' | 'kita' | 'tenbou' | 'marker';

/** Renders a compact pictogram. `tiles` (when given) replaces the default artwork for `tiles` cards. */
export function pictogramSvg(faces: TileFaceMap, name: PictogramName, tiles?: readonly TileCode[], label?: string): string {
  const tw = 22;
  switch (name) {
    case 'dice':
      return diceIconSvg(label);
    case 'tenbou':
      return tenbouIconSvg(label);
    case 'marker':
      return markerIconSvg(label);
    case 'wall': {
      const s = tileStrip(faces, ['b', 'b', 'b', 'b', 'b'], tw, { stacked: true });
      return wrap(s.bounds, label ?? 'Wall', s.body);
    }
    case 'count': {
      const s = tileStrip(faces, ['b', 'b', 'b', 'b', 'b'], tw, { stacked: true });
      const parts = [s.body];
      const fp = tileFootprint(tw);
      const y = fp.height * 1.28 + 14;
      const x1 = 5 * (tw * 1.08) - tw * 0.3;
      parts.push(
        el('line', { x1, y1: y, x2: tw * 0.6, y2: y, stroke: PALETTE.gold, 'stroke-width': 3, 'stroke-linecap': 'round' }),
        arrowHead(tw * 0.2, y, Math.PI, 9, PALETTE.gold),
      );
      s.bounds.add(0, y - 6, x1, 12);
      return wrap(s.bounds, label ?? 'Count stacks from the right', parts.join(''));
    }
    case 'dead_wall': {
      const s = tileStrip(faces, ['b', 'b', 'b', 'b', tiles?.[0] ?? '3p', 'b', 'b'], tw, { stacked: true, highlight: 4 });
      return wrap(s.bounds, label ?? 'Dead wall with Dora indicator', s.body);
    }
    case 'deal': {
      const s = tileStrip(faces, ['b', 'b', 'b', 'b'], tw, { stacked: true });
      const parts = [s.body];
      const fp = tileFootprint(tw);
      const y = fp.height * 1.28 + 6;
      for (const [dx, a] of [[tw * 1.5, Math.PI * 0.75], [tw * 2.3, Math.PI / 2], [tw * 3.1, Math.PI * 0.25]] as const) {
        parts.push(arrowHead(dx, y + 16, a, 10, PALETTE.felt));
      }
      s.bounds.add(0, y, tw * 4, 20);
      return wrap(s.bounds, label ?? 'Deal 4 tiles at a time', parts.join(''));
    }
    case 'no_chii': {
      const s = tileStrip(faces, ['3m', '4m', '5m'], tw);
      const b = s.bounds;
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      const r = Math.max(b.width, b.height) * 0.62;
      const body =
        s.body +
        el('circle', { cx, cy, r, fill: 'none', stroke: PALETTE.red, 'stroke-width': 4 }) +
        el('line', { x1: cx - r * 0.7, y1: cy + r * 0.7, x2: cx + r * 0.7, y2: cy - r * 0.7, stroke: PALETTE.red, 'stroke-width': 4, 'stroke-linecap': 'round' });
      b.add(cx - r - 2, cy - r - 2, 2 * r + 4, 2 * r + 4);
      return wrap(b, label ?? 'No Chii', body);
    }
    case 'kita': {
      const s = tileStrip(faces, tiles && tiles.length > 0 ? tiles : ['4z'], tw * 1.2, { highlight: 0 });
      const fp = tileFootprint(tw * 1.2);
      const ax = s.bounds.maxX + 8;
      const body = s.body + el('line', { x1: ax, y1: fp.height / 2, x2: ax + 22, y2: fp.height / 2, stroke: PALETTE.gold, 'stroke-width': 3, 'stroke-linecap': 'round' }) + arrowHead(ax + 30, fp.height / 2, 0, 10, PALETTE.gold);
      s.bounds.add(ax, fp.height / 2 - 6, 32, 12);
      return wrap(s.bounds, label ?? 'Kita: set North aside', body);
    }
    case 'tiles':
    default: {
      const s = tileStrip(faces, tiles && tiles.length > 0 ? tiles : ['1m', '9m'], tw);
      return wrap(s.bounds, label ?? 'Tiles', s.body);
    }
  }
}

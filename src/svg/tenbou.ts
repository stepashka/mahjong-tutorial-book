/**
 * `renderTenbouSticksSvg`: the four Riichi scoring sticks as a clean legend.
 *
 * PORTABILITY: browser-safe pure string generation.
 */

import { PALETTE } from './palette.js';
import { Bounds, el, estimateTextWidth, svgDocument, textEl } from './util.js';

export type TenbouValue = 10000 | 5000 | 1000 | 100;
export const TENBOU_VALUES: readonly TenbouValue[] = [10000, 5000, 1000, 100];

export interface TenbouLabels {
  title?: string;
  /** Localized value text, e.g. `{ 10000: '10 000' }` for RU/FR. Defaults to `10,000` etc. */
  values?: Partial<Record<TenbouValue, string>>;
  /** Localized nicknames / helper text shown under each value. */
  nicknames?: Partial<Record<TenbouValue, string>>;
}

export interface TenbouOptions {
  stickLength?: number;
  /** Optional count per stick (e.g. a starting set), rendered as "× n". */
  counts?: Partial<Record<TenbouValue, number>>;
  /** Which sticks to show (default all four, highest first). */
  values?: readonly TenbouValue[];
  label?: string;
}

const RED = '#C0392B';
const BLACK = '#262626';

function dot(cx: number, cy: number, r: number, fill: string): string {
  return el('circle', { cx, cy, r, fill });
}

/** Stick markings in local coordinates (center at cx, cy). */
function stickPattern(value: TenbouValue, cx: number, cy: number, len: number, t: number): string {
  const parts: string[] = [];
  switch (value) {
    case 10000: {
      // Bold ornate center: red dot ringed in black, flanked by black dots and stripes.
      parts.push(dot(cx, cy, t * 0.36, BLACK), dot(cx, cy, t * 0.27, RED), dot(cx, cy, t * 0.09, BLACK));
      for (const s of [-1, 1]) {
        parts.push(dot(cx + s * t * 0.85, cy, t * 0.12, BLACK));
        for (const k of [0, 1]) {
          const x = cx + s * (t * 1.25 + k * t * 0.28);
          parts.push(el('rect', { x: x - t * 0.06, y: cy - t * 0.3, width: t * 0.12, height: t * 0.6, rx: t * 0.04, fill: BLACK }));
        }
        // Small dot pairs near the ends.
        const ex = cx + s * (len / 2 - t * 1.1);
        parts.push(dot(ex, cy - t * 0.17, t * 0.09, BLACK), dot(ex, cy + t * 0.17, t * 0.09, BLACK));
      }
      break;
    }
    case 5000: {
      // Five dots in a row: red center, black flanks.
      const step = t * 0.55;
      for (let i = -2; i <= 2; i++) parts.push(dot(cx + i * step, cy, t * (i === 0 ? 0.2 : 0.14), i === 0 ? RED : BLACK));
      for (const s of [-1, 1]) {
        const ex = cx + s * (len / 2 - t * 1.1);
        parts.push(dot(ex, cy, t * 0.1, BLACK));
      }
      break;
    }
    case 1000: {
      parts.push(dot(cx, cy, t * 0.22, RED));
      break;
    }
    case 100: {
      // 8 tiny black dots in 2 rows of 4.
      const step = t * 0.42;
      for (let r = -1; r <= 1; r += 2) {
        for (let i = 0; i < 4; i++) parts.push(dot(cx + (i - 1.5) * step, cy + r * t * 0.17, t * 0.085, BLACK));
      }
      break;
    }
  }
  return parts.join('');
}

function defaultValue(v: TenbouValue): string {
  return v === 10000 ? '10,000' : v === 5000 ? '5,000' : v === 1000 ? '1,000' : '100';
}

/** The 4 tenbou sticks stacked vertically, values & nicknames on the right. */
export function renderTenbouSticksSvg(labels: TenbouLabels = {}, options: TenbouOptions = {}): string {
  const len = options.stickLength ?? 300;
  const t = Math.max(10, len * 0.075);
  const rowH = t * 2.3;
  const valueSize = Math.max(11, t * 0.85);
  const nickSize = valueSize * 0.72;
  const parts: string[] = [];
  const bounds = new Bounds();
  let y = 0;

  if (labels.title) {
    const size = valueSize * 1.1;
    parts.push(textEl(0, size, labels.title, { size, weight: 'bold', fill: PALETTE.felt }));
    bounds.addText(0, size, [labels.title], size, 'start', true);
    y = size * 1.9;
  }

  const values = options.values ?? TENBOU_VALUES;
  for (const v of values) {
    const cy = y + rowH / 2;
    // Soft drop shadow + bone body.
    parts.push(
      el('rect', { x: 1.5, y: cy - t / 2 + 2, width: len, height: t, rx: t / 2, fill: '#000000', opacity: 0.08 }),
      el('rect', { x: 0, y: cy - t / 2, width: len, height: t, rx: t / 2, fill: PALETTE.bone, stroke: PALETTE.boneStroke, 'stroke-width': Math.max(1, t * 0.07) }),
      el('rect', { x: t * 0.4, y: cy - t * 0.36, width: len - t * 0.8, height: t * 0.16, rx: t * 0.08, fill: '#FFFFFF', opacity: 0.8 }),
      stickPattern(v, len / 2, cy, len, t),
    );
    bounds.add(0, cy - t / 2, len + 1.5, t + 2);

    const lx = len + t * 1.1;
    const valueText = labels.values?.[v] ?? defaultValue(v);
    const nick = labels.nicknames?.[v];
    const count = options.counts?.[v];
    const vy = nick ? cy - t * 0.05 : cy + valueSize * 0.35;
    parts.push(textEl(lx, vy, valueText, { size: valueSize, weight: 'bold', fill: PALETTE.ink }));
    bounds.addText(lx, vy, [valueText], valueSize, 'start', true);
    if (count !== undefined) {
      const cx = lx + estimateTextWidth(valueText, valueSize, true) + valueSize * 0.5;
      const countText = `× ${count}`;
      parts.push(textEl(cx, vy, countText, { size: valueSize * 0.85, weight: 'bold', fill: PALETTE.goldText }));
      bounds.addText(cx, vy, [countText], valueSize * 0.85, 'start', true);
    }
    if (nick) {
      const ny = vy + nickSize * 1.25;
      parts.push(textEl(lx, ny, nick, { size: nickSize, fill: PALETTE.inkSoft }));
      bounds.addText(lx, ny, [nick], nickSize);
    }
    y += rowH;
  }

  return svgDocument({
    bounds,
    padding: Math.max(4, t * 0.4),
    label:
      options.label ??
      [labels.title, ...values.map((v) => `${labels.values?.[v] ?? defaultValue(v)}${labels.nicknames?.[v] ? ` (${labels.nicknames[v]})` : ''}`)]
        .filter(Boolean)
        .join(', '),
    body: parts.join(''),
  });
}

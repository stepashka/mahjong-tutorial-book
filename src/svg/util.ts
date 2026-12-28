/**
 * Low-level, dependency-free SVG/XML string helpers.
 *
 * PORTABILITY: this module must stay 100% browser-compatible (no Node imports, no DOM).
 */

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const FONT_FAMILY = 'PT Sans, sans-serif';

/** Escapes text for use in XML text nodes and double-quoted attributes. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Formats a coordinate compactly. Throws on NaN/Infinity so broken layouts never reach print. */
export function num(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`SVG layout produced a non-finite number: ${value}`);
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

export type AttrValue = string | number | undefined | null | false;

/** Serializes attributes, skipping undefined/null/false values. Strings are escaped. */
export function attrs(values: Record<string, AttrValue>): string {
  let out = '';
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === false) continue;
    out += ` ${key}="${typeof value === 'number' ? num(value) : escapeXml(value)}"`;
  }
  return out;
}

export function el(name: string, values: Record<string, AttrValue>, children?: string): string {
  return children === undefined ? `<${name}${attrs(values)}/>` : `<${name}${attrs(values)}>${children}</${name}>`;
}

// ---------------------------------------------------------------------------
// Text metrics (heuristic, tuned for PT Sans; deliberately slightly generous)
// ---------------------------------------------------------------------------

function charWidthEm(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (ch === ' ') return 0.27;
  if (code >= 0x2e80) return 1.0; // CJK & wide symbols
  if ('il.,:;!|\'`'.includes(ch)) return 0.27;
  if ('fjrt()[]-'.includes(ch)) return 0.36;
  if ('mwMW'.includes(ch) || 'шщжмюыШЩЖМЮЫ'.includes(ch)) return 0.86;
  if (/[0-9]/.test(ch)) return 0.53;
  if (/[A-ZА-ЯЁ]/.test(ch)) return 0.64;
  if (code >= 0x0400 && code <= 0x04ff) return 0.56;
  return 0.53;
}

export function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  let em = 0;
  for (const ch of text) em += charWidthEm(ch);
  return em * fontSize * (bold ? 1.07 : 1);
}

/** Largest font size (<= maxSize, >= minSize) at which `text` fits in `maxWidth`. */
export function fitFontSize(text: string, maxWidth: number, maxSize: number, minSize: number, bold = false): number {
  const w = estimateTextWidth(text, maxSize, bold);
  if (w <= maxWidth || w === 0) return maxSize;
  return Math.max(minSize, (maxSize * maxWidth) / w);
}

/** Greedy word wrap using the width heuristic. Explicit `\n` always breaks. */
export function wrapText(text: string, fontSize: number, maxWidth: number, bold = false): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && estimateTextWidth(candidate, fontSize, bold) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

export interface TextOptions {
  size: number;
  fill?: string;
  weight?: 'normal' | 'bold';
  anchor?: 'start' | 'middle' | 'end';
  italic?: boolean;
  lineHeight?: number;
  opacity?: number;
  letterSpacing?: number;
  /** Rotation in degrees around (x, y). */
  rotate?: number;
}

/** `<text>` element; `y` is the baseline of the first line. Multi-line via `\n` or an array. */
export function textEl(x: number, y: number, content: string | readonly string[], o: TextOptions): string {
  const lines = typeof content === 'string' ? content.split('\n') : [...content];
  const lh = o.lineHeight ?? o.size * 1.2;
  const a = attrs({
    x,
    y,
    'font-size': o.size,
    'font-weight': o.weight === 'bold' ? 'bold' : undefined,
    'font-style': o.italic ? 'italic' : undefined,
    'text-anchor': o.anchor && o.anchor !== 'start' ? o.anchor : undefined,
    fill: o.fill ?? '#2B2B2B',
    opacity: o.opacity,
    'letter-spacing': o.letterSpacing,
    transform: o.rotate ? `rotate(${num(o.rotate)} ${num(x)} ${num(y)})` : undefined,
  });
  if (lines.length === 1) return `<text${a}>${escapeXml(lines[0] ?? '')}</text>`;
  const spans = lines
    .map((line, i) => `<tspan${attrs({ x, dy: i === 0 ? undefined : lh })}>${escapeXml(line)}</tspan>`)
    .join('');
  return `<text${a}>${spans}</text>`;
}

// ---------------------------------------------------------------------------
// Bounds tracking so every composer gets a tight, padded viewBox
// ---------------------------------------------------------------------------

export class Bounds {
  minX = Infinity;
  minY = Infinity;
  maxX = -Infinity;
  maxY = -Infinity;

  add(x: number, y: number, w = 0, h = 0): this {
    this.minX = Math.min(this.minX, x, x + w);
    this.minY = Math.min(this.minY, y, y + h);
    this.maxX = Math.max(this.maxX, x, x + w);
    this.maxY = Math.max(this.maxY, y, y + h);
    return this;
  }

  /** Adds an estimated text box. `y` is the first baseline. */
  addText(x: number, y: number, lines: readonly string[], size: number, anchor: TextOptions['anchor'] = 'start', bold = false, lineHeight = size * 1.2): this {
    const width = Math.max(0, ...lines.map((l) => estimateTextWidth(l, size, bold)));
    const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
    return this.add(left, y - size * 0.95, width, size * 1.2 + lineHeight * Math.max(0, lines.length - 1));
  }

  get empty(): boolean {
    return !Number.isFinite(this.minX);
  }

  get width(): number {
    return this.empty ? 0 : this.maxX - this.minX;
  }

  get height(): number {
    return this.empty ? 0 : this.maxY - this.minY;
  }
}

export interface SvgDocumentOptions {
  bounds: Bounds;
  padding?: number;
  label: string;
  body: string;
  background?: string;
  /** Extra classes for host styling. */
  className?: string;
}

/** Wraps `body` into a self-contained, accessible `<svg>` document sized to `bounds`. */
export function svgDocument(o: SvgDocumentOptions): string {
  const pad = o.padding ?? 0;
  const b = o.bounds.empty ? new Bounds().add(0, 0, 1, 1) : o.bounds;
  const x = b.minX - pad;
  const y = b.minY - pad;
  const w = b.width + pad * 2;
  const h = b.height + pad * 2;
  const bg = o.background ? el('rect', { x, y, width: w, height: h, fill: o.background }) : '';
  return (
    `<svg${attrs({
      xmlns: SVG_NS,
      viewBox: `${num(x)} ${num(y)} ${num(w)} ${num(h)}`,
      width: num(w),
      height: num(h),
      role: 'img',
      'aria-label': o.label,
      class: o.className,
      'font-family': FONT_FAMILY,
    })}>` +
    `<title>${escapeXml(o.label)}</title>${bg}${o.body}</svg>`
  );
}

/** Filled triangle arrowhead whose tip is at (x, y), pointing along `angle` (radians). */
export function arrowHead(x: number, y: number, angle: number, size: number, fill: string): string {
  const back = size;
  const half = size * 0.55;
  const bx = x - Math.cos(angle) * back;
  const by = y - Math.sin(angle) * back;
  const px = -Math.sin(angle) * half;
  const py = Math.cos(angle) * half;
  return el('path', {
    d: `M${num(x)} ${num(y)}L${num(bx + px)} ${num(by + py)}L${num(bx - px)} ${num(by - py)}Z`,
    fill,
    'stroke-linejoin': 'round',
  });
}

export function deg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function rad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

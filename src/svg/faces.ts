/**
 * Tile face artwork: type + pure string extractor for the Inkscape source SVGs.
 *
 * PORTABILITY: pure string parsing — no DOM, no Node. Works identically in the browser.
 */

import type { FaceTileCode } from '../tiles/index.js';

/**
 * Inner SVG markup per face tile, living in the original 300x400 coordinate space
 * (the Inkscape `translate(0,-652.36216)` is preserved on the outer `<g>`).
 */
export type TileFaceMap = Record<FaceTileCode, string>;

/** Width/height of the source artwork coordinate space. */
export const TILE_FACE_WIDTH = 300;
export const TILE_FACE_HEIGHT = 400;

interface XmlElement {
  name: string;
  attrs: Array<[string, string]>;
  children: XmlNode[];
}
type XmlNode = XmlElement | { text: string };

function isElement(node: XmlNode): node is XmlElement {
  return 'name' in node;
}

const ATTR_RE = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Minimal, forgiving XML parser sufficient for Inkscape exports (no entities expansion needed). */
function parseXml(source: string): XmlElement {
  const root: XmlElement = { name: '#root', attrs: [], children: [] };
  const stack: XmlElement[] = [root];
  let i = 0;
  const len = source.length;
  while (i < len) {
    const lt = source.indexOf('<', i);
    if (lt === -1) break;
    if (lt > i) {
      const text = source.slice(i, lt);
      if (text.trim()) stack[stack.length - 1]?.children.push({ text });
    }
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4);
      if (end === -1) throw new Error('Unterminated XML comment');
      i = end + 3;
      continue;
    }
    if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt);
      if (end === -1) throw new Error('Unterminated CDATA');
      i = end + 3;
      continue;
    }
    if (source.startsWith('<?', lt)) {
      const end = source.indexOf('?>', lt);
      if (end === -1) throw new Error('Unterminated processing instruction');
      i = end + 2;
      continue;
    }
    if (source.startsWith('<!', lt)) {
      const end = source.indexOf('>', lt);
      if (end === -1) throw new Error('Unterminated declaration');
      i = end + 1;
      continue;
    }
    // Find tag end, respecting quoted attribute values.
    let j = lt + 1;
    let quote = '';
    while (j < len) {
      const ch = source.charAt(j);
      if (quote) {
        if (ch === quote) quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        break;
      }
      j++;
    }
    if (j >= len) throw new Error('Unterminated XML tag');
    const raw = source.slice(lt + 1, j);
    i = j + 1;
    if (raw.startsWith('/')) {
      const name = raw.slice(1).trim();
      const top = stack.pop();
      if (!top || top.name !== name) throw new Error(`Mismatched closing tag </${name}>`);
      continue;
    }
    const selfClosing = raw.endsWith('/');
    const body = selfClosing ? raw.slice(0, -1) : raw;
    const nameMatch = /^[^\s/>]+/.exec(body);
    if (!nameMatch) throw new Error('Malformed XML tag');
    const element: XmlElement = { name: nameMatch[0], attrs: [], children: [] };
    ATTR_RE.lastIndex = nameMatch[0].length;
    let m: RegExpExecArray | null;
    while ((m = ATTR_RE.exec(body)) !== null) {
      element.attrs.push([m[1] ?? '', m[2] ?? m[3] ?? '']);
    }
    stack[stack.length - 1]?.children.push(element);
    if (!selfClosing) stack.push(element);
  }
  if (stack.length !== 1) throw new Error(`Unclosed XML element <${stack[stack.length - 1]?.name}>`);
  return root;
}

function getAttr(node: XmlElement, name: string): string | undefined {
  return node.attrs.find(([k]) => k === name)?.[1];
}

function indexIds(node: XmlElement, map: Map<string, XmlElement>): void {
  const id = getAttr(node, 'id');
  if (id) map.set(id, node);
  for (const child of node.children) if (isElement(child)) indexIds(child, map);
}

function findLayer(node: XmlElement): XmlElement | undefined {
  if (node.name === 'g' && getAttr(node, 'id') === 'layer1') return node;
  for (const child of node.children) {
    if (!isElement(child)) continue;
    const found = findLayer(child);
    if (found) return found;
  }
  return undefined;
}

const DROPPED_ATTRS = new Set(['id', 'xml:space']);

function keepAttr(name: string): boolean {
  // Drop editor metadata (inkscape:*, sodipodi:*, xlink:*) and ids (avoid duplicate IDs on a page).
  return !DROPPED_ATTRS.has(name) && !name.includes(':');
}

function serializeAttrs(list: Array<[string, string]>): string {
  return list.map(([k, v]) => ` ${k}="${v}"`).join('');
}

function serialize(node: XmlNode, ids: Map<string, XmlElement>, trail: Set<XmlElement>): string {
  if (!isElement(node)) return node.text;
  // Namespaced editor-only elements (sodipodi:namedview, inkscape:path-effect...) are dropped.
  if (node.name.includes(':') || node.name === 'title' || node.name === 'desc' || node.name === 'metadata') return '';
  if (trail.has(node)) return '';
  trail.add(node);
  try {
    if (node.name === 'use') {
      // Inline <use> clones so we can strip every id without breaking references.
      const href = getAttr(node, 'xlink:href') ?? getAttr(node, 'href') ?? '';
      const target = href.startsWith('#') ? ids.get(href.slice(1)) : undefined;
      if (!target) return '';
      const x = Number(getAttr(node, 'x') ?? 0) || 0;
      const y = Number(getAttr(node, 'y') ?? 0) || 0;
      const transforms = [getAttr(node, 'transform'), x || y ? `translate(${x},${y})` : undefined].filter(Boolean);
      const extra = node.attrs.filter(
        ([k]) => keepAttr(k) && !['x', 'y', 'width', 'height', 'href', 'transform'].includes(k),
      );
      const transformAttr = transforms.length ? ` transform="${transforms.join(' ')}"` : '';
      return `<g${transformAttr}${serializeAttrs(extra)}>${serialize(target, ids, trail)}</g>`;
    }
    const kept = node.attrs.filter(([k]) => keepAttr(k));
    const inner = node.children.map((c) => serialize(c, ids, trail)).join('');
    if (inner === '' && node.name !== 'g') return `<${node.name}${serializeAttrs(kept)}/>`;
    return `<${node.name}${serializeAttrs(kept)}>${inner}</${node.name}>`;
  } finally {
    trail.delete(node);
  }
}

/**
 * Extracts the `<g id="layer1">` artwork from a raw Inkscape tile SVG into a clean,
 * self-contained `<g transform="translate(0,-652.36216)">…</g>` string:
 *  - every `id=` attribute is removed (identical tiles can repeat on one HTML page),
 *  - `<use>` clones are inlined (so removing ids never breaks references),
 *  - Inkscape/Sodipodi metadata attributes & elements are stripped.
 */
export function extractTileFaceMarkup(rawSvg: string): string {
  const root = parseXml(rawSvg);
  const layer = findLayer(root);
  if (!layer) throw new Error('extractTileFaceMarkup: no <g id="layer1"> found in SVG');
  const ids = new Map<string, XmlElement>();
  indexIds(root, ids);
  return serialize(layer, ids, new Set());
}

/** Builds a `TileFaceMap` from raw SVG sources keyed by tile code (e.g. loaded via fetch or fs). */
export function buildTileFaceMap(rawByTile: Record<FaceTileCode, string>): TileFaceMap {
  const out = {} as TileFaceMap;
  for (const [code, raw] of Object.entries(rawByTile) as Array<[FaceTileCode, string]>) {
    out[code] = extractTileFaceMarkup(raw);
  }
  return out;
}

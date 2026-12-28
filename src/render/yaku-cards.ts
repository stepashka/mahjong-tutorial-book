/**
 * Shared Yaku card renderer used by the book's `yaku_catalog` appendix block and the
 * Expanded Visual Yaku & Scoring Reference Booklet.
 */
import type { UiLocale, YakuCatalogContent, YakuEntry, YakuLocale, YakuTier } from '../schema/index.js';
import { type HandBracket, type TileFaceMap, renderHandSvg, renderSingleTileSvg, renderTileRowSvg } from '../svg/index.js';
import { parseTileDsl } from '../tiles/index.js';
import { escapeHtml, formatInline } from './text.js';

const md = formatInline;

export interface YakuRenderData {
  catalog: YakuCatalogContent;
  /** Yaku locale strings with `{names}` already interpolated. */
  locale: YakuLocale;
}

export interface YakuCardOptions {
  tileWidth?: number;
  /** Scope used in error messages (e.g. `en/yaku.yaml`). */
  scope?: string;
}

export function yakuEntryStrings(data: YakuRenderData, id: string, scope = 'yaku.yaml'): { name: string; summary: string; tip?: string } {
  const s = data.locale.entries[id];
  if (!s) throw new Error(`[${scope}] missing entry for yaku "${id}"`);
  return s;
}

/** "Closed 2 han · Open 1 han", "Closed 1 han" or "Yakuman" / "Yakuman ×2". */
export function yakuHanText(entry: YakuEntry, locale: YakuLocale): string {
  const b = locale.badges;
  if (entry.tier === 'yakuman' || entry.closedHan >= 13) {
    const times = Math.floor(entry.closedHan / 13);
    return times > 1 ? `${b.yakumanLabel} ×${times}` : b.yakumanLabel;
  }
  const closed = `${b.closedLabel} ${entry.closedHan} ${b.hanLabel}`;
  return entry.openHan === null ? closed : `${closed} · ${b.openLabel} ${entry.openHan} ${b.hanLabel}`;
}

function chip(label: string, art = '', className = ''): string {
  return `<span class="yaku-chip${className ? ` ${className}` : ''}">${art ? `<span class="yaku-chip-art">${art}</span>` : ''}<span>${md(label)}</span></span>`;
}

function conditionChips(faces: TileFaceMap, ui: UiLocale, entry: YakuEntry, locale: YakuLocale): string {
  const b = locale.badges;
  const out: string[] = [];
  if (entry.isRiichi) out.push(chip(b.riichiLabel ?? 'Riichi', '', 'chip-riichi'));
  if (entry.isIppatsu) out.push(chip(b.ippatsuLabel ?? 'Ippatsu'));
  if (entry.winType) out.push(chip(ui.drawnLabels[entry.winType], '', 'chip-win'));
  if (entry.seatWind) out.push(chip(b.seatWindLabel ?? 'Jikaze', renderSingleTileSvg(faces, entry.seatWind, { width: 16, label: b.seatWindLabel ?? 'Jikaze' })));
  if (entry.roundWind) out.push(chip(b.roundWindLabel ?? 'Bakaze', renderSingleTileSvg(faces, entry.roundWind, { width: 16, label: b.roundWindLabel ?? 'Bakaze' })));
  if (entry.doraIndicators?.length) {
    out.push(chip(b.doraLabel ?? 'Dora', renderTileRowSvg(faces, entry.doraIndicators.map((tile) => ({ tile })), { tileWidth: 16, gap: 2 })));
  }
  if (entry.uraDoraIndicators?.length) {
    out.push(chip(b.uraDoraLabel ?? 'Ura-dora', renderTileRowSvg(faces, entry.uraDoraIndicators.map((tile) => ({ tile })), { tileWidth: 16, gap: 2 })));
  }
  return out.length ? `<div class="yaku-conds">${out.join('')}</div>` : '';
}

/** One Yaku card: names, Open OK / Closed Only pill, han pill, 1-line rule, full hand diagram. */
export function renderYakuCard(faces: TileFaceMap, ui: UiLocale, data: YakuRenderData, entry: YakuEntry, options: YakuCardOptions = {}): string {
  const scope = options.scope ?? 'yaku.yaml';
  const s = yakuEntryStrings(data, entry.id, scope);
  const b = data.locale.badges;
  const parsed = parseTileDsl(entry.dsl);
  const brackets: HandBracket[] | undefined = entry.brackets?.map((br) => {
    const label = data.locale.bracketLabels?.[br.labelKey];
    if (!label) throw new Error(`[${scope}] bracketLabels is missing "${br.labelKey}" (yaku "${entry.id}")`);
    return { startIndex: br.startIndex, endIndex: br.endIndex, label, color: br.color };
  });
  const show = entry.showCaptions ?? false;
  const hand = renderHandSvg(faces, parsed, {
    tileWidth: options.tileWidth ?? 30,
    captions: show ? ui.tileCaptions : undefined,
    showCaptions: show,
    drawnLabel: parsed.drawn ? ui.drawnLabels[parsed.drawn.kind] : undefined,
    brackets,
    label: `${entry.japanese} ${entry.romaji} – ${s.name}`,
  });
  const closedOnly = entry.openHan === null;
  return (
    `<article class="yaku-card tier-${entry.tier}" data-yaku="${escapeHtml(entry.id)}">` +
    `<header class="yaku-head"><div class="yaku-names">` +
    `<span class="yaku-jp" lang="ja">${escapeHtml(entry.japanese)}</span><span class="yaku-romaji">${escapeHtml(entry.romaji)}</span>` +
    `<h4 class="yaku-name">${md(s.name)}</h4></div>` +
    `<div class="yaku-pills"><span class="yaku-pill ${closedOnly ? 'pill-closed' : 'pill-open'}">${md(closedOnly ? b.closedOnly : b.openOk)}</span>` +
    `<span class="yaku-pill pill-han${entry.tier === 'yakuman' ? ' pill-yakuman' : ''}">${md(yakuHanText(entry, data.locale))}</span></div></header>` +
    `<p class="yaku-summary">${md(s.summary)}</p>` +
    `<div class="art yaku-hand">${hand}</div>` +
    conditionChips(faces, ui, entry, data.locale) +
    (s.tip ? `<p class="yaku-tip">${b.tipLabel ? `<span class="yaku-tip-label">${md(b.tipLabel)}</span> ` : ''}${md(s.tip)}</p>` : '') +
    `</article>`
  );
}

/** Groups the catalog by tier (in the order given) and renders a titled section per tier. */
export function renderYakuTiers(
  faces: TileFaceMap,
  ui: UiLocale,
  data: YakuRenderData,
  tiers: readonly YakuTier[],
  options: YakuCardOptions & { headingLevel?: 3 | 2; columns?: 1 | 2 } = {},
): string {
  const h = options.headingLevel ?? 3;
  const cols = options.columns ?? 2;
  return tiers
    .map((tier) => {
      const entries = data.catalog.yaku.filter((y) => y.tier === tier);
      if (entries.length === 0) return '';
      const intro = data.locale.tierIntros?.[tier];
      return (
        `<section class="yaku-tier tier-${tier}" data-tier="${tier}">` +
        `<h${h} class="yaku-tier-title"><span class="yaku-tier-count">${entries.length}</span>${md(data.locale.tierTitles[tier])}</h${h}>` +
        (intro ? `<p class="yaku-tier-intro">${md(intro)}</p>` : '') +
        `<div class="yaku-cards cols-${cols}">${entries.map((e) => renderYakuCard(faces, ui, data, e, options)).join('')}</div></section>`
      );
    })
    .join('');
}

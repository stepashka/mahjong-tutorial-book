/**
 * Chapter block renderers: each content block -> print-ready HTML fragment with inline SVG.
 */
import type { BlockOf, ChapterBlock, GlossaryLocale, SupportedLang, UiLocale } from '../schema/index.js';
import { YAKU_TIERS } from '../schema/index.js';
import {
  type DoraCycleLabels,
  type HandBracket,
  type TableSetupConfig,
  type TenbouLabels,
  type TenbouValue,
  type TileFaceMap,
  type TileRowItem,
  renderDoraCycleSvg,
  renderHandSvg,
  renderSingleTileSvg,
  renderTableSetupSvg,
  renderTenbouSticksSvg,
  renderTileRowSvg,
  renderWallAndDoraSvg,
  renderWallBuildSequenceSvg,
} from '../svg/index.js';
import { type TileCode, normalizeTile, parseTileDsl } from '../tiles/index.js';
import { pictogramSvg } from './icons.js';
import type { ChapterStrings } from './strings.js';
import { escapeHtml, formatInline } from './text.js';
import { type YakuRenderData, renderYakuTiers } from './yaku-cards.js';

export interface BlockContext {
  faces: TileFaceMap;
  ui: UiLocale;
  strings: ChapterStrings;
  /** Chapter-level default for helper captions under tiles. */
  showTileCaptions: boolean;
  /** Document language (used for locale-aware sorting, e.g. the glossary). */
  lang?: SupportedLang;
  /** Yaku catalog + localized yaku strings, required by `yaku_catalog` blocks. */
  yaku?: YakuRenderData;
  /** Localized glossary, required by `glossary_block` blocks. */
  glossary?: GlossaryLocale;
}

/** Localized helper caption for a tile (exact code first, then its plain counterpart). */
export function tileCaption(ui: UiLocale, tile: TileCode): string | undefined {
  if (tile === 'b') return undefined;
  return ui.tileCaptions[tile] ?? ui.tileCaptions[normalizeTile(tile)];
}

function captionMap(ui: UiLocale): Partial<Record<string, string>> {
  return ui.tileCaptions;
}

const md = formatInline;

function figure(art: string, opts: { title?: string; caption?: string; className?: string } = {}): string {
  return (
    `<figure class="figure${opts.className ? ` ${opts.className}` : ''}">` +
    (opts.title ? `<div class="figure-title">${md(opts.title)}</div>` : '') +
    `<div class="art">${art}</div>` +
    (opts.caption ? `<figcaption>${md(opts.caption)}</figcaption>` : '') +
    `</figure>`
  );
}

function listHtml(items: readonly string[], ordered = false, className = ''): string {
  const tag = ordered ? 'ol' : 'ul';
  return `<${tag}${className ? ` class="${className}"` : ''}>${items.map((i) => `<li>${md(i)}</li>`).join('')}</${tag}>`;
}

function tileRowItems(ctx: BlockContext, items: BlockOf<'tile_row'>['items'], show: boolean): TileRowItem[] {
  return items.map((item) => {
    const out: TileRowItem = { tile: item.tile };
    const caption = item.captionKey ? ctx.strings.text(item.captionKey) : show ? tileCaption(ctx.ui, item.tile) : undefined;
    if (caption) out.caption = caption;
    if (item.subcaptionKey) out.subcaption = ctx.strings.text(item.subcaptionKey);
    if (item.badgeKey) out.badge = ctx.strings.text(item.badgeKey);
    if (item.highlighted) out.highlighted = true;
    if (item.rotated) out.rotated = true;
    if (item.dimmed) out.dimmed = true;
    if (item.gapBefore !== undefined) out.gapBefore = item.gapBefore;
    return out;
  });
}

function simpleTileRow(ctx: BlockContext, tiles: readonly TileCode[], show: boolean, tileWidth = 40): string {
  const items: TileRowItem[] = tiles.map((tile) => {
    const caption = show ? tileCaption(ctx.ui, tile) : undefined;
    return caption ? { tile, caption } : { tile };
  });
  return renderTileRowSvg(ctx.faces, items, { tileWidth });
}

function handSvg(ctx: BlockContext, dsl: string, opts: { tileWidth?: number; show: boolean; drawnLabel?: string; brackets?: HandBracket[] }): string {
  const parsed = parseTileDsl(dsl);
  const drawnLabel = opts.drawnLabel ?? (parsed.drawn ? ctx.ui.drawnLabels[parsed.drawn.kind] : undefined);
  return renderHandSvg(ctx.faces, parsed, {
    tileWidth: opts.tileWidth ?? 40,
    captions: opts.show ? captionMap(ctx.ui) : undefined,
    showCaptions: opts.show,
    drawnLabel,
    brackets: opts.brackets,
  });
}

function requireLabel(map: Record<string, string>, key: string, scope: string): string {
  const v = map[key];
  if (v === undefined) throw new Error(`[${scope}] label map is missing "${key}"`);
  return v;
}

// ---------------------------------------------------------------------------

function renderTenbou(ctx: BlockContext, block: BlockOf<'tenbou_diagram'>): string {
  let labels: TenbouLabels = {};
  if (block.labelsKey) {
    const map = ctx.strings.map(block.labelsKey);
    const values: Partial<Record<TenbouValue, string>> = {};
    const nicknames: Partial<Record<TenbouValue, string>> = {};
    for (const v of [10000, 5000, 1000, 100] as const) {
      if (map[`value${v}`]) values[v] = map[`value${v}`];
      if (map[`nickname${v}`]) nicknames[v] = map[`nickname${v}`];
    }
    labels = { title: map.title, values, nicknames };
  } else if (ctx.ui.tenbouLabels) {
    labels = ctx.ui.tenbouLabels;
  }
  const c = block.counts;
  const counts: Partial<Record<TenbouValue, number>> | undefined = c
    ? {
        ...(c.tenThousand !== undefined ? { 10000: c.tenThousand } : {}),
        ...(c.fiveThousand !== undefined ? { 5000: c.fiveThousand } : {}),
        ...(c.oneThousand !== undefined ? { 1000: c.oneThousand } : {}),
        ...(c.oneHundred !== undefined ? { 100: c.oneHundred } : {}),
      }
    : undefined;
  return figure(renderTenbouSticksSvg(labels, { stickLength: 260, counts }), {
    title: ctx.strings.optText(block.titleKey),
    caption: ctx.strings.optText(block.captionKey),
    className: 'figure-tenbou',
  });
}

function renderDeadWall(ctx: BlockContext, block: BlockOf<'dead_wall_diagram'>): string {
  const map = ctx.strings.map(block.labelsKey);
  const scope = `${ctx.strings.scope}:${block.labelsKey}`;
  const svg = renderWallAndDoraSvg(ctx.faces, {
    doraIndicator: block.doraIndicator,
    tileWidth: 38,
    deadWallLabel: requireLabel(map, 'deadWall', scope),
    doraIndicatorLabel: requireLabel(map, 'doraIndicator', scope),
    replacementLabel: requireLabel(map, 'replacement', scope),
    liveWallArrowLabel: requireLabel(map, 'liveWall', scope),
    kanDoraLabel: map.kanDora,
    doraLabel: map.dora,
  });
  return figure(svg, { title: ctx.strings.optText(block.titleKey), caption: ctx.strings.optText(block.captionKey) });
}

function renderDoraCycle(ctx: BlockContext, block: BlockOf<'dora_cycle_diagram'>): string {
  const map = ctx.strings.map(block.labelsKey);
  const scope = `${ctx.strings.scope}:${block.labelsKey}`;
  const labels: DoraCycleLabels = {
    title: map.title,
    numbersTitle: requireLabel(map, 'numbersTitle', scope),
    windsTitle: requireLabel(map, 'windsTitle', scope),
    dragonsTitle: requireLabel(map, 'dragonsTitle', scope),
    indicatorLabel: map.indicator,
    doraLabel: map.dora,
    numbersWrapLabel: map.numbersWrap,
    tileWidth: 34,
  };
  if (map.east && map.south && map.west && map.north) labels.windNames = [map.east, map.south, map.west, map.north];
  if (map.white && map.green && map.red) labels.dragonNames = [map.white, map.green, map.red];
  return figure(renderDoraCycleSvg(ctx.faces, labels), { title: ctx.strings.optText(block.titleKey), caption: ctx.strings.optText(block.captionKey) });
}

function renderMnemonicGrid(ctx: BlockContext, block: BlockOf<'mnemonic_grid'>): string {
  const cols = block.columns ?? 3;
  const cards = block.items
    .map((item) => {
      const name = ctx.strings.text(item.nameKey);
      const reading = item.readingKey ? ctx.strings.text(item.readingKey) : undefined;
      const tile = renderSingleTileSvg(ctx.faces, item.tile, { width: 40, label: name });
      return (
        `<div class="mnemonic-card"><div class="mnemonic-tile">${tile}</div><div class="mnemonic-text">` +
        `<div class="mnemonic-name">${md(name)}</div>` +
        (reading ? `<div class="mnemonic-reading">${md(reading)}</div>` : '') +
        `<p class="mnemonic-hint">${md(ctx.strings.text(item.mnemonicKey))}</p></div></div>`
      );
    })
    .join('');
  return (
    `<section class="block mnemonic-grid">` +
    (block.titleKey ? `<h3 class="block-title">${md(ctx.strings.text(block.titleKey))}</h3>` : '') +
    (block.introKey ? `<p>${md(ctx.strings.text(block.introKey))}</p>` : '') +
    `<div class="mnemonic-cards cols-${cols}">${cards}</div></section>`
  );
}

function renderBoxInventory(ctx: BlockContext, block: BlockOf<'box_inventory'>): string {
  const cards = block.items
    .map((item) => {
      const name = ctx.strings.text(item.nameKey);
      let art: string;
      if (item.icon) art = pictogramSvg(ctx.faces, item.icon, undefined, name);
      else if (item.tiles) art = simpleTileRow(ctx, item.tiles, false, 26);
      else art = renderSingleTileSvg(ctx.faces, item.tile ?? 'b', { width: 30, label: name });
      return (
        `<div class="inventory-card"><div class="inventory-top"><div class="inventory-art">${art}</div>` +
        `<div class="inventory-head"><span class="inventory-name">${md(name)}</span>` +
        `<span class="inventory-count">${md(ctx.strings.text(item.countKey))}</span></div></div>` +
        `<p class="inventory-desc">${md(ctx.strings.text(item.descKey))}</p></div>`
      );
    })
    .join('');
  return (
    `<section class="block inventory">` +
    (block.titleKey ? `<h3 class="block-title">${md(ctx.strings.text(block.titleKey))}</h3>` : '') +
    `<div class="inventory-cards">${cards}</div></section>`
  );
}

function renderTable(ctx: BlockContext, block: BlockOf<'table'>): string {
  const headers = ctx.strings.list(block.headersKey);
  const rows = ctx.strings.table(block.rowsKey);
  rows.forEach((row, i) => {
    if (row.length !== headers.length) {
      throw new Error(`[${ctx.strings.scope}] table "${block.rowsKey}" row ${i + 1} has ${row.length} cells, expected ${headers.length}`);
    }
  });
  return (
    `<figure class="block table-block">` +
    (block.titleKey ? `<div class="figure-title">${md(ctx.strings.text(block.titleKey))}</div>` : '') +
    `<table><thead><tr>${headers.map((h) => `<th>${md(h)}</th>`).join('')}</tr></thead>` +
    `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` +
    (block.captionKey ? `<figcaption>${md(ctx.strings.text(block.captionKey))}</figcaption>` : '') +
    `</figure>`
  );
}

function renderTrainingGame(ctx: BlockContext, block: BlockOf<'training_game'>): string {
  const L = ctx.ui.trainingGameLabels;
  const s = ctx.strings;
  const example = block.exampleHandDsl
    ? figure(handSvg(ctx, block.exampleHandDsl, { show: ctx.showTileCaptions, tileWidth: 34 }), { caption: s.optText(block.exampleCaptionKey), className: 'figure-compact' })
    : '';
  return (
    `<section class="block training-game" id="game-${escapeHtml(block.id)}">` +
    `<header class="training-head"><span class="training-badge">${md(L.heading)}</span>` +
    `<h3>${md(s.text(block.titleKey))}</h3>` +
    (block.subtitleKey ? `<p class="training-subtitle">${md(s.text(block.subtitleKey))}</p>` : '') +
    `</header>` +
    `<dl class="training-facts"><div><dt>${md(L.players)}</dt><dd>${md(s.text(block.playersKey))}</dd></div>` +
    `<div><dt>${md(L.goal)}</dt><dd>${md(s.text(block.goalKey))}</dd></div></dl>` +
    `<div class="training-cols"><div><h4>${md(L.setup)}</h4>${listHtml(block.setupKeys.map((k) => s.text(k)), true)}</div>` +
    `<div><h4>${md(L.rules)}</h4>${listHtml(block.rulesKeys.map((k) => s.text(k)))}</div></div>` +
    `<div class="training-win"><span class="training-win-label">${md(L.winCondition)}</span> ${md(s.text(block.winConditionKey))}</div>` +
    example +
    `</section>`
  );
}

function renderPuzzleSet(ctx: BlockContext, block: BlockOf<'puzzle_set'>): string {
  const L = ctx.ui.puzzleLabels;
  const s = ctx.strings;
  const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
  const items = block.puzzles
    .map((p, i) => {
      const show = p.showCaptions ?? ctx.showTileCaptions;
      let art = '';
      if (p.handDsl) art += handSvg(ctx, p.handDsl, { show, tileWidth: 34 });
      if (p.tiles) art += simpleTileRow(ctx, p.tiles, show, 34);
      let choicesHtml = '';
      if (p.choices && p.choices.length > 0) {
        const cards = p.choices.map((c, ci) => {
          const letter = CHOICE_LETTERS[ci] ?? String(ci + 1);
          let choiceTile = '';
          if (c.tile) choiceTile = renderSingleTileSvg(ctx.faces, c.tile, { width: 34, label: letter });
          else if (c.tiles) choiceTile = simpleTileRow(ctx, c.tiles, false, 28);
          const displayLabel = c.label && c.label.trim().toUpperCase() !== letter ? `<span class="choice-label">${md(c.label)}</span>` : '';
          return (
            `<div class="puzzle-choice">` +
            `<span class="choice-letter">${letter}</span>` +
            `<div class="choice-art">${choiceTile}</div>` +
            displayLabel +
            `</div>`
          );
        }).join('');
        choicesHtml = `<div class="puzzle-choices">${cards}</div>`;
      }
      return (
        `<li class="puzzle" id="puzzle-${escapeHtml(block.id)}-${escapeHtml(p.id)}" data-question-type="${escapeHtml(p.questionType ?? 'general')}">` +
        `<div class="puzzle-number">${md(L.questionPrefix)} ${i + 1}</div>` +
        `<p class="puzzle-prompt">${md(s.text(p.promptKey))}</p>` +
        (art ? `<div class="art puzzle-art">${art}</div>` : '') +
        choicesHtml +
        `</li>`
      );
    })
    .join('');
  const separate = L.separateAnswerKeyNote;
  let answerBox: string;
  if (separate) {
    answerBox = `<aside class="answer-key-note"><span class="answer-key-note-icon" aria-hidden="true">✦</span> ${md(separate)}</aside>`;
  } else {
    const answers = block.puzzles
      .map((p, i) => `<li><span class="answer-num">${i + 1}.</span> <strong>${md(s.text(p.answerKey))}</strong> — ${md(s.text(p.explanationKey))}</li>`)
      .join('');
    answerBox =
      `<aside class="answer-key">${L.showAnswerHint ? `<div class="answer-hint">${md(L.showAnswerHint)}</div>` : ''}` +
      `<div class="answer-flip"><div class="answer-title">${md(L.answerKeyHeading)}</div><ol class="answers">${answers}</ol></div></aside>`;
  }
  return (
    `<section class="block puzzle-set" id="puzzles-${escapeHtml(block.id)}">` +
    `<header class="puzzle-head"><span class="puzzle-badge">${md(L.heading)}</span><h3>${md(s.text(block.titleKey))}</h3></header>` +
    (block.introKey ? `<p class="puzzle-intro">${md(s.text(block.introKey))}</p>` : '') +
    `<ol class="puzzles">${items}</ol>` +
    answerBox +
    `</section>`
  );
}

function renderYakuCatalog(ctx: BlockContext, block: BlockOf<'yaku_catalog'>): string {
  if (!ctx.yaku) throw new Error('yaku_catalog block needs content/yaku-catalog.yaml and locales/{lang}/yaku.yaml');
  return (
    `<section class="block yaku-catalog">` +
    (block.titleKey ? `<h2>${md(ctx.strings.text(block.titleKey))}</h2>` : '') +
    (block.introKey ? `<p>${md(ctx.strings.text(block.introKey))}</p>` : '') +
    renderYakuTiers(ctx.faces, ctx.ui, ctx.yaku, block.tiers ?? YAKU_TIERS, { tileWidth: 28, columns: 1, scope: `${ctx.lang ?? '?'}/yaku.yaml` }) +
    `</section>`
  );
}

/** Glossary entries sorted alphabetically for the document language (EN A–Z, RU А–Я, FR A–Z). */
export function sortGlossaryEntries<T extends { term: string }>(entries: readonly T[], lang: string): T[] {
  return [...entries].sort((a, b) => a.term.localeCompare(b.term, lang, { sensitivity: 'base' }));
}

function renderGlossary(ctx: BlockContext, block: BlockOf<'glossary_block'>): string {
  const g = ctx.glossary;
  if (!g) throw new Error('glossary_block needs locales/{lang}/glossary.yaml');
  const stepLabel = g.stepLabel ?? ctx.ui.stepLabel;
  const items = sortGlossaryEntries(g.entries, ctx.lang ?? 'en')
    .map(
      (e) =>
        `<div class="glossary-entry" id="term-${escapeHtml(e.id)}"><dt><span class="glossary-term">${md(e.term)}</span>` +
        (e.reading ? ` <span class="glossary-reading">${md(e.reading)}</span>` : '') +
        (e.introducedStep !== undefined ? ` <span class="glossary-step">${md(stepLabel.replace(/\{n\}/g, String(e.introducedStep)))}</span>` : '') +
        `</dt><dd><span class="glossary-short">${md(e.shortMeaning)}</span> — ${md(e.definition)}</dd></div>`,
    )
    .join('');
  return (
    `<section class="block glossary">` +
    (block.titleKey ? `<h2>${md(ctx.strings.text(block.titleKey))}</h2>` : '') +
    (block.introKey ? `<p>${md(ctx.strings.text(block.introKey))}</p>` : '') +
    `<dl class="glossary-list">${items}</dl></section>`
  );
}

function renderTableSetup(ctx: BlockContext, block: BlockOf<'table_setup'>): string {
  const labels = ctx.strings.map(block.labelsKey);
  const cfg: TableSetupConfig = {
    mode: block.mode,
    labels,
    seatLabels: (labels.seat0 && labels.seat1 && labels.seat2 && labels.seat3)
      ? [labels.seat0, labels.seat1, labels.seat2, labels.seat3]
      : undefined,
    handCount: block.handCount,
    openHands: block.openHands,
    bottomHand: block.bottomHand,
    pileLabel: labels.pileLabel,
    callKind: block.callKind,
    callerFrom: block.callerFrom,
    meldTiles: block.meldTiles,
    doraIndicator: block.doraIndicator,
  };
  const svg = renderTableSetupSvg(ctx.faces, cfg);
  return figure(svg, { title: ctx.strings.optText(block.titleKey), caption: ctx.strings.optText(block.captionKey), className: 'figure-table-setup' });
}

function renderWallBuildStrip(ctx: BlockContext, block: BlockOf<'wall_build_strip'>): string {
  const labels = ctx.strings.map(block.labelsKey);
  const svg = renderWallBuildSequenceSvg(ctx.faces, { labels });
  return figure(svg, { title: ctx.strings.optText(block.titleKey), caption: ctx.strings.optText(block.captionKey), className: 'figure-wall-strip' });
}

/** Renders one block to HTML. */
export function renderBlock(ctx: BlockContext, block: ChapterBlock): string {
  const s = ctx.strings;
  switch (block.type) {
    case 'heading':
      return `<h${block.level}>${md(s.text(block.textKey))}</h${block.level}>`;
    case 'paragraph':
      return `<p>${md(s.text(block.textKey))}</p>`;
    case 'list':
      return listHtml(s.list(block.itemsKey), block.ordered ?? false, 'prose-list');
    case 'callout': {
      const body = block.bodyKeys
        .map((k) => {
          const v = s.raw(k);
          return Array.isArray(v) ? listHtml(s.list(k)) : `<p>${md(s.text(k))}</p>`;
        })
        .join('');
      return (
        `<aside class="callout callout-${block.variant}"><div class="callout-label">${md(ctx.ui.calloutLabels[block.variant])}</div>` +
        `<div class="callout-title">${md(s.text(block.titleKey))}</div>${body}</aside>`
      );
    }
    case 'tile_row': {
      const show = block.showCaptions ?? ctx.showTileCaptions;
      const svg = renderTileRowSvg(ctx.faces, tileRowItems(ctx, block.items, show), { tileWidth: block.tileWidth ?? 40, wrapAfter: block.wrapAfter });
      return figure(svg, { title: s.optText(block.titleKey), caption: s.optText(block.captionKey) });
    }
    case 'hand_diagram': {
      const show = block.showCaptions ?? ctx.showTileCaptions;
      const brackets = block.brackets?.map((b) => ({ startIndex: b.startIndex, endIndex: b.endIndex, label: s.text(b.labelKey), color: b.color }));
      const svg = handSvg(ctx, block.dsl, { tileWidth: block.tileWidth, show, drawnLabel: s.optText(block.drawnLabelKey), brackets });
      return figure(svg, { title: s.optText(block.titleKey), caption: s.optText(block.captionKey) });
    }
    case 'mnemonic_grid':
      return renderMnemonicGrid(ctx, block);
    case 'box_inventory':
      return renderBoxInventory(ctx, block);
    case 'tenbou_diagram':
      return renderTenbou(ctx, block);
    case 'dead_wall_diagram':
      return renderDeadWall(ctx, block);
    case 'dora_cycle_diagram':
      return renderDoraCycle(ctx, block);
    case 'table':
      return renderTable(ctx, block);
    case 'training_game':
      return renderTrainingGame(ctx, block);
    case 'puzzle_set':
      return renderPuzzleSet(ctx, block);
    case 'yaku_catalog':
      return renderYakuCatalog(ctx, block);
    case 'glossary_block':
      return renderGlossary(ctx, block);
    case 'table_setup':
      return renderTableSetup(ctx, block);
    case 'wall_build_strip':
      return renderWallBuildStrip(ctx, block);
    default: {
      const never: never = block;
      throw new Error(`Unknown block type ${JSON.stringify(never)}`);
    }
  }
}

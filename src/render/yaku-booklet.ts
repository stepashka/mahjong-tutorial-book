/**
 * `renderYakuBookletHtml`: the Expanded Visual Yaku & Scoring Reference Booklet
 * (`dist/cheat-sheet-yaku-{lang}.pdf`), ~4–6 A4 pages:
 *   1. Tabletop Quick Start (tile & kanji decoder, Dora wrap-around, turn order & calls, tenbou)
 *   2. Illustrated Yaku Field Guide (cards grouped by tier with full 14-tile hands)
 *   3. Quick Scoring Reference (4P & 3P payouts, honba, tenpai/noten)
 */
import type { CheatSheetContent, CheatSheetLocale, GlossaryLocale, SupportedLang, UiLocale } from '../schema/index.js';
import {
  type DoraCycleLabels,
  type TileFaceMap,
  type TileRowItem,
  renderDoraCycleSvg,
  renderHandSvg,
  renderTenbouSticksSvg,
  renderTileRowSvg,
  renderWallAndDoraSvg,
} from '../svg/index.js';
import { type FaceTileCode, nextDoraTile } from '../tiles/index.js';
import { type LocalizedChapter } from './book.js';
import { hasPuzzles, renderAnswerKeyBodyHtml } from './answer-key.js';
import { fontFaceCss } from './fonts.js';
import { renderScorekeeperAndNotesHtml } from './scorekeeper.js';
import { yakuBookletCss } from './styles.js';
import { escapeHtml, formatInline } from './text.js';
import { type YakuRenderData, renderYakuTiers } from './yaku-cards.js';
import { sortGlossaryEntries } from './blocks.js';

const md = formatInline;

export interface YakuBookletRenderInput {
  lang: SupportedLang;
  content: CheatSheetContent;
  /** Cheat-sheet locale strings with `{names}` already interpolated. */
  locale: CheatSheetLocale;
  yaku: YakuRenderData;
  /** UI strings (tile captions, drawn labels, tenbou labels, page prefix). */
  ui: UiLocale;
  faces: TileFaceMap;
  fontBaseUrl: string;
  /** Optional glossary to embed at the end of the booklet. */
  glossary?: GlossaryLocale;
  /** Optional book chapters to embed the complete Step 1–11 Answer Key right inside the Wire-O Cheat Sheet! */
  chapters?: readonly LocalizedChapter[];
  /** Number of Family Match Scorekeeper pages to insert right before the Back Cover. */
  scorekeeperPages?: number;
}

const MANZU: readonly FaceTileCode[] = ['1m', '2m', '3m', '4m', '5m', '6m', '7m', '8m', '9m'];
const HONORS: readonly FaceTileCode[] = ['1z', '2z', '3z', '4z', '5z', '6z', '7z'];

function captionedRow(input: YakuBookletRenderInput, tiles: readonly FaceTileCode[], tileWidth: number): string {
  const items: TileRowItem[] = tiles.map((tile) => {
    const caption = input.ui.tileCaptions[tile];
    return caption ? { tile, caption } : { tile };
  });
  return renderTileRowSvg(input.faces, items, { tileWidth });
}

function table(title: string, headers: readonly string[], rows: readonly (readonly string[])[], scope: string): string {
  rows.forEach((r, i) => {
    if (r.length !== headers.length) throw new Error(`[${scope}] row ${i + 1} has ${r.length} cells, expected ${headers.length}`);
  });
  return (
    `<div class="yb-table"><div class="yb-table-title">${md(title)}</div>` +
    `<table><thead><tr>${headers.map((h) => `<th>${md(h)}</th>`).join('')}</tr></thead>` +
    `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  );
}

function doraBox(input: YakuBookletRenderInput): string {
  const map = input.locale.doraLabels;
  const labels: DoraCycleLabels = {
    numbersTitle: map.numbersTitle ?? '',
    windsTitle: map.windsTitle ?? '',
    dragonsTitle: map.dragonsTitle ?? '',
    indicatorLabel: map.indicator,
    doraLabel: map.dora,
    numbersWrapLabel: map.numbersWrap,
    tileWidth: 30,
  };
  if (map.east && map.south && map.west && map.north) labels.windNames = [map.east, map.south, map.west, map.north];
  if (map.white && map.green && map.red) labels.dragonNames = [map.white, map.green, map.red];
  let example: string;
  const ind = input.content.doraIndicator;
  if (map.deadWall && map.doraIndicator && map.replacement && map.liveWall) {
    example = renderWallAndDoraSvg(input.faces, {
      doraIndicator: ind,
      tileWidth: 26,
      deadWallLabel: map.deadWall,
      doraIndicatorLabel: map.doraIndicator,
      replacementLabel: map.replacement,
      liveWallArrowLabel: map.liveWall,
      kanDoraLabel: map.kanDora,
      doraLabel: map.dora,
    });
  } else {
    const items: TileRowItem[] = [
      map.indicator ? { tile: ind, caption: map.indicator } : { tile: ind },
      map.dora ? { tile: nextDoraTile(ind), caption: map.dora, highlighted: true, gapBefore: 26 } : { tile: nextDoraTile(ind), highlighted: true, gapBefore: 26 },
    ];
    example = renderTileRowSvg(input.faces, items, { tileWidth: 30 });
  }
  return (
    `<div class="yb-box wide yb-dora"><h3>${md(input.locale.doraCycleTitle)}</h3>` +
    `<div class="art">${renderDoraCycleSvg(input.faces, labels)}</div>` +
    `<div class="art" style="margin-top:2mm">${example}</div></div>`
  );
}

export function renderYakuBookletHtml(input: YakuBookletRenderInput): string {
  const { locale: L, ui } = input;
  const scope = `${input.lang}/cheat-sheet-yaku.yaml`;
  for (const tier of input.content.tiers) {
    if (!input.yaku.catalog.yaku.some((y) => y.tier === tier)) throw new Error(`[${scope}] tier "${tier}" has no yaku in content/yaku-catalog.yaml`);
  }

  const header =
    `<header class="doc-header"><div class="doc-header-text"><h1 class="doc-title">${md(L.docTitle)}</h1>` +
    `<p class="doc-subtitle">${md(L.docSubtitle)}</p></div><span class="doc-badge">${md(L.editionBadge)}</span></header>`;

  // Compact signature mini-tile motifs for the 1-Column Front Cover (all 30 pattern Yaku!)
  const COVER_MOTIFS: Record<string, string> = {
    riichi: '23p 88m + ron(4p)',
    'menzen-tsumo': '56s + tsumo(7s)',
    tanyao: '234m 456p 33p',
    pinfu: '234m 55m 23s + ron(4s)',
    yakuhai: '555z 666z 777z',
    iipeikou: '234m 234m',
    chiitoitsu: '11m 33m 55p 77p 22s 99s 66z',
    toitoi: '222m 888p 555z',
    'sanshoku-doujun': '345m 345p 345s',
    ittsuu: '123p 456p 789p',
    chanta: '123m 789p 11z',
    sanankou: '222m 555p 888s',
    'sanshoku-doukou': '222m 222p 222s',
    sankantsu: 'kan(1m,closed) kan(5p,left) kan(9s,across)',
    honroutou: '111m 999p 555z 11z',
    shousangen: '555z 666z 77z',
    honitsu: '123p 555p 11z 666z',
    junchan: '123m 789m 999s',
    ryanpeikou: '234m 234m 567p 567p',
    chinitsu: '123s 234s 555s 678s',
    'kokushi-musou': '19m 19p 19s 1234567z',
    suuankou: '111m 333p 555s 777p',
    daisangen: '555z 666z 777z',
    'chuuren-poutou': '111m 2345678m 999m',
    shousuushii: '111z 222z 333z 44z',
    daisuushii: '111z 222z 333z 444z',
    tsuuiisou: '111z 222z 555z 666z',
    chinroutou: '111m 999m 111p 999s',
    ryuuiisou: '234s 666s 888s 66z',
    suukantsu: 'kan(2m,closed) kan(5s,left) kan(8p,across) kan(7z,right)',
  };

  const TIMING_YAKU: Record<SupportedLang, string> = {
    en: '**Special timing wins:** **Ippatsu** (1H · win within 1 turn of Riichi) · **Double Riichi** (2H · Riichi on 1st turn) · **Haitei / Houtei** (1H · win on very last draw/discard) · **Rinshan** (1H · win on Kan draw) · **Chankan** (1H · rob a Kan) · **Tenhou / Chiihou** (★ Yakuman · win on initial deal).',
    ru: '**Особые яку по моменту победы:** **Иппацу** (1 хан · победа за 1 круг после Риичи) · **Двойное Риичи** (2 хан · в 1-й ход) · **Хайтэй / Хоутэй** (1 хан · на последней фишке/сбросе) · **Ринсян** (1 хан · с добора после Кана) · **Тянкан** (1 хан · ограбление Кана) · **Тэнхо / Тихо** (★ Якуман · победа с раздачи).',
    fr: '**Gains spéciaux de timing :** **Ippatsu** (1H · dans le tour du Riichi) · **Double Riichi** (2H · au 1er tour) · **Haitei / Houtei** (1H · toute dernière tuile/défausse) · **Rinshan** (1H · pioche après Kan) · **Chankan** (1H · voler un Kan) · **Tenhou / Chiihou** (★ Yakuman · main initiale).',
    de: '**Sonder-Yaku nach Zeitpunkt:** **Ippatsu** (1H · Sieg binnen 1 Runde nach Riichi) · **Doppel-Riichi** (2H · im 1. Zug) · **Haitei / Houtei** (1H · allerletzter Zug/Abwurf) · **Rinshan** (1H · nach Kan-Nachzug) · **Chankan** (1H · Kan rauben) · **Tenhou / Chiihou** (★ Yakuman · Starthand).',
  };

  // FRONT COVER (Page 1, exact 1 A4 page): Clean 1-COLUMN (1 Yaku per row!) with larger right-aligned mini SVG tiles!
  const yakuLocale = input.yaku.locale;
  const b = yakuLocale.badges;
  const coverLegend =
    `<div class="yb-cover-legend">` +
    `<span class="yb-leg-item"><span class="yb-ql-pill open">${escapeHtml(b.openOk)}</span></span>` +
    `<span class="yb-leg-item"><span class="yb-ql-pill closed">${escapeHtml(b.closedOnly)}</span></span>` +
    `<span class="yb-leg-note">${md(L.yakuGuideIntro)}</span>` +
    `</div>`;

  const quickListHtml = input.content.tiers
    .map((tier) => {
      const entries = input.yaku.catalog.yaku.filter((y) => y.tier === tier);
      if (entries.length === 0) return '';
      const rows = entries
        .map((y) => {
          const text = yakuLocale.entries[y.id];
          if (!text) return '';
          const hanText =
            y.tier === 'yakuman'
              ? '★'
              : y.openHan !== null && y.openHan !== y.closedHan
                ? `${y.closedHan}/${y.openHan}`
                : `${y.closedHan}`;
          const isClosedOnly = y.openHan === null;
          const motifDsl = COVER_MOTIFS[y.id] ?? y.dsl;
          // Use `| ` prefix cleanly for kan-only motifs
          const safeDsl = motifDsl.startsWith('kan(') ? `| ${motifDsl}` : motifDsl;
          const miniTiles = renderHandSvg(input.faces, safeDsl, { tileWidth: 18 });
          return (
            `<div class="yb-row ${isClosedOnly ? 'is-closed' : 'is-open'}">` +
            `<span class="yb-mc-han tier-${y.tier}">${escapeHtml(hanText)}</span>` +
            `<div class="yb-row-text">` +
            `<div class="yb-row-head"><span class="yb-mc-name">${md(text.name)} <span class="yb-ql-jp">${escapeHtml(y.japanese)}</span></span><span class="yb-ql-pill ${isClosedOnly ? 'closed' : 'open'}">${escapeHtml(isClosedOnly ? b.closedOnly : b.openOk)}</span></div>` +
            `<div class="yb-mc-desc">${md(text.summary)}</div>` +
            `</div>` +
            `<div class="yb-row-tiles">${miniTiles}</div>` +
            `</div>`
          );
        })
        .join('');
      return `<div class="yb-ql-tier tier-${tier}"><span>${md(yakuLocale.tierTitles[tier])}</span></div><div class="yb-row-list">${rows}</div>`;
    })
    .join('');

  const frontCoverYakuList =
    `<section class="yb-page yb-cover" data-page="yaku-cover">` +
    header +
    coverLegend +
    quickListHtml +
    `<div class="yb-timing-strip">${md(TIMING_YAKU[input.lang])}</div>` +
    `</section>`;

  const tenbou = renderTenbouSticksSvg({ ...(ui.tenbouLabels ?? {}), title: undefined }, { stickLength: 200 });

  const quickStartPage =
    `<section class="yb-page" data-page="quick-start">` +
    `<h2>${md(L.quickStartTitle)}</h2>` +
    `<div class="yb-grid">` +
    `<div class="yb-box wide yb-kanji"><h3>${md(L.kanjiDecoderTitle)}</h3>` +
    `<div class="art">${captionedRow(input, MANZU, 30)}</div><p class="yb-note">${md(L.kanjiManzuNote)}</p>` +
    `<div class="art" style="margin-top:2mm">${captionedRow(input, HONORS, 30)}</div><p class="yb-note">${md(L.kanjiHonorsNote)}</p></div>` +
    doraBox(input) +
    `<div class="yb-box yb-calls-box"><h3>${md(L.turnCallsTitle)}</h3><ul class="yb-calls">${L.turnCallsItems.map((i) => `<li>${md(i)}</li>`).join('')}</ul></div>` +
    `<div class="yb-box yb-tenbou"><h3>${md(L.tenbouTitle)}</h3><div class="art">${tenbou}</div></div>` +
    `</div></section>`;

  const guide =
    `<section class="yb-page" data-page="yaku-guide">` +
    `<h2>${md(L.yakuGuideTitle)}</h2><p class="yb-intro">${md(L.yakuGuideIntro)}</p>` +
    renderYakuTiers(input.faces, ui, input.yaku, input.content.tiers, { tileWidth: 38, columns: 1, scope: `${input.lang}/yaku.yaml` }) +
    `</section>`;

  const scoring =
    `<section class="yb-page yb-scoring" data-page="scoring">` +
    `<h2>${md(L.scoringTitle)}</h2><p class="yb-intro">${md(L.scoringIntro)}</p>` +
    table(L.fourPlayerTableTitle, L.fourPlayerHeaders, L.fourPlayerRows, `${scope}:fourPlayerRows`) +
    table(L.threePlayerTableTitle, L.threePlayerHeaders, L.threePlayerRows, `${scope}:threePlayerRows`) +
    `<div class="yb-extras"><h3>${md(L.extraPayoutsTitle)}</h3><ul>${L.extraPayoutsItems.map((i) => `<li>${md(i)}</li>`).join('')}</ul></div>` +
    (L.footerNote ? `<p class="yb-footer">${md(L.footerNote)}</p>` : '') +
    `</section>`;

  // Optional Fu Workshop section
  let fuSection = '';
  if (L.fuTitle) {
    const fuRows = L.fuRows ?? [];
    const fuHeaders = L.fuHeaders ?? [];
    const fuTable = fuHeaders.length > 0 && fuRows.length > 0 ? table(L.fuTitle, fuHeaders, fuRows, `${scope}:fuRows`) : '';
    const workedItems = L.fuWorkedItems ? `<ul>${L.fuWorkedItems.map((i) => `<li>${md(i)}</li>`).join('')}</ul>` : '';
    fuSection = (
      `<section class="yb-page" data-page="fu-workshop">` +
      `<h2>${md(L.fuTitle)}</h2>` +
      (L.fuIntro ? `<p class="yb-intro">${md(L.fuIntro)}</p>` : '') +
      fuTable +
      (L.fuWorkedTitle ? `<div class="yb-extras"><h3>${md(L.fuWorkedTitle)}</h3>${workedItems}</div>` : '') +
      `</section>`
    );
  }

  // Optional Glossary section
  let glossarySection = '';
  if (input.glossary && L.glossaryTitle) {
    const stepLabel = input.glossary.stepLabel ?? ui.stepLabel;
    const entries = sortGlossaryEntries(input.glossary.entries, input.lang);
    const items = entries.map((e) =>
      `<div class="glossary-entry" id="yb-term-${escapeHtml(e.id)}"><dt><span class="glossary-term">${md(e.term)}</span>` +
      (e.reading ? ` <span class="glossary-reading">${md(e.reading)}</span>` : '') +
      (e.introducedStep !== undefined ? ` <span class="glossary-step">${md(stepLabel.replace(/\{n\}/g, String(e.introducedStep)))}</span>` : '') +
      `</dt><dd><span class="glossary-short">${md(e.shortMeaning)}</span> — ${md(e.definition)}</dd></div>`,
    ).join('');
    glossarySection = (
      `<section class="yb-page" data-page="glossary">` +
      `<h2>${md(L.glossaryTitle)}</h2>` +
      (L.glossaryIntro ? `<p class="yb-intro">${md(L.glossaryIntro)}</p>` : '') +
      `<dl class="glossary-list">${items}</dl></section>`
    );
  }

  // Optional Embedded Answer Key (joins Cheat Sheet + Answers into one Wire-O companion booklet!)
  let answerKeySection = '';
  if (input.chapters && hasPuzzles(input.chapters)) {
    const ak = renderAnswerKeyBodyHtml({ lang: input.lang, ui, chapters: input.chapters, faces: input.faces });
    answerKeySection = (
      `<section class="yb-page" data-page="answer-key">` +
      `<h2>${md(ak.title)}</h2>` +
      `<p class="yb-intro">${md(ak.subtitle)}</p>` +
      ak.bodyHtml +
      `</section>`
    );
  }

  const skCount = input.scorekeeperPages ?? (answerKeySection ? 2 : 0);
  const fillerPages = skCount > 0 ? renderScorekeeperAndNotesHtml(input.lang, skCount, 0) : '';
  const css = `${fontFaceCss(input.fontBaseUrl)}\n${yakuBookletCss({ runningLeft: L.docTitle, runningRight: L.editionBadge, pagePrefix: ui.pagePrefix })}`;
  return [
    '<!DOCTYPE html>',
    `<html lang="${input.lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(L.docTitle)}</title>`,
    `<meta name="generator" content="riichi-mahjong-family-book ${escapeHtml(input.content.version)}">`,
    `<style>\n${css}\n</style>`,
    '</head>',
    `<body class="yaku-booklet" data-doc="yaku" data-lang="${input.lang}">`,
    frontCoverYakuList,
    quickStartPage,
    guide,
    fuSection,
    glossarySection,
    answerKeySection,
    fillerPages,
    scoring,
    '</body>',
    '</html>',
  ].join('\n');
}

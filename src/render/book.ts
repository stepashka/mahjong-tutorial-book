/**
 * `renderBookHtml`: the full Main Study Book as a single print-ready HTML document.
 */
import type { BookContent, ChapterContent, ChapterLocale, GlossaryLocale, SupportedLang, UiLocale } from '../schema/index.js';
import { type TileFaceMap, renderTileRowSvg } from '../svg/index.js';
import { renderBlock } from './blocks.js';
import { fontFaceCss } from './fonts.js';
import { ChapterStrings } from './strings.js';
import { bookCss } from './styles.js';
import { escapeHtml, formatInline } from './text.js';
import type { YakuRenderData } from './yaku-cards.js';

export interface LocalizedChapter {
  content: ChapterContent;
  /** Chapter locale strings with `{names}` already interpolated. */
  strings: ChapterLocale;
}

export interface BookRenderInput {
  lang: SupportedLang;
  book: BookContent;
  /** UI strings with `{names}` already interpolated (`{n}` kept in `stepLabel`). */
  ui: UiLocale;
  chapters: readonly LocalizedChapter[];
  faces: TileFaceMap;
  /** URL of `assets/fonts/` (usually a `file://` URL). */
  fontBaseUrl: string;
  /** 1-based page numbers by chapter id, from Pass 1. Missing entries render as "...". */
  tocPages?: Readonly<Record<string, number>>;
  /** Yaku catalog data for `yaku_catalog` appendix blocks. */
  yaku?: YakuRenderData;
  /** Glossary for `glossary_block` appendix blocks. */
  glossary?: GlossaryLocale;
}

/** Invisible-but-extractable marker placed in each chapter opener so Pass 1 can locate chapter pages. */
export function tocMarker(chapterId: string): string {
  return `[[TOC:${chapterId}]]`;
}

export function chapterBadge(ui: UiLocale, chapter: ChapterContent, strings: ChapterStrings, index: number): string {
  if (chapter.stepNumber !== null) return ui.stepLabel.replace(/\{n\}/g, String(chapter.stepNumber));
  if (chapter.badgeKey) return strings.text(chapter.badgeKey);
  return index === 0 ? ui.welcomeLabel : (ui.appendixLabel ?? ui.welcomeLabel);
}

function renderCover(input: BookRenderInput): string {
  const { ui, book, faces } = input;
  const tiles =
    book.coverTiles.length > 0
      ? `<div class="cover-tiles">${renderTileRowSvg(faces, book.coverTiles.map((tile, i) => ({ tile, highlighted: i === Math.floor(book.coverTiles.length / 2) })), { tileWidth: 40, gap: 6, label: ui.bookTitle })}</div>`
      : '<div class="cover-tiles"></div>';
  return (
    `<section class="cover">` +
    `<div class="cover-badge">${formatInline(ui.editionBadge)}</div>` +
    `<h1 class="cover-title">${formatInline(ui.bookTitle)}</h1>` +
    `<p class="cover-subtitle">${formatInline(ui.bookSubtitle)}</p>` +
    `<div class="cover-rule"></div>` +
    tiles +
    `<div class="cover-family">${formatInline(ui.familyLine)}</div>` +
    `<div class="cover-seal" aria-hidden="true">麻雀</div>` +
    `</section>`
  );
}

interface PreparedChapter {
  content: ChapterContent;
  strings: ChapterStrings;
  badge: string;
}

function renderToc(ui: UiLocale, chapters: readonly PreparedChapter[], tocPages: BookRenderInput['tocPages']): string {
  const entries = chapters
    .map(({ content, strings, badge }) => {
      const page = tocPages?.[content.id];
      return (
        `<li class="toc-entry${content.stepNumber === null ? ' unnumbered' : ''}" data-chapter="${escapeHtml(content.id)}">` +
        `<span class="toc-badge">${formatInline(badge)}</span>` +
        `<span class="toc-text"><span class="toc-title">${formatInline(strings.text(content.titleKey))}</span>` +
        `<span class="toc-subtitle">${formatInline(strings.text(content.subtitleKey))}</span></span>` +
        `<span class="toc-leader"></span>` +
        `<span class="toc-page" data-page="${page ?? ''}">${page ?? '...'}</span></li>`
      );
    })
    .join('');
  return `<section class="toc"><h1>${formatInline(ui.tocTitle)}</h1><ol class="toc-list">${entries}</ol></section>`;
}

function renderChapter(input: BookRenderInput, chapter: PreparedChapter): string {
  const { content, strings, badge } = chapter;
  const ctx = { faces: input.faces, ui: input.ui, strings, showTileCaptions: content.showTileCaptions, lang: input.lang, yaku: input.yaku, glossary: input.glossary };
  const body = content.blocks
    .map((block, i) => {
      try {
        return renderBlock(ctx, block);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`[${input.lang}/${content.id}] block #${i + 1} (${block.type}): ${msg}`);
      }
    })
    .join('\n');
  return (
    `<section class="chapter${content.stepNumber === null ? ' unnumbered' : ''}" id="${escapeHtml(content.id)}" data-chapter="${escapeHtml(content.id)}">` +
    `<header class="chapter-start"><span class="toc-marker" aria-hidden="true">${escapeHtml(tocMarker(content.id))}</span>` +
    `<div class="chapter-badge">${formatInline(badge)}</div>` +
    `<h1>${formatInline(strings.text(content.titleKey))}</h1>` +
    `<p class="chapter-subtitle">${formatInline(strings.text(content.subtitleKey))}</p></header>` +
    (content.introKey ? `<p class="lead">${formatInline(strings.text(content.introKey))}</p>` : '') +
    body +
    `</section>`
  );
}

/** Renders the complete book HTML (cover, TOC, chapters) with embedded fonts and inline SVG. */
export function renderBookHtml(input: BookRenderInput): string {
  const chapters: PreparedChapter[] = input.chapters.map(({ content, strings }, index) => {
    const s = new ChapterStrings(`${input.lang}/${content.id}`, strings);
    return { content, strings: s, badge: chapterBadge(input.ui, content, s, index) };
  });
  const css = `${fontFaceCss(input.fontBaseUrl)}\n${bookCss({
    runningLeft: input.ui.runningFooterLeft,
    runningRight: input.ui.runningFooterRight,
    pagePrefix: input.ui.pagePrefix,
  })}`;
  return [
    '<!DOCTYPE html>',
    `<html lang="${input.lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(input.ui.bookTitle)}</title>`,
    `<meta name="generator" content="riichi-mahjong-family-book ${escapeHtml(input.book.version)}">`,
    `<style>\n${css}\n</style>`,
    '</head>',
    `<body class="book" data-doc="book" data-lang="${input.lang}">`,
    renderCover(input),
    '<div class="inside-front-cover" aria-hidden="true"></div>',
    renderToc(input.ui, chapters, input.tocPages),
    ...chapters.map((c) => renderChapter(input, c)),
    '</body>',
    '</html>',
  ].join('\n');
}

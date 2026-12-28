/**
 * `renderAnswerKeyHtml`: the standalone A4 Answer Key booklet (`dist/answer-key-{lang}.pdf`)
 * collecting every `puzzle_set` of every chapter, in book order.
 */
import type { BlockOf, BookContent, ChapterContent, SupportedLang, UiLocale } from '../schema/index.js';
import { type TileFaceMap, renderHandSvg, renderSingleTileSvg, renderTileRowSvg } from '../svg/index.js';
import { parseTileDsl } from '../tiles/index.js';
import { type LocalizedChapter, chapterBadge } from './book.js';
import { fontFaceCss } from './fonts.js';
import { ChapterStrings } from './strings.js';
import { renderScorekeeperAndNotesHtml } from './scorekeeper.js';
import { answerKeyCss } from './styles.js';
import { escapeHtml, formatInline } from './text.js';

const md = formatInline;

export interface AnswerKeyRenderInput {
  lang: SupportedLang;
  book: BookContent;
  /** UI strings with `{names}` already interpolated. */
  ui: UiLocale;
  chapters: readonly LocalizedChapter[];
  faces: TileFaceMap;
  fontBaseUrl: string;
}

export interface ChapterPuzzleSets {
  chapter: ChapterContent;
  index: number;
  sets: Array<BlockOf<'puzzle_set'>>;
}

/** Every chapter that has at least one `puzzle_set`, in order. */
export function collectPuzzleSets(chapters: readonly { content: ChapterContent }[]): ChapterPuzzleSets[] {
  return chapters
    .map(({ content }, index) => ({
      chapter: content,
      index,
      sets: content.blocks.filter((b): b is BlockOf<'puzzle_set'> => b.type === 'puzzle_set'),
    }))
    .filter((c) => c.sets.length > 0);
}

export function hasPuzzles(chapters: readonly { content: ChapterContent }[]): boolean {
  return collectPuzzleSets(chapters).length > 0;
}

function puzzleArt(input: AnswerKeyRenderInput, p: BlockOf<'puzzle_set'>['puzzles'][number]): string {
  let art = '';
  if (p.handDsl) {
    const parsed = parseTileDsl(p.handDsl);
    art += renderHandSvg(input.faces, parsed, { tileWidth: 22, drawnLabel: parsed.drawn ? input.ui.drawnLabels[parsed.drawn.kind] : undefined });
  }
  if (p.tiles) art += renderTileRowSvg(input.faces, p.tiles.map((tile) => ({ tile })), { tileWidth: 22 });
  return art;
}

export function renderAnswerKeyBodyHtml(input: Pick<AnswerKeyRenderInput, 'lang' | 'ui' | 'chapters' | 'faces'>): { title: string; subtitle: string; bodyHtml: string } {
  const { ui } = input;
  const L = ui.puzzleLabels;
  const title = ui.answerKeyTitle ?? L.answerKeyHeading;
  const subtitle = ui.answerKeySubtitle ?? ui.bookTitle;
  const answerLabel = L.answerLabel ?? L.answerKeyHeading;
  const groups = collectPuzzleSets(input.chapters);
  const bodyHtml = groups
    .map(({ chapter, index, sets }) => {
      const raw = input.chapters[index]?.strings ?? {};
      const s = new ChapterStrings(`${input.lang}/${chapter.id}`, raw);
      const badge = chapterBadge(ui, chapter, s, index);
      const setsHtml = sets
        .map((set) => {
          const items = set.puzzles
            .map((p, i) => {
              const art = puzzleArt(input as AnswerKeyRenderInput, p);
              const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
              let choicesHtml = '';
              if (p.choices && p.choices.length > 0) {
                const cards = p.choices.map((c, ci) => {
                  const letter = CHOICE_LETTERS[ci] ?? String(ci + 1);
                  let choiceTile = '';
                  if (c.tile) choiceTile = renderSingleTileSvg(input.faces, c.tile, { width: 22, label: letter });
                  else if (c.tiles) choiceTile = renderTileRowSvg(input.faces, c.tiles.map(t => ({ tile: t })), { tileWidth: 20 });
                  const displayLabel = c.label && c.label.trim().toUpperCase() !== letter ? `<span class="choice-label">${md(c.label)}</span>` : '';
                  return (
                    `<div class="puzzle-choice">` +
                    `<span class="choice-letter">${escapeHtml(letter)}</span>` +
                    `<div class="choice-art">${choiceTile}</div>` +
                    displayLabel +
                    `</div>`
                  );
                }).join('');
                choicesHtml = `<div class="puzzle-choices">${cards}</div>`;
              }
              return (
                `<li class="ak-puzzle" id="ak-${escapeHtml(set.id)}-${escapeHtml(p.id)}">` +
                `<div class="ak-num">${md(L.questionPrefix)} ${i + 1}</div>` +
                `<p class="ak-prompt">${md(s.text(p.promptKey))}</p>` +
                (art ? `<div class="art ak-art">${art}</div>` : '') +
                choicesHtml +
                `<p class="ak-answer"><span class="ak-answer-badge">${md(answerLabel)}</span><strong>${md(s.text(p.answerKey))}</strong></p>` +
                `<p class="ak-explanation">${md(s.text(p.explanationKey))}</p>` +
                `</li>`
              );
            })
            .join('');
          return `<h3 class="ak-set-title">${md(s.text(set.titleKey))}</h3><ol class="ak-list">${items}</ol>`;
        })
        .join('');
      return (
        `<section class="ak-chapter" data-chapter="${escapeHtml(chapter.id)}">` +
        `<header class="ak-chapter-head"><span class="ak-badge">${md(badge)}</span><h2 class="ak-chapter-title">${md(s.text(chapter.titleKey))}</h2></header>` +
        setsHtml +
        `</section>`
      );
    })
    .join('\n');

  return { title, subtitle, bodyHtml };
}

export function renderAnswerKeyHtml(input: AnswerKeyRenderInput): string {
  const { ui } = input;
  const { title, subtitle, bodyHtml } = renderAnswerKeyBodyHtml(input);
  const bonusPages = renderScorekeeperAndNotesHtml(input.lang, 8, 0);
  const css = `${fontFaceCss(input.fontBaseUrl)}\n${answerKeyCss({ runningLeft: ui.bookTitle, runningRight: title, pagePrefix: ui.pagePrefix })}`;
  return [
    '<!DOCTYPE html>',
    `<html lang="${input.lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(`${title} — ${ui.bookTitle}`)}</title>`,
    `<style>\n${css}\n</style>`,
    '</head>',
    `<body class="answer-key-doc" data-doc="answers" data-lang="${input.lang}">`,
    `<header class="doc-header"><div class="doc-header-text"><h1 class="doc-title">${md(title)}</h1>` +
      `<p class="doc-subtitle">${md(subtitle)}</p></div><span class="doc-badge">${md(ui.editionBadge)}</span></header>`,
    bodyHtml,
    bonusPages,
    '</body>',
    '</html>',
  ].join('\n');
}

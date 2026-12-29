import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadTileFaces } from '../src/assets/tile-faces.js';
import { interpolate, loadBook, loadCompass, resolveProjectPaths } from '../src/build/content-loader.js';
import { findTocPages } from '../src/build/pdf-text.js';
import { parseCliArgs } from '../src/build/cli.js';
import {
  ChapterStrings,
  UnknownPlaceholderError,
  escapeHtml,
  fontFaceCss,
  collectPuzzleSets,
  formatInline,
  listPlaceholders,
  renderAnswerKeyHtml,
  renderBookHtml,
  renderCompassHtml,
  renderYakuBookletHtml,
  sortGlossaryEntries,
  tocMarker,
} from '../src/render/index.js';
import {
  BookContentSchema,
  ChapterContentSchema,
  CheatSheetContentSchema,
  CheatSheetLocaleSchema,
  GlossaryLocaleSchema,
  YakuCatalogContentSchema,
  YakuLocaleSchema,
  ChapterLocaleSchema,
  CompassContentSchema,
  CompassLocaleSchema,
  NamesLocaleSchema,
  SchemaValidationError,
  SupportedLangSchema,
  UiLocaleSchema,
  parseWithSchema,
} from '../src/schema/index.js';
import { baseNamesOnly, checkHandDsl, checkTileCopies, collectKeyReferences, compareLocaleParity, normalizePlaceholder, validateProject } from '../src/validate/checks.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(ROOT, 'tests/fixtures/project');
const faces = loadTileFaces(join(ROOT, 'assets/tiles-raw'));
const fontBaseUrl = `${pathToFileURL(join(ROOT, 'assets/fonts')).href}/`;

const names = { player1: 'Alex', player2: 'Alice', player3: 'Carol', player4: 'Dave', grandma: 'Grandma', grandpa: 'Grandpa' };

const uiData = {
  bookTitle: 'Family <Riichi> & Co',
  bookSubtitle: 'Study book',
  editionBadge: 'Family Edition',
  familyLine: 'For everyone',
  tocTitle: 'Contents',
  pagePrefix: 'p.',
  stepLabel: 'Step {n}',
  welcomeLabel: 'Welcome',
  calloutLabels: { family_scene: 'At the table', tip: 'Tip', poker_bridge: 'Poker', watch_out: 'Watch out', rule_box: 'Rule' },
  trainingGameLabels: { heading: 'Game', players: 'Players', goal: 'Goal', setup: 'Setup', rules: 'Rules', winCondition: 'Win' },
  puzzleLabels: { heading: 'Puzzles', answerKeyHeading: 'Answers', questionPrefix: 'Puzzle', showAnswerHint: 'Turn the book' },
  tileCaptions: { '1m': '1 Man', '0p': 'Red 5', '1z': 'East' },
  drawnLabels: { win: 'Win', tsumo: 'Tsumo', ron: 'Ron', draw: 'Draw' },
  runningFooterLeft: 'Family "Riichi"',
  runningFooterRight: 'Study Book',
};

const chapterData = {
  id: 'ch01-tiles',
  stepNumber: 1,
  titleKey: 'title',
  subtitleKey: 'subtitle',
  showTileCaptions: true,
  blocks: [
    { type: 'heading', level: 2, textKey: 'h' },
    { type: 'paragraph', textKey: 'p' },
    { type: 'list', ordered: true, itemsKey: 'items' },
    { type: 'callout', variant: 'tip', titleKey: 'h', bodyKeys: ['p'] },
    { type: 'tile_row', items: [{ tile: '1m' }, { tile: '0p', highlighted: true }] },
    { type: 'hand_diagram', dsl: '123m 456p 789s 11z 22z + ron(2z)', brackets: [{ startIndex: 0, endIndex: 2, labelKey: 'seq' }] },
    { type: 'mnemonic_grid', items: [{ tile: '1z', nameKey: 'h', readingKey: 'reading', mnemonicKey: 'p' }] },
    { type: 'box_inventory', items: [{ icon: 'dice', nameKey: 'h', countKey: 'count', descKey: 'p' }] },
    { type: 'tenbou_diagram', counts: { oneThousand: 9 } },
    { type: 'dead_wall_diagram', doraIndicator: '3p', labelsKey: 'wall' },
    { type: 'dora_cycle_diagram', labelsKey: 'cycle' },
    { type: 'table', headersKey: 'headers', rowsKey: 'rows' },
    {
      type: 'training_game',
      id: 'hunt',
      titleKey: 'h',
      playersKey: 'count',
      goalKey: 'p',
      setupKeys: ['p'],
      rulesKeys: ['p'],
      winConditionKey: 'p',
      exampleHandDsl: '111z',
    },
    {
      type: 'puzzle_set',
      id: 'first',
      titleKey: 'h',
      puzzles: [{ id: 'q1', promptKey: 'p', tiles: ['6z'], questionType: 'identify', answerKey: 'h', explanationKey: 'p' }],
    },
  ],
};

const chapterStrings = {
  title: 'Meet the tiles',
  subtitle: 'Suits & honors',
  h: 'Heading',
  p: 'Hello **{player2}** & <friends>',
  items: ['**One**', 'Two'],
  seq: 'Sequence',
  reading: '東 · ton',
  count: '2',
  wall: { deadWall: 'Dead wall', doraIndicator: 'Indicator', replacement: 'Replacement', liveWall: 'Live wall' },
  cycle: { numbersTitle: 'Numbers', windsTitle: 'Winds', dragonsTitle: 'Dragons' },
  headers: ['A', 'B'],
  rows: [['1', '2']],
};

describe('schemas', () => {
  it('accepts valid locale & content data', () => {
    expect(SupportedLangSchema.parse('fr')).toBe('fr');
    expect(NamesLocaleSchema.parse(names)).toEqual(names);
    expect(UiLocaleSchema.parse(uiData).tileCaptions['0p']).toBe('Red 5');
    const ch = ChapterContentSchema.parse({ ...chapterData, showTileCaptions: undefined });
    expect(ch.showTileCaptions).toBe(false);
    expect(ch.blocks).toHaveLength(14);
    expect(ChapterLocaleSchema.parse(chapterStrings).rows).toEqual([['1', '2']]);
    expect(BookContentSchema.parse({ id: 'book', version: '1', languages: ['en'], chapters: ['ch00-welcome'] }).coverTiles).toEqual([]);
  });

  it('rejects malformed data with readable paths', () => {
    const missing = NamesLocaleSchema.safeParse({ ...names, grandpa: '' });
    expect(missing.success).toBe(false);
    expect(UiLocaleSchema.safeParse({ ...uiData, stepLabel: 'Step' }).success).toBe(false);
    expect(UiLocaleSchema.safeParse({ ...uiData, tileCaptions: { '8z': 'x' } }).success).toBe(false);
    expect(UiLocaleSchema.safeParse({ ...uiData, typo: 'x' }).success).toBe(false);

    const badTile = { ...chapterData, blocks: [{ type: 'tile_row', items: [{ tile: '8z' }] }] };
    expect(() => parseWithSchema(ChapterContentSchema, badTile, 'ch01.yaml')).toThrow(/blocks\[0\]\.items\[0\]\.tile: unknown tile code/);

    const badDsl = { ...chapterData, blocks: [{ type: 'hand_diagram', dsl: '123x' }] };
    expect(() => parseWithSchema(ChapterContentSchema, badDsl, 'ch01.yaml')).toThrow(/Tile DSL error/);

    const badType = { ...chapterData, blocks: [{ type: 'video', src: 'x' }] };
    expect(() => parseWithSchema(ChapterContentSchema, badType, 'ch01.yaml')).toThrow(/unknown block type/);

    const twoArts = { ...chapterData, blocks: [{ type: 'box_inventory', items: [{ tile: '1m', icon: 'dice', nameKey: 'a', countKey: 'b', descKey: 'c' }] }] };
    expect(ChapterContentSchema.safeParse(twoArts).success).toBe(false);

    expect(ChapterContentSchema.safeParse({ ...chapterData, stepNumber: 13 }).success).toBe(false);
    expect(BookContentSchema.safeParse({ id: 'b', version: '1', languages: ['xx'], chapters: ['a'] }).success).toBe(false);
    expect(BookContentSchema.safeParse({ id: 'b', version: '1', languages: ['en'], chapters: ['a', 'a'] }).success).toBe(false);
    expect(ChapterLocaleSchema.safeParse({ k: 5 }).success).toBe(false);
    expect(CompassContentSchema.safeParse({ id: 'c', version: '1', languages: ['en'], pages: { '4p': { setupSteps: [] }, '3p': { reminders: [] } } }).success).toBe(false);

    try {
      parseWithSchema(NamesLocaleSchema, { player1: 'A' }, 'locales/en/names.yaml');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(SchemaValidationError);
      expect((err as Error).message).toContain('Invalid locales/en/names.yaml:');
      expect((err as Error).message).toContain('• player2: Invalid input: expected string, received undefined');
    }
  });
});

describe('inline markdown & interpolation', () => {
  it('formats bold, italic and code safely', () => {
    expect(formatInline('**bold** and *italic*')).toBe('<strong>bold</strong> and <em>italic</em>');
    expect(formatInline('use `1*2*3m` here')).toBe('use <code>1*2*3m</code> here');
    expect(formatInline('<script>alert("x")</script> & co')).toBe('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co');
    expect(formatInline('`<b>`')).toBe('<code>&lt;b&gt;</code>');
    expect(formatInline('2 * 3 * 4')).toBe('2 * 3 * 4');
    expect(formatInline('**Roll** the *dice*, then `count`')).toBe('<strong>Roll</strong> the <em>dice</em>, then <code>count</code>');
    expect(formatInline('line one\nline two')).toBe('line one<br>line two');
    expect(formatInline('Call [[Riichi]] & **[[Pon]]**')).toBe('Call <span class="term">Riichi</span> &amp; <strong><span class="term">Pon</span></strong>');
    expect(formatInline('[[a <b>]] *[[Dora]]* `[[raw]]`')).toBe('<span class="term">a &lt;b&gt;</span> <em><span class="term">Dora</span></em> <code>[[raw]]</code>');
    expect(formatInline('[[ ]] and [single]')).toBe('[[ ]] and [single]');
    expect(escapeHtml(`'"`)).toBe('&#39;&quot;');
  });

  it('interpolates family names and rejects unknown placeholders', () => {
    expect(interpolate('{player2} passes to {grandpa}', names)).toBe('Alice passes to Grandpa');
    expect(interpolate('Step {n}', names, { preserve: ['n'] })).toBe('Step {n}');
    expect(interpolate('JSON {"a": 1} stays', names)).toBe('JSON {"a": 1} stays');
    expect(() => interpolate('Hi {bob}', names)).toThrow(UnknownPlaceholderError);
    expect(() => interpolate('Hi {bob}', names)).toThrow(/Unknown placeholder "\{bob\}"/);
    expect(listPlaceholders('{player1} {player2} {player1}')).toEqual(['player1', 'player2']);
  });

  it('keeps Russian case forms strict (no silent fallback to the base name)', () => {
    const ru = NamesLocaleSchema.parse({ ...names, player2: 'Алиса', player2_gen: 'Алисы', grandpa_dat: 'Дедушке' });
    expect(interpolate('У {player2_gen} есть Дора, передай {grandpa_dat}', ru)).toBe('У Алисы есть Дора, передай Дедушке');
    expect(() => interpolate('с {player3_ins}', ru)).toThrow(UnknownPlaceholderError);
    expect(NamesLocaleSchema.safeParse({ ...names, player2_voc: 'Алис' }).success).toBe(false);
    expect(NamesLocaleSchema.safeParse({ ...names, bob: 'Bob' }).success).toBe(false);
    expect(NamesLocaleSchema.safeParse({ ...names, player2_gen: '' }).success).toBe(false);
  });

  it('ChapterStrings enforces value shapes', () => {
    const s = new ChapterStrings('en/ch01', chapterStrings);
    expect(s.list('items')).toHaveLength(2);
    expect(() => s.text('items')).toThrow(/wrong shape/);
    expect(() => s.text('nope')).toThrow(/missing locale key "nope"/);
  });
});

describe('renderBookHtml', () => {
  const ui = UiLocaleSchema.parse(uiData);
  const book = BookContentSchema.parse({ id: 'book', version: '1.0', languages: ['en'], coverTiles: ['1z', '5z'], chapters: ['ch01-tiles'] });
  const content = ChapterContentSchema.parse(chapterData);
  const input = { lang: 'en' as const, book, ui, chapters: [{ content, strings: ChapterLocaleSchema.parse(chapterStrings) }], faces, fontBaseUrl };

  it('produces a complete print document with fonts, @page rules, SVGs and TOC markers', () => {
    const html = renderBookHtml(input);
    expect(html.startsWith('<!DOCTYPE html>\n<html lang="en">')).toBe(true);
    expect(html).toContain('</body>\n</html>');
    expect(html).toContain("@font-face{font-family:'PT Serif';src:url('file://");
    expect(html).toContain('PTSerif-Regular.ttf');
    expect(html).toContain('JetBrainsMono-Variable.ttf');
    expect(html).toContain('@page :right{margin:21mm 17mm 22mm 26mm;');
    expect(html).toContain('@page :left{margin:21mm 26mm 22mm 17mm;');
    expect(html).toContain('@page :first{margin:0;');
    expect(html).toContain('counter(page)');
    expect(html).toContain('content:"Family \\"Riichi\\""');
    expect(html).toContain(tocMarker('ch01-tiles'));
    expect(html).toContain('class="toc-page" data-page="">...</span>');
    expect(html).toContain('Step 1');
    expect(html).toContain('Family &lt;Riichi&gt; &amp; Co');
    expect(html).toContain('<strong>{player2}</strong> &amp; &lt;friends&gt;');
    expect((html.match(/<svg /g) ?? []).length).toBe(10);
    for (const cls of ['callout-tip', 'mnemonic-card', 'inventory-card', 'training-game', 'puzzle-set', 'answer-flip', '<table>']) expect(html).toContain(cls);
    expect(html).toContain('>Ron</text>');
    expect(html).toContain('>Sequence</text>');
    expect(html).toContain('>Red 5</text>');
    expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
  });

  it('fills verified TOC page numbers', () => {
    const html = renderBookHtml({ ...input, tocPages: { 'ch01-tiles': 3 } });
    expect(html).toContain('class="toc-page" data-page="3">3</span>');
  });

  it('reports missing locale keys with chapter and block context', () => {
    const { p: _p, ...rest } = chapterStrings;
    expect(() => renderBookHtml({ ...input, chapters: [{ content, strings: rest }] })).toThrow(/\[en\/ch01-tiles\] block #2 \(paragraph\).*missing locale key "p"/);
  });
});

describe('separate Answer Key', () => {
  const ui = UiLocaleSchema.parse({
    ...uiData,
    puzzleLabels: { heading: 'Puzzles', answerKeyHeading: 'Answers', questionPrefix: 'Q', separateAnswerKeyNote: 'Answers are in the separate **Answer Key** booklet.', answerLabel: 'Answer' },
    answerKeyTitle: 'Answer Key',
    answerKeySubtitle: 'Every puzzle, explained',
  });
  const book = BookContentSchema.parse({ id: 'book', version: '1.0', languages: ['en'], chapters: ['ch01-tiles'] });
  const content = ChapterContentSchema.parse({
    ...chapterData,
    blocks: [
      { type: 'paragraph', textKey: 'p' },
      {
        type: 'puzzle_set',
        id: 'first',
        titleKey: 'h',
        puzzles: [
          { id: 'q1', promptKey: 'p', tiles: ['6z'], questionType: 'identify', answerKey: 'ans1', explanationKey: 'exp1' },
          { id: 'q2', promptKey: 'seq', handDsl: '123m 456p 789s 11z 22z + ron(2z)', answerKey: 'ans2', explanationKey: 'exp2' },
        ],
      },
    ],
  });
  const strings = ChapterLocaleSchema.parse({ ...chapterStrings, ans1: 'Green Dragon', exp1: 'It is **Hatsu**.', ans2: 'Ron on South', exp2: 'Waiting on [[Shanpon]].' });
  const chapters = [{ content, strings }];

  it('hides inline answers in the book when the separate note is set', () => {
    const html = renderBookHtml({ lang: 'en', book, ui, chapters, faces, fontBaseUrl });
    expect(html).toContain('class="answer-key-note"');
    expect(html).toContain('<strong>Answer Key</strong> booklet');
    expect(html).not.toContain('class="answer-flip"');
    expect(html).not.toContain('Green Dragon');
  });

  it('collects every puzzle into a standalone booklet', () => {
    expect(collectPuzzleSets(chapters).map((c) => c.sets.length)).toEqual([1]);
    const html = renderAnswerKeyHtml({ lang: 'en', book, ui, chapters, faces, fontBaseUrl });
    expect(html.startsWith('<!DOCTYPE html>\n<html lang="en">')).toBe(true);
    expect(html).toContain('@page{size:A4 portrait;');
    expect(html).toContain('>Answer Key</h1>');
    expect(html).toContain('Every puzzle, explained');
    expect(html).toContain('Step 1');
    expect(html).toContain('>Q 1</div>');
    expect(html).toContain('>Q 2</div>');
    expect(html).toContain('<span class="ak-answer-badge">Answer</span><strong>Green Dragon</strong>');
    expect(html).toContain('It is <strong>Hatsu</strong>.');
    expect(html).toContain('<span class="term">Shanpon</span>');
    expect((html.match(/<svg /g) ?? []).length).toBe(2);
    expect(html).toContain('>Ron</text>');
    expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
  });

  it('still renders inline upside-down answers without the separate note', () => {
    const html = renderBookHtml({ lang: 'en', book, ui: UiLocaleSchema.parse(uiData), chapters, faces, fontBaseUrl });
    expect(html).toContain('class="answer-flip"');
    expect(html).toContain('Green Dragon');
  });
});

const yakuCatalogData = {
  id: 'yaku-catalog',
  version: '1',
  languages: ['en'],
  yaku: [
    { id: 'riichi', tier: 'starter', japanese: '立直', romaji: 'Riichi', closedHan: 1, openHan: null, dsl: '234m 567p 345s 678s 55z + ron(5z)', isRiichi: true, winType: 'ron', doraIndicators: ['4p'] },
    { id: 'tanyao', tier: 'starter', japanese: '断幺九', romaji: 'Tanyao', closedHan: 1, openHan: 1, dsl: '234m 567p 345s 66s + tsumo(6s) | pon(888m)', brackets: [{ startIndex: 0, endIndex: 2, labelKey: 'seq' }] },
    { id: 'yakuhai', tier: 'starter', japanese: '役牌', romaji: 'Yakuhai', closedHan: 1, openHan: 1, dsl: '123m 456p 789s 22p + ron(2p) | pon(777z)', seatWind: '1z', roundWind: '1z' },
    { id: 'kokushi', tier: 'yakuman', japanese: '国士無双', romaji: 'Kokushi Musou', closedHan: 13, openHan: null, dsl: '19m 19p 19s 1234567z + tsumo(1m)' },
  ],
};

const yakuLocaleData = {
  tierTitles: { starter: 'Starter Yaku', mid: 'Mid Yaku', big: 'Big Hands', yakuman: 'Yakuman' },
  tierIntros: { starter: 'Learn these first, {player2}!' },
  badges: { openOk: 'Open OK', closedOnly: 'Closed only', hanLabel: 'han', yakumanLabel: 'Yakuman', closedLabel: 'Closed', openLabel: 'Open', riichiLabel: 'Riichi', tipLabel: 'Tip' },
  bracketLabels: { seq: 'Sequence' },
  entries: {
    riichi: { name: 'Ready Hand', summary: 'Declare **ready** with a closed hand.', tip: 'Put a [[1,000-point stick]] out.' },
    tanyao: { name: 'All Simples', summary: 'Only tiles 2–8.' },
    yakuhai: { name: 'Value Tiles', summary: 'A triplet of dragons or your winds.' },
    kokushi: { name: 'Thirteen Orphans', summary: 'One of each terminal & honor.' },
  },
};

describe('Yaku catalog, glossary & Yaku booklet', () => {
  const ui = UiLocaleSchema.parse(uiData);
  const catalog = YakuCatalogContentSchema.parse(yakuCatalogData);
  const yaku = { catalog, locale: YakuLocaleSchema.parse({ ...yakuLocaleData, tierIntros: { starter: 'Learn these first, Alice!' } }) };

  it('validates yaku, cheat-sheet and glossary schemas', () => {
    expect(catalog.yaku).toHaveLength(4);
    expect(YakuCatalogContentSchema.safeParse({ ...yakuCatalogData, yaku: [{ ...yakuCatalogData.yaku[0], dsl: '12x' }] }).success).toBe(false);
    expect(YakuCatalogContentSchema.safeParse({ ...yakuCatalogData, yaku: [{ ...yakuCatalogData.yaku[1], openHan: 3 }] }).success).toBe(false);
    expect(YakuCatalogContentSchema.safeParse({ ...yakuCatalogData, yaku: [yakuCatalogData.yaku[0], yakuCatalogData.yaku[0]] }).success).toBe(false);
    expect(YakuLocaleSchema.safeParse({ ...yakuLocaleData, extra: 1 }).success).toBe(false);
    expect(CheatSheetContentSchema.safeParse({ id: 'cs', version: '1', languages: ['en'], doraIndicator: '9m', tiers: ['legendary'] }).success).toBe(false);
    expect(GlossaryLocaleSchema.safeParse({ entries: [{ id: 'a', term: 'A', shortMeaning: 'x', definition: 'y' }, { id: 'a', term: 'B', shortMeaning: 'x', definition: 'y' }] }).success).toBe(false);
    expect(ChapterContentSchema.parse({ ...chapterData, blocks: [{ type: 'yaku_catalog', tiers: ['starter'] }, { type: 'glossary_block', titleKey: 'h' }] }).blocks).toHaveLength(2);
  });

  it('renders yaku_catalog and an alphabetically sorted glossary_block in the book', () => {
    const glossary = GlossaryLocaleSchema.parse({
      entries: [
        { id: 'yaku', term: 'Yaku', shortMeaning: 'Scoring pattern.', definition: 'You need at least one.', introducedStep: 5 },
        { id: 'dora', term: 'Dora', reading: 'ドラ', shortMeaning: 'Bonus tile.', definition: 'Adds han.' },
        { id: 'chi', term: 'chi', shortMeaning: 'Call a sequence.', definition: 'Only from the left.' },
      ],
    });
    const content = ChapterContentSchema.parse({ ...chapterData, blocks: [{ type: 'yaku_catalog', titleKey: 'h', tiers: ['starter', 'yakuman'] }, { type: 'glossary_block', titleKey: 'title' }] });
    const book = BookContentSchema.parse({ id: 'book', version: '1.0', languages: ['en'], chapters: ['ch01-tiles'] });
    const html = renderBookHtml({ lang: 'en', book, ui, chapters: [{ content, strings: ChapterLocaleSchema.parse(chapterStrings) }], faces, fontBaseUrl, yaku, glossary });
    expect((html.match(/class="yaku-card /g) ?? []).length).toBe(4);
    expect(html).toContain('Closed only');
    expect(html).toContain('Closed 1 han · Open 1 han');
    expect(html).toContain('>Yakuman</span>');
    expect(html).toContain('>Sequence</text>');
    const order = [...html.matchAll(/<span class="glossary-term">([^<]+)</g)].map((m) => m[1]);
    expect(order).toEqual(['chi', 'Dora', 'Yaku']);
    expect(html).toContain('Step 5');
    expect(() => renderBookHtml({ lang: 'en', book, ui, chapters: [{ content, strings: chapterStrings }], faces, fontBaseUrl })).toThrow(/yaku_catalog/);
  });

  it('sorts glossary terms per language', () => {
    const ru = sortGlossaryEntries([{ term: 'Яку' }, { term: 'Дора' }, { term: 'ёкай' }, { term: 'Агари' }], 'ru').map((e) => e.term);
    expect(ru).toEqual(['Агари', 'Дора', 'ёкай', 'Яку']);
    const fr = sortGlossaryEntries([{ term: 'Éventail' }, { term: 'Dora' }, { term: 'Fermé' }], 'fr').map((e) => e.term);
    expect(fr).toEqual(['Dora', 'Éventail', 'Fermé']);
  });

  it('renders the Expanded Visual Yaku & Scoring booklet', () => {
    const content = CheatSheetContentSchema.parse({ id: 'cheat-sheet-yaku', version: '1', languages: ['en'], doraIndicator: '9m', tiers: ['starter', 'yakuman'] });
    const locale = CheatSheetLocaleSchema.parse({
      docTitle: 'Yaku & Scoring',
      docSubtitle: 'Keep it on the table',
      editionBadge: 'Family Edition',
      quickStartTitle: 'Quick Start',
      kanjiDecoderTitle: 'Kanji Decoder',
      kanjiManzuNote: '5 is often written 伍.',
      kanjiHonorsNote: 'Winds then dragons.',
      turnCallsTitle: 'Turn & Calls',
      turnCallsItems: ['Draw, then discard', '[[Pon]] from anyone'],
      doraCycleTitle: 'Dora Cycle',
      doraLabels: { numbersTitle: 'Numbers', windsTitle: 'Winds', dragonsTitle: 'Dragons', indicator: 'Indicator', dora: 'Dora' },
      tenbouTitle: 'Point Sticks',
      yakuGuideTitle: 'Yaku Field Guide',
      yakuGuideIntro: 'Every winning hand needs one yaku.',
      scoringTitle: 'Quick Scoring',
      scoringIntro: 'Non-dealer / dealer payouts.',
      fourPlayerTableTitle: '4 players',
      fourPlayerHeaders: ['Han', 'Ron', 'Tsumo'],
      fourPlayerRows: [['1', '1,000', '300/500'], ['Mangan', '8,000', '2,000/4,000']],
      threePlayerTableTitle: '3 players',
      threePlayerHeaders: ['Han', 'Ron'],
      threePlayerRows: [['1', '1,000']],
      extraPayoutsTitle: 'Extras',
      extraPayoutsItems: ['Honba: +300', 'Noten: 3,000 split'],
    });
    expect(CheatSheetLocaleSchema.safeParse({ ...locale, threePlayerRows: [['1']] }).success).toBe(false);
    const html = renderYakuBookletHtml({ lang: 'en', content, locale, yaku, ui, faces, fontBaseUrl });
    expect(html.startsWith('<!DOCTYPE html>\n<html lang="en">')).toBe(true);
    expect((html.match(/<section class="yb-page\b/g) ?? []).length).toBe(4);
    for (const page of ['yaku-cover', 'quick-start', 'yaku-guide', 'scoring']) expect(html).toContain(`data-page="${page}"`);
    for (const t of ['1m', '5m', '9m', '1z', '7z'] as const) expect(html).toContain(faces[t]);
    expect(html).toContain('5 is often written 伍.');
    expect(html).toContain('<span class="term">Pon</span>');
    expect((html.match(/class="yaku-card /g) ?? []).length).toBe(4);
    expect(html).toContain('data-tier="yakuman"');
    expect(html).not.toContain('data-tier="mid"');
    expect(html).toContain('<span class="term">1,000-point stick</span>');
    expect(html).toContain('Learn these first, Alice!');
    expect(html).toContain('<td>2,000/4,000</td>');
    expect(html).toContain('Honba: +300');
    expect(html).toContain('break-inside:avoid');
    expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
    expect(() => renderYakuBookletHtml({ lang: 'en', content: { ...content, tiers: ['mid'] }, locale, yaku, ui, faces, fontBaseUrl })).toThrow(/tier "mid"/);
  });

  it('1-column Yaku booklet with embedded Fu Workshop and sorted Glossary', () => {
    const content = CheatSheetContentSchema.parse({ id: 'cheat-sheet-yaku', version: '1', languages: ['en'], doraIndicator: '9m', tiers: ['starter', 'yakuman'] });
    const locale = CheatSheetLocaleSchema.parse({
      docTitle: 'Yaku & Scoring',
      docSubtitle: 'Keep it on the table',
      editionBadge: 'Family Edition',
      quickStartTitle: 'Quick Start',
      kanjiDecoderTitle: 'Kanji Decoder',
      kanjiManzuNote: '5 is often written 伍.',
      kanjiHonorsNote: 'Winds then dragons.',
      turnCallsTitle: 'Turn & Calls',
      turnCallsItems: ['Draw, then discard'],
      doraCycleTitle: 'Dora Cycle',
      doraLabels: { numbersTitle: 'Numbers', windsTitle: 'Winds', dragonsTitle: 'Dragons' },
      tenbouTitle: 'Point Sticks',
      yakuGuideTitle: 'Yaku Field Guide',
      yakuGuideIntro: 'Every winning hand needs one yaku.',
      scoringTitle: 'Quick Scoring',
      scoringIntro: 'Payouts.',
      fourPlayerTableTitle: '4P',
      fourPlayerHeaders: ['Han', 'Ron'],
      fourPlayerRows: [['1', '1,000']],
      threePlayerTableTitle: '3P',
      threePlayerHeaders: ['Han', 'Ron'],
      threePlayerRows: [['1', '1,000']],
      extraPayoutsTitle: 'Extras',
      extraPayoutsItems: ['Honba: +300'],
      fuTitle: 'Fu Workshop',
      fuIntro: 'Count fu carefully.',
      fuHeaders: ['Situation', 'Fu'],
      fuRows: [['Base hand', '30'], ['Tsumo', '+2']],
      fuWorkedTitle: 'Worked Example',
      fuWorkedItems: ['30 fu + 2 tsumo = 32 → round up to 40'],
      glossaryTitle: 'Glossary',
      glossaryIntro: 'Key terms.',
    });
    const glossary = GlossaryLocaleSchema.parse({
      entries: [
        { id: 'yaku', term: 'Yaku', shortMeaning: 'Scoring pattern', definition: 'Required to win.' },
        { id: 'chi', term: 'Chi', shortMeaning: 'Sequence call', definition: 'Only from the left.' },
      ],
    });
    const html = renderYakuBookletHtml({ lang: 'en', content, locale, yaku, ui, faces, fontBaseUrl, glossary });
    // 1-column layout
    expect(html).toContain('cols-1');
    // Fu Workshop section
    expect(html).toContain('Fu Workshop');
    expect(html).toContain('Worked Example');
    expect(html).toContain('30 fu + 2');
    // Sorted glossary (chi before Yaku)
    const order = [...html.matchAll(/<span class="glossary-term">([^<]+)</g)].map((m) => m[1]);
    expect(order).toEqual(['Chi', 'Yaku']);
    expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
  });
});

describe('table_setup and wall_build_strip schema & rendering', () => {
  it('validates table_setup and wall_build_strip block schemas', () => {
    const tsBlock = { type: 'table_setup', mode: 'pile', labelsKey: 'tableSetup', handCount: 4 };
    expect(ChapterContentSchema.safeParse({ ...chapterData, blocks: [tsBlock] }).success).toBe(true);
    const badMode = { type: 'table_setup', mode: 'unknown', labelsKey: 'x' };
    expect(ChapterContentSchema.safeParse({ ...chapterData, blocks: [badMode] }).success).toBe(false);
    const wbBlock = { type: 'wall_build_strip', labelsKey: 'wallBuild' };
    expect(ChapterContentSchema.safeParse({ ...chapterData, blocks: [wbBlock] }).success).toBe(true);
  });

  it('validates puzzle choices schema', () => {
    const withChoices = {
      ...chapterData,
      blocks: [{
        type: 'puzzle_set', id: 'q', titleKey: 'h',
        puzzles: [{ id: 'q1', promptKey: 'p', answerKey: 'h', explanationKey: 'p',
          choices: [
            { label: 'A', tile: '1m' },
            { label: 'B', tile: '2m' },
          ],
        }],
      }],
    };
    expect(ChapterContentSchema.safeParse(withChoices).success).toBe(true);
    // Can't have both tile and tiles
    const badChoice = { ...withChoices, blocks: [{ ...withChoices.blocks[0], puzzles: [{ id: 'q1', promptKey: 'p', answerKey: 'h', explanationKey: 'p', choices: [{ label: 'A', tile: '1m', tiles: ['2m'] }] }] }] };
    expect(ChapterContentSchema.safeParse(badChoice).success).toBe(false);
    // Need at least 2 choices
    const oneChoice = { ...withChoices, blocks: [{ ...withChoices.blocks[0], puzzles: [{ id: 'q1', promptKey: 'p', answerKey: 'h', explanationKey: 'p', choices: [{ label: 'A', tile: '1m' }] }] }] };
    expect(ChapterContentSchema.safeParse(oneChoice).success).toBe(false);
  });

  it('renders puzzle choices (A/B/C/D) in book HTML', () => {
    const ui = UiLocaleSchema.parse(uiData);
    const book = BookContentSchema.parse({ id: 'book', version: '1.0', languages: ['en'], chapters: ['ch01-tiles'] });
    const content = ChapterContentSchema.parse({
      ...chapterData,
      blocks: [{
        type: 'puzzle_set', id: 'q', titleKey: 'h',
        puzzles: [{ id: 'q1', promptKey: 'p', answerKey: 'h', explanationKey: 'p',
          choices: [{ label: 'West', tile: '3z' }, { label: 'East', tile: '1z' }, { label: 'Dragon', tile: '7z' }],
        }],
      }],
    });
    const html = renderBookHtml({ lang: 'en', book, ui, chapters: [{ content, strings: ChapterLocaleSchema.parse(chapterStrings) }], faces, fontBaseUrl });
    expect(html).toContain('puzzle-choices');
    expect(html).toContain('choice-letter');
    expect(html).not.toMatch(/undefined|NaN/);
  });
});

describe('renderCompassHtml', () => {
  const seat = (name: string) => ({ name, positionHint: `${name} hint` });
  const base = { centerTitle: 'WIND\nCOMPASS', centerSubtitle: 'Counter-clockwise', diceHint: 'Roll', startBadge: 'start' };
  const locale = CompassLocaleSchema.parse({
    docTitle: 'Compass',
    docSubtitle: 'Guide',
    windNames: { east: 'E', south: 'S', west: 'W', north: 'N' },
    fourPlayer: {
      headerTitle: 'Four players',
      headerBadge: '4P',
      headerSubtitle: 'Sub',
      compass: { ...base, seats: { east: { ...seat('East'), role: 'Dealer' }, south: seat('South'), west: seat('West'), north: seat('North') } },
      setupStripTitle: 'Setup',
      setupSteps: [1, 2, 3, 4].map((n) => ({ number: String(n), title: `Step ${n}`, detail: 'Do it' })),
      rotationTitle: 'Next dealer',
      rotationCaption: 'Passes right',
    },
    threePlayer: {
      headerTitle: 'Three players',
      headerBadge: '3P',
      headerSubtitle: 'Sub',
      compass: { ...base, seats: { east: seat('East'), south: seat('South'), west: seat('West') } },
      remindersTitle: 'Reminders',
      reminders: [1, 2, 3, 4].map((n) => ({ badge: `R${n}`, title: `Rem ${n}`, detail: 'Remember' })),
      rotationTitle: 'Next dealer',
      rotationCaption: 'Passes right',
    },
  });
  const content = CompassContentSchema.parse({
    id: 'compass',
    version: '1',
    languages: ['en'],
    pages: {
      '4p': { setupSteps: ['dice', 'wall', 'count', 'dead_wall'].map((icon, i) => ({ id: `s${i}`, icon })) },
      '3p': { reminders: [{ id: 'r0', icon: 'tiles', tiles: ['2m', '8m'] }, { id: 'r1', icon: 'no_chii' }, { id: 'r2', icon: 'kita' }, { id: 'r3', icon: 'dice' }] },
    },
  });

  it('renders exactly two A4 sheets with compass, cards and rotation SVGs', () => {
    const html = renderCompassHtml({ lang: 'en', content, locale, faces, fontBaseUrl });
    expect(html).toContain('@page{size:A4 portrait;margin:10mm 11mm;}');
    expect(html).toContain("@font-face{font-family:'PT Sans'");
    expect((html.match(/<section class="sheet"/g) ?? []).length).toBe(2);
    expect(html).toContain('data-mode="4p"');
    expect(html).toContain('data-mode="3p"');
    expect((html.match(/class="card"/g) ?? []).length).toBe(8);
    expect((html.match(/<svg /g) ?? []).length).toBe(12);
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it('throws when locale and structure disagree', () => {
    const short = { ...locale, fourPlayer: { ...locale.fourPlayer, setupSteps: locale.fourPlayer.setupSteps.slice(0, 3) } };
    expect(() => renderCompassHtml({ lang: 'en', content, locale: short, faces, fontBaseUrl })).toThrow(/4 4-player setup steps but the locale provides 3/);
  });
});

describe('build helpers', () => {
  it('finds TOC marker pages even when pdf.js splits or spaces the text', () => {
    const pages = ['Cover', 'Contents', '[[TOC:ch00-welcome]]Welcome', 'more', '[[TOC: ch01-\ntiles]]Step 1'];
    expect(findTocPages(pages, ['ch00-welcome', 'ch01-tiles', 'ch02-x'])).toEqual({ pages: { 'ch00-welcome': 3, 'ch01-tiles': 5 }, missing: ['ch02-x'] });
    // "ch01" must not match "ch01-tiles".
    expect(findTocPages(pages, ['ch01']).missing).toEqual(['ch01']);
  });

  it('generates URL-encoded @font-face rules', () => {
    const css = fontFaceCss('file:///My%20Docs/fonts');
    expect(css).toContain("url('file:///My%20Docs/fonts/PTSans-Bold.ttf') format('truetype');font-weight:700;font-style:normal;");
    expect(css.match(/@font-face/g)).toHaveLength(9);
  });

  it('parses CLI arguments', () => {
    expect(parseCliArgs([])).toEqual({ targets: ['book', 'compass', 'cutout', 'yaku', 'answers'], langs: ['en', 'ru', 'fr', 'de'], review: false, root: undefined, out: undefined });
    expect(parseCliArgs(['--target', 'compass', '--lang=ru'])).toMatchObject({ targets: ['compass'], langs: ['ru'], review: false });
    expect(parseCliArgs(['--target=answers,yaku', '--review'])).toMatchObject({ targets: ['yaku', 'answers'], review: true });
    expect(() => parseCliArgs(['--target', 'poster'])).toThrow(/book, compass, yaku, answers or all/);
    expect(() => parseCliArgs(['--lang', 'xx'])).toThrow(/--lang/);
    expect(() => parseCliArgs(['--target'])).toThrow(/needs a value/);
  });

  it('loads and interpolates the fixture project', () => {
    const paths = resolveProjectPaths({ root: FIXTURE });
    const fr = loadBook('fr', paths);
    expect(fr.chapters.map((c) => c.content.id)).toEqual(['ch00-welcome', 'ch01-tiles']);
    expect(fr.ui.familyLine).toBe('Pour Alex, Alice, Carol, Dave, Mamie et Papi');
    expect(fr.ui.stepLabel).toBe('Étape {n}');
    expect(fr.chapters[1]?.strings['puzzles.q2.prompt']).toBe('Dave attend une tuile. Laquelle ?');
    const ru = loadCompass('ru', paths);
    expect(ru.locale.fourPlayer.setupSteps).toHaveLength(4);
    const html = renderBookHtml({ lang: 'fr', book: fr.book, ui: fr.ui, chapters: fr.chapters, faces, fontBaseUrl });
    expect(html).toContain('Étape 1');
  });
});

describe('validator', () => {
  it('passes the fixture project with zero errors (en/ru/fr only)', () => {
    // The fixture only has en/ru/fr locales (no de), so we scope to those languages.
    const report = validateProject(resolveProjectPaths({ root: FIXTURE }), ['en', 'ru', 'fr']);
    const errors = report.sections.flatMap((s) => s.errors);
    expect(errors).toEqual([]);
    expect(report.sections.every((s) => s.passed > 0)).toBe(true);
  });

  it('--lang en,ru scoped validation: only checks those two languages', () => {
    // With --lang en,ru scoping, the fixture project must pass with no errors.
    const report = validateProject(resolveProjectPaths({ root: FIXTURE }), ['en', 'ru']);
    const errors = report.sections.flatMap((s) => s.errors);
    expect(errors).toEqual([]);
  });

  it('reports missing content for an empty root', () => {
    const report = validateProject(resolveProjectPaths({ root: join(FIXTURE, 'does-not-exist') }));
    expect(report.errorCount).toBeGreaterThan(0);
    expect(report.sections.find((s) => s.title.startsWith('Content'))?.errors.join('\n')).toMatch(/Missing file: content\/book\.yaml/);
  });

  it('treats Russian case placeholders as the same participant and ignores RU-only name forms', () => {
    expect(normalizePlaceholder('player2_gen')).toBe('player2');
    expect(normalizePlaceholder('grandpa_prep')).toBe('grandpa');
    expect(normalizePlaceholder('n')).toBe('n');
    expect(compareLocaleParity({ a: 'Give it to {player2}', b: '{grandma} and {player1}' }, { a: 'Отдай {player2_dat}', b: 'с {grandma_ins} и {player1_ins}' })).toEqual([]);
    expect(compareLocaleParity({ a: '{player2}' }, { a: '{player3_gen}' })[0]?.kind).toBe('placeholder');
    const ruNames = { ...names, player2_gen: 'Алисы', player2_dat: 'Алисе' };
    expect(compareLocaleParity(baseNamesOnly(names), baseNamesOnly(ruNames))).toEqual([]);
    expect(compareLocaleParity(names, ruNames).map((i) => i.kind)).toEqual(['extra', 'extra']);
  });

  it('detects key & placeholder drift between languages', () => {
    const issues = compareLocaleParity({ a: 'Hi {player2}', b: ['x', 'y'], c: { d: 'z' } }, { a: 'Salut {player1}', b: ['x'], c: { d: 'z', e: 'extra' } });
    expect(issues.map((i) => i.kind).sort()).toEqual(['extra', 'missing', 'placeholder']);
    expect(issues.find((i) => i.kind === 'placeholder')?.message).toContain('{player2}');
  });

  it('sanity-checks hands and tile copies', () => {
    expect(checkHandDsl('123m 456p 789s 11z 22z + tsumo(2z)', 'ok').errors).toEqual([]);
    expect(checkHandDsl('11111m', 'five').errors[0]).toMatch(/1m appears 5 times/);
    expect(checkHandDsl('5550m', 'fives').errors).toEqual([]);
    expect(checkHandDsl('55550m', 'too many fives').errors[0]).toMatch(/5m appears 5 times/);
    expect(checkHandDsl('123m456m789m123p456p', 'big').errors[0]).toMatch(/15 tiles/);
    expect(checkHandDsl('12x', 'bad').errors[0]).toMatch(/Tile DSL error/);
    expect(checkTileCopies(['0p', '0p'], 'reds').warnings[0]).toMatch(/red five 0p/);
  });

  it('collects every locale key referenced by a chapter', () => {
    const refs = collectKeyReferences(ChapterContentSchema.parse(chapterData));
    const keys = new Set(refs.map((r) => r.key));
    for (const k of ['title', 'subtitle', 'h', 'p', 'items', 'seq', 'reading', 'count', 'wall', 'cycle', 'headers', 'rows']) expect(keys.has(k)).toBe(true);
    expect(refs.find((r) => r.key === 'rows')?.shape).toBe('table');
    expect(refs.find((r) => r.key === 'wall')?.shape).toBe('map');
  });
});

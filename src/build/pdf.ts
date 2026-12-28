/**
 * 2-Pass Playwright PDF builder (local Google Chrome, `channel: 'chrome'`).
 *
 *   Pass 1: render the book with "..." TOC placeholders -> temp PDF -> pdf.js finds each
 *           chapter's invisible `[[TOC:id]]` marker -> exact 1-based page numbers.
 *   Pass 2: re-render with those numbers -> final PDF, re-verified (extra passes only if the
 *           numbers moved, which should never happen since digits replace a same-width "...").
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type Browser, type Page, chromium } from 'playwright-core';
import { loadTileFaces } from '../assets/tile-faces.js';
import { hasPuzzles, renderAnswerKeyHtml, renderBookHtml, renderCompassCutoutHtml, renderCompassHtml, renderYakuBookletHtml } from '../render/index.js';
import { SUPPORTED_LANGS, type SupportedLang } from '../schema/index.js';
import { type ProjectPaths, fontBaseUrl, hasYakuBooklet, loadBook, loadCompass, loadYakuBooklet, resolveProjectPaths } from './content-loader.js';
import { extractTocPagesFromPdf, getPdfPageCount } from './pdf-text.js';

export { extractPdfPageTexts, extractTocPagesFromPdf, findTocPages, getPdfPageCount, TocExtractionError } from './pdf-text.js';

export const COMPASS_PAGE_COUNT = 2;
const MAX_TOC_PASSES = 4;

export function bookPdfName(lang: SupportedLang): string {
  return `mahjong-book-${lang}.pdf`;
}
export function compassPdfName(lang: SupportedLang): string {
  return `table-compass-${lang}.pdf`;
}
export function compassCutoutPdfName(lang: SupportedLang): string {
  return `compass-3d-cutout-${lang}.pdf`;
}
export function yakuPdfName(lang: SupportedLang): string {
  return `cheat-sheet-yaku-${lang}.pdf`;
}
export function answerKeyPdfName(lang: SupportedLang): string {
  return `answer-key-${lang}.pdf`;
}
export function reviewPdfName(lang: SupportedLang | 'all'): string {
  return lang === 'all' ? 'review-all-languages.pdf' : `review-complete-${lang}.pdf`;
}
/** Order of documents inside a review PDF. */
export function documentPdfNames(lang: SupportedLang): string[] {
  return [bookPdfName(lang), answerKeyPdfName(lang), compassPdfName(lang), compassCutoutPdfName(lang), yakuPdfName(lang)];
}
/** Final HTML kept next to the build for the visual QA pass. */
export function keptHtmlPath(paths: ProjectPaths, pdfName: string): string {
  return join(paths.tmpDir, pdfName.replace(/\.pdf$/, '.html'));
}

/** Launches local Google Chrome. Set `CHROME_PATH` to use a specific executable instead. */
export async function launchChrome(): Promise<Browser> {
  const executablePath = process.env.CHROME_PATH;
  try {
    return await chromium.launch(executablePath ? { executablePath, headless: true } : { channel: 'chrome', headless: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message.split('\n')[0] : String(err);
    throw new Error(`Could not launch Google Chrome (${msg}). Install Chrome or set CHROME_PATH to a Chromium-based browser.`);
  }
}

export interface FontStatus {
  family: string;
  weight: string;
  style: string;
  status: string;
}

/** Forces every declared `@font-face` to load and returns their statuses. */
export async function loadAllFonts(page: Page): Promise<FontStatus[]> {
  return page.evaluate(async () => {
    const faces = [...document.fonts];
    await Promise.allSettled(faces.map((f) => f.load()));
    await document.fonts.ready;
    return faces.map((f) => ({ family: f.family.replace(/^["']|["']$/g, ''), weight: f.weight, style: f.style, status: f.status }));
  });
}

/**
 * New page with a `__name` shim: tsx/esbuild (`keepNames`) wraps named inner functions in
 * `__name(...)`, which would otherwise break functions serialized by `page.evaluate`.
 */
export async function newPage(browser: Browser): Promise<Page> {
  const page = await browser.newPage();
  await page.addInitScript({ content: 'globalThis.__name = globalThis.__name || ((fn) => fn);' });
  return page;
}

/** Opens an HTML file from disk (so `file://` fonts resolve) and waits for fonts. Throws on font errors. */
export async function openHtmlFile(browser: Browser, htmlPath: string): Promise<{ page: Page; fonts: FontStatus[] }> {
  const page = await newPage(browser);
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' });
  await page.emulateMedia({ media: 'print' });
  const fonts = await loadAllFonts(page);
  const failed = fonts.filter((f) => f.status !== 'loaded');
  if (failed.length > 0) {
    await page.close();
    throw new Error(`Fonts failed to load for ${htmlPath}: ${failed.map((f) => `${f.family} ${f.weight} ${f.style} (${f.status})`).join(', ')}`);
  }
  return { page, fonts };
}

/** Writes `html` to `htmlPath` and prints it to `pdfPath` using CSS `@page` sizing. */
export async function printHtmlToPdf(browser: Browser, html: string, htmlPath: string, pdfPath: string): Promise<void> {
  writeFileSync(htmlPath, html, 'utf8');
  const { page } = await openHtmlFile(browser, htmlPath);
  try {
    await page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, outline: false, tagged: true });
  } finally {
    await page.close();
  }
}

export interface BuildOptions {
  paths?: ProjectPaths;
  /** Reuse an already-launched browser (the CLI shares one across all builds). */
  browser?: Browser;
  log?: (message: string) => void;
}

async function withBrowser<T>(options: BuildOptions, fn: (browser: Browser) => Promise<T>): Promise<T> {
  if (options.browser) return fn(options.browser);
  const browser = await launchChrome();
  try {
    return await fn(browser);
  } finally {
    await browser.close();
  }
}

function sameToc(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

export interface BookBuildResult {
  lang: SupportedLang;
  pdfPath: string;
  htmlPath: string;
  pageCount: number;
  tocPages: Record<string, number>;
  passes: number;
}

export async function buildBookPdf(lang: SupportedLang, options: BuildOptions = {}): Promise<BookBuildResult> {
  const paths = options.paths ?? resolveProjectPaths();
  const log = options.log ?? (() => {});
  mkdirSync(paths.tmpDir, { recursive: true });
  const loaded = loadBook(lang, paths);
  const faces = loadTileFaces(paths.tilesRawDir);
  const chapterIds = loaded.chapters.map((c) => c.content.id);
  const name = bookPdfName(lang);
  const render = (tocPages?: Record<string, number>) =>
    renderBookHtml({ lang, book: loaded.book, ui: loaded.ui, chapters: loaded.chapters, faces, fontBaseUrl: fontBaseUrl(paths), tocPages, yaku: loaded.yaku, glossary: loaded.glossary });

  return withBrowser(options, async (browser) => {
    // Pass 1: placeholders.
    const pass1Html = join(paths.tmpDir, name.replace(/\.pdf$/, '.pass1.html'));
    const pass1Pdf = join(paths.tmpDir, name.replace(/\.pdf$/, '.pass1.pdf'));
    log(`[${lang}] book pass 1: measuring chapter pages`);
    await printHtmlToPdf(browser, render(), pass1Html, pass1Pdf);
    let tocPages = await extractTocPagesFromPdf(pass1Pdf, chapterIds);

    // Pass 2+: real numbers until stable.
    const finalPdf = join(paths.distDir, name);
    const finalHtml = keptHtmlPath(paths, name);
    for (let pass = 2; pass <= MAX_TOC_PASSES; pass++) {
      log(`[${lang}] book pass ${pass}: rendering with verified TOC`);
      await printHtmlToPdf(browser, render(tocPages), finalHtml, finalPdf);
      const verified = await extractTocPagesFromPdf(finalPdf, chapterIds);
      if (sameToc(tocPages, verified)) {
        const finalCount = await padToMultipleOfFour(finalPdf);
        return { lang, pdfPath: finalPdf, htmlPath: finalHtml, pageCount: finalCount, tocPages: verified, passes: pass };
      }
      tocPages = verified;
    }
    throw new Error(`[${lang}] TOC page numbers did not stabilize after ${MAX_TOC_PASSES} passes`);
  });
}

export interface CompassBuildResult {
  lang: SupportedLang;
  pdfPath: string;
  htmlPath: string;
  pageCount: number;
}

export class CompassPageCountError extends Error {
  constructor(
    readonly pdfPath: string,
    readonly pageCount: number,
  ) {
    super(`${pdfPath} has ${pageCount} pages; the tabletop compass must be exactly ${COMPASS_PAGE_COUNT}. Content is overflowing a sheet.`);
    this.name = 'CompassPageCountError';
  }
}

export async function buildCompassPdf(lang: SupportedLang, options: BuildOptions = {}): Promise<CompassBuildResult> {
  const paths = options.paths ?? resolveProjectPaths();
  const log = options.log ?? (() => {});
  mkdirSync(paths.tmpDir, { recursive: true });
  const loaded = loadCompass(lang, paths);
  const faces = loadTileFaces(paths.tilesRawDir);
  const name = compassPdfName(lang);
  const html = renderCompassHtml({ lang, content: loaded.content, locale: loaded.locale, faces, fontBaseUrl: fontBaseUrl(paths) });
  return withBrowser(options, async (browser) => {
    const pdfPath = join(paths.distDir, name);
    const htmlPath = keptHtmlPath(paths, name);
    log(`[${lang}] compass: rendering`);
    await printHtmlToPdf(browser, html, htmlPath, pdfPath);
    const pageCount = await getPdfPageCount(pdfPath);
    if (pageCount !== COMPASS_PAGE_COUNT) throw new CompassPageCountError(pdfPath, pageCount);
    return { lang, pdfPath, htmlPath, pageCount };
  });
}

export interface SimpleBuildResult {
  lang: SupportedLang;
  pdfPath: string;
  htmlPath: string;
  pageCount: number;
}

/** Skipped build (the project has no source for that companion). */
export interface SkippedBuild {
  lang: SupportedLang;
  skipped: true;
  reason: string;
}

async function buildSimplePdf(lang: SupportedLang, name: string, html: string, options: BuildOptions, label: string): Promise<SimpleBuildResult> {
  const paths = options.paths ?? resolveProjectPaths();
  const log = options.log ?? (() => {});
  return withBrowser(options, async (browser) => {
    const pdfPath = join(paths.distDir, name);
    const htmlPath = keptHtmlPath(paths, name);
    log(`[${lang}] ${label}: rendering`);
    await printHtmlToPdf(browser, html, htmlPath, pdfPath);
    return { lang, pdfPath, htmlPath, pageCount: await getPdfPageCount(pdfPath) };
  });
}

/** `dist/compass-3d-cutout-{lang}.pdf`: exact 1:1 glue-on paper cutouts for the 3D-printed bases (1 A4 page). */
export async function buildCompassCutoutPdf(lang: SupportedLang, options: BuildOptions = {}, laminated = false): Promise<SimpleBuildResult> {
  const paths = options.paths ?? resolveProjectPaths();
  mkdirSync(paths.tmpDir, { recursive: true });
  const loaded = loadCompass(lang, paths);
  const faces = loadTileFaces(paths.tilesRawDir);
  const html = renderCompassCutoutHtml({ lang, content: loaded.content, locale: loaded.locale, faces, fontBaseUrl: fontBaseUrl(paths), laminated });
  const filename = `compass-3d-cutout-${laminated ? 'laminated-' : ''}${lang}.pdf`;
  return buildSimplePdf(lang, filename, html, { ...options, paths }, '3D compass cutout');
}

/** Pads a duplex Wire-O book with 1 trailing blank page if odd, avoiding an exposed unprinted recto back leaf. */
async function padToEven(pdfPath: string): Promise<number> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(readFileSync(pdfPath));
  if (doc.getPageCount() % 2 === 1) {
    const { width, height } = doc.getPage(0).getSize();
    doc.addPage([width, height]);
    writeFileSync(pdfPath, await doc.save());
  }
  return doc.getPageCount();
}

/** Ensures a Wire-O booklet with a Back Cover has at least `minPages` and a multiple of 4 pages, inserting blank pages right before the Back Cover if needed. */
async function ensureBackCoverBooklet(pdfPath: string, minPages = 20): Promise<number> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(readFileSync(pdfPath));
  let count = doc.getPageCount();
  const target = Math.max(minPages, Math.ceil(count / 4) * 4);
  if (count >= 2 && target > count) {
    const last = doc.getPage(count - 1);
    const { width, height } = last.getSize();
    for (let i = 0; i < target - count; i++) {
      doc.insertPage(doc.getPageCount() - 1, [width, height]);
    }
    writeFileSync(pdfPath, await doc.save());
    count = doc.getPageCount();
  }
  return count;
}

/** Pads a booklet with trailing blank pages until pageCount >= minPages and pageCount % 4 === 0 (Bookfactory.ch requirement). */
async function padToMultipleOfFour(pdfPath: string, minPages = 4): Promise<number> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await PDFDocument.load(readFileSync(pdfPath));
  const count = doc.getPageCount();
  const target = Math.max(minPages, Math.ceil(count / 4) * 4);
  if (target > count) {
    const { width, height } = doc.getPage(0).getSize();
    for (let i = 0; i < target - count; i++) doc.addPage([width, height]);
    writeFileSync(pdfPath, await doc.save());
  }
  return doc.getPageCount();
}

/** `dist/cheat-sheet-yaku-{lang}.pdf`: Combined Wire-O Companion (Front Cover 30-Yaku + Quick Start + Full Yaku + Fu + Glossary + Step 1–11 Answer Key + Scorekeepers + Back Cover Scoring). Auto-picks exact Scorekeeper page count so total pages is an exact multiple of 4 >= 24 with ZERO blank pages! */
export async function buildYakuBookletPdf(lang: SupportedLang, options: BuildOptions = {}): Promise<SimpleBuildResult | SkippedBuild> {
  const paths = options.paths ?? resolveProjectPaths();
  if (!hasYakuBooklet(paths)) return { lang, skipped: true, reason: 'content/cheat-sheet-yaku.yaml not found' };
  mkdirSync(paths.tmpDir, { recursive: true });
  const loaded = loadYakuBooklet(lang, paths);
  const bookLoaded = loadBook(lang, paths);
  const faces = loadTileFaces(paths.tilesRawDir);
  const { loadGlossary } = await import('./content-loader.js');
  const glossary = loadGlossary(paths, lang, loaded.names);

  // Pass 1: measure with 0 scorekeeper pages, then add exact Scorekeeper pages so total >= 24 AND total % 4 === 0 with ZERO blank pages!
  const html0 = renderYakuBookletHtml({
    lang,
    content: loaded.content,
    locale: loaded.locale,
    yaku: loaded.yaku,
    ui: loaded.ui,
    faces,
    fontBaseUrl: fontBaseUrl(paths),
    glossary,
    chapters: bookLoaded.chapters,
    scorekeeperPages: 0,
  });
  const pass1 = await buildSimplePdf(lang, yakuPdfName(lang), html0, { ...options, paths }, 'yaku booklet (measure)');
  const target = Math.max(24, Math.ceil(pass1.pageCount / 4) * 4);
  const neededSk = target - pass1.pageCount;
  if (neededSk === 0) return pass1;

  const htmlFinal = renderYakuBookletHtml({
    lang,
    content: loaded.content,
    locale: loaded.locale,
    yaku: loaded.yaku,
    ui: loaded.ui,
    faces,
    fontBaseUrl: fontBaseUrl(paths),
    glossary,
    chapters: bookLoaded.chapters,
    scorekeeperPages: neededSk,
  });
  const res = await buildSimplePdf(lang, yakuPdfName(lang), htmlFinal, { ...options, paths }, 'yaku booklet');
  const pageCount = await ensureBackCoverBooklet(res.pdfPath, 24);
  return { ...res, pageCount };
}

/** `dist/answer-key-{lang}.pdf`, skipped when no chapter has a `puzzle_set`. Backstitch min 16 pages, step 4. */
export async function buildAnswerKeyPdf(lang: SupportedLang, options: BuildOptions = {}): Promise<SimpleBuildResult | SkippedBuild> {
  const paths = options.paths ?? resolveProjectPaths();
  mkdirSync(paths.tmpDir, { recursive: true });
  const loaded = loadBook(lang, paths);
  if (!hasPuzzles(loaded.chapters)) return { lang, skipped: true, reason: 'no chapter has puzzle_set blocks' };
  const faces = loadTileFaces(paths.tilesRawDir);
  const html = renderAnswerKeyHtml({ lang, book: loaded.book, ui: loaded.ui, chapters: loaded.chapters, faces, fontBaseUrl: fontBaseUrl(paths) });
  const res = await buildSimplePdf(lang, answerKeyPdfName(lang), html, { ...options, paths }, 'answer key');
  const pageCount = await padToMultipleOfFour(res.pdfPath, 20);
  return { ...res, pageCount };
}

/** Losslessly concatenates PDFs (page copies, no re-rendering) with pdf-lib. Missing inputs are skipped. */
export async function mergePdfs(inputs: readonly string[], outPath: string, title?: string): Promise<{ pdfPath: string; pageCount: number; inputs: string[] }> {
  const { PDFDocument } = await import('pdf-lib');
  const out = await PDFDocument.create();
  const used: string[] = [];
  for (const file of inputs) {
    if (!existsSync(file)) continue;
    const src = await PDFDocument.load(readFileSync(file));
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const page of pages) out.addPage(page);
    used.push(file);
  }
  if (used.length === 0) throw new Error(`mergePdfs: none of the input PDFs exist (${inputs.join(', ')})`);
  if (title) out.setTitle(title);
  out.setProducer('riichi-mahjong-family-book (pdf-lib)');
  writeFileSync(outPath, await out.save());
  return { pdfPath: outPath, pageCount: out.getPageCount(), inputs: used };
}

/** `dist/review-complete-{lang}.pdf`: book + answer key + compass + yaku booklet for one language. */
export async function buildReviewPdf(lang: SupportedLang, paths: ProjectPaths = resolveProjectPaths()) {
  return mergePdfs(documentPdfNames(lang).map((n) => join(paths.distDir, n)), join(paths.distDir, reviewPdfName(lang)), `Review – ${lang.toUpperCase()}`);
}

/** `dist/review-all-languages.pdf`: every document of every given language, language by language. */
export async function buildReviewAllPdf(langs: readonly SupportedLang[], paths: ProjectPaths = resolveProjectPaths()) {
  const inputs = langs.flatMap((l) => documentPdfNames(l).map((n) => join(paths.distDir, n)));
  // If it's a strict subset of SUPPORTED_LANGS, name it review-{lang1}-{lang2}.pdf; else review-all-languages.pdf
  const isAll = SUPPORTED_LANGS.every((l) => langs.includes(l as SupportedLang)) && langs.length === SUPPORTED_LANGS.length;
  const pdfName = isAll ? reviewPdfName('all') : `review-${langs.join('-')}.pdf`;
  const title = isAll ? 'Review – all languages' : `Review – ${langs.join(', ').toUpperCase()}`;
  return mergePdfs(inputs, join(paths.distDir, pdfName), title);
}

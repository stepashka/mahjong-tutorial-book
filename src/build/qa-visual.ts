/**
 * Visual QA: renders every page of ALL built PDFs (book, compass, Yaku booklet, answer key) to PNG previews (pdf.js inside local Chrome,
 * no poppler needed) and runs automated layout / overflow / font / TOC assertions.
 *
 *   tsx src/build/qa-visual.ts [--root DIR] [--out DIST_DIR] [--lang en|ru|fr|all] [--scale 1.8]
 *
 * Exits non-zero when any assertion fails.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, relative, sep } from 'node:path';
import type { Browser } from 'playwright-core';
import { SUPPORTED_LANGS, type SupportedLang } from '../schema/index.js';
import { resolveProjectPaths } from './content-loader.js';
import { isMainModule } from './is-main.js';
import { COMPASS_PAGE_COUNT, extractTocPagesFromPdf, getPdfPageCount, keptHtmlPath, launchChrome, newPage, openHtmlFile } from './pdf.js';

export type DocKind = 'mahjong-book' | 'table-compass' | 'cheat-sheet-yaku' | 'answer-key';

export interface BuiltPdf {
  doc: DocKind;
  lang: SupportedLang;
  file: string;
  name: string;
}

export interface QaIssue {
  pdf: string;
  check: string;
  message: string;
}

export interface QaReport {
  previews: Record<string, string[]>;
  issues: QaIssue[];
  checks: number;
}

const PDF_NAME_RE = /^(mahjong-book|table-compass|cheat-sheet-yaku|answer-key)-(en|ru|fr|de)\.pdf$/;
const MM_TO_PX = 96 / 25.4;
/** Usable text width: book A4 minus 20 + 14 mm margins; compass A4 minus 2 × 11 mm; companions minus 2 × 14 mm. */
const CONTENT_WIDTH_MM: Record<DocKind, number> = { 'mahjong-book': 176, 'table-compass': 188, 'cheat-sheet-yaku': 182, 'answer-key': 182 };
/** Expected page range of the Yaku booklet (Quick Start + field guide + scoring + Fu Workshop + Glossary). */
export const YAKU_BOOKLET_PAGES = { min: 3, max: 16 } as const;

export function findBuiltPdfs(distDir: string, langs: readonly SupportedLang[] = SUPPORTED_LANGS): BuiltPdf[] {
  if (!existsSync(distDir)) return [];
  return readdirSync(distDir)
    .map((name) => ({ name, m: PDF_NAME_RE.exec(name) }))
    .filter((e): e is { name: string; m: RegExpExecArray } => e.m !== null)
    .map(({ name, m }) => ({ doc: m[1] as DocKind, lang: m[2] as SupportedLang, file: join(distDir, name), name }))
    .filter((p) => langs.includes(p.lang))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------------------
// Static server for pdf.js + PDFs (module imports are blocked on file:// origins)
// ---------------------------------------------------------------------------

const MIME: Record<string, string> = {
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.pdf': 'application/pdf',
  '.html': 'text/html; charset=utf-8',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

const VIEWER_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>
<script type="module">
import * as pdfjs from '/pdfjs/build/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/build/pdf.worker.mjs';
let doc = null;
window.qa = {
  async open(url) {
    if (doc) await doc.destroy();
    doc = await pdfjs.getDocument({ url, cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/' }).promise;
    return doc.numPages;
  },
  async render(n, scale) {
    const page = await doc.getPage(n);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    page.cleanup();
    return canvas.toDataURL('image/png');
  },
};
window.qaReady = true;
</script></body></html>`;

function serveFrom(root: string, urlPath: string): string | undefined {
  const file = normalize(join(root, decodeURIComponent(urlPath)));
  if (!file.startsWith(root + sep) && file !== root) return undefined;
  return existsSync(file) ? file : undefined;
}

async function startServer(pdfjsDir: string, distDir: string): Promise<{ server: Server; origin: string }> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let file: string | undefined;
    if (url.pathname === '/viewer.html') {
      res.writeHead(200, { 'content-type': MIME['.html'] ?? 'text/html' });
      res.end(VIEWER_HTML);
      return;
    }
    if (url.pathname.startsWith('/pdfjs/')) file = serveFrom(pdfjsDir, url.pathname.slice('/pdfjs/'.length));
    else if (url.pathname.startsWith('/dist/')) file = serveFrom(distDir, url.pathname.slice('/dist/'.length));
    if (!file) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const { port } = server.address() as AddressInfo;
  return { server, origin: `http://127.0.0.1:${port}` };
}

// ---------------------------------------------------------------------------
// PNG previews
// ---------------------------------------------------------------------------

export async function renderPdfPreviews(browser: Browser, origin: string, pdf: BuiltPdf, previewDir: string, scale: number): Promise<string[]> {
  const outDir = join(previewDir, pdf.lang);
  mkdirSync(outDir, { recursive: true });
  for (const f of readdirSync(outDir)) if (f.startsWith(`${pdf.doc}-page-`) && f.endsWith('.png')) rmSync(join(outDir, f));
  const page = await newPage(browser);
  try {
    await page.goto(`${origin}/viewer.html`);
    await page.waitForFunction(() => (window as unknown as { qaReady?: boolean }).qaReady === true);
    const numPages = await page.evaluate((url) => (window as unknown as { qa: { open(u: string): Promise<number> } }).qa.open(url), `${origin}/dist/${encodeURIComponent(pdf.name)}`);
    const files: string[] = [];
    for (let n = 1; n <= numPages; n++) {
      const dataUrl = await page.evaluate(
        ([i, s]) => (window as unknown as { qa: { render(n: number, s: number): Promise<string> } }).qa.render(i, s),
        [n, scale] as const,
      );
      const file = join(outDir, `${pdf.doc}-page-${String(n).padStart(2, '0')}.png`);
      writeFileSync(file, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
      files.push(file);
    }
    return files;
  } finally {
    await page.close();
  }
}

// ---------------------------------------------------------------------------
// Layout assertions on the exact HTML that was printed
// ---------------------------------------------------------------------------

interface LayoutResult {
  issues: string[];
  toc: Array<{ id: string; page: string }>;
  chapterIds: string[];
  checks: number;
}

export async function checkHtmlLayout(browser: Browser, htmlPath: string, doc: DocKind): Promise<LayoutResult> {
  const { page, fonts } = await openHtmlFile(browser, htmlPath);
  try {
    await page.setViewportSize({ width: Math.floor(CONTENT_WIDTH_MM[doc] * MM_TO_PX), height: 1200 });
    const families = [...new Set(fonts.map((f) => f.family))];
    const result = await page.evaluate(
      ({ doc, families }) => {
        const issues: string[] = [];
        let checks = 0;
        const describe = (el: Element): string => {
          const cls = el.getAttribute('class');
          const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 50);
          return `<${el.tagName.toLowerCase()}${cls ? ` class="${cls}"` : ''}> "${text}"`;
        };
        for (const fam of families) {
          checks++;
          if (!document.fonts.check(`12px "${fam}"`)) issues.push(`font "${fam}" is not available`);
        }
        // 1) Nothing wider than the page's text column (the full-bleed cover is excluded).
        checks++;
        const limit = window.innerWidth + 1;
        let widest = 0;
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('.cover') || el.classList.contains('toc-marker')) continue;
          const r = el.getBoundingClientRect();
          if (r.width > 0) widest = Math.max(widest, r.right);
        }
        if (widest > limit) issues.push(`content extends to ${Math.round(widest)}px, beyond the ${window.innerWidth}px text column`);
        if (doc === 'table-compass') {
          checks++;
          if (document.documentElement.scrollWidth > limit) issues.push(`document scrollWidth ${document.documentElement.scrollWidth}px > ${window.innerWidth}px`);
        }
        // 2) No clipped / overflowing text inside cards, callouts and boxes.
        const boxes = '.card, .card-badge, .card-title, .card-detail, .sheet-header, .sheet-badge, .mnemonic-card, .inventory-card, .inventory-count, .callout, .puzzle, .answer-key, .training-game, .toc-entry, .chapter-badge, .toc-badge, th, td, .figure .art, .yaku-card, .yaku-pill, .yaku-chip, .glossary-entry, .ak-puzzle, .ak-answer-badge, .yb-box, .doc-header, .doc-badge, .answer-key-note';
        for (const el of document.querySelectorAll<HTMLElement>(boxes)) {
          checks++;
          if (el.scrollWidth > el.clientWidth + 1) issues.push(`horizontal overflow (${el.scrollWidth}px > ${el.clientWidth}px) in ${describe(el)}`);
          const style = getComputedStyle(el);
          if (style.overflowY !== 'visible' || style.overflowX !== 'visible') {
            if (el.scrollHeight > el.clientHeight + 1) issues.push(`clipped text (${el.scrollHeight}px > ${el.clientHeight}px) in ${describe(el)}`);
          }
        }
        // 3) Every inline SVG is visible and fits its container.
        for (const svg of document.querySelectorAll('svg')) {
          checks++;
          const r = svg.getBoundingClientRect();
          const parent = svg.parentElement?.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) issues.push(`empty SVG ${describe(svg)}`);
          else if (parent && !svg.closest('.cover') && r.right > parent.right + 1.5) issues.push(`SVG overflows its container by ${Math.round(r.right - parent.right)}px: ${describe(svg)}`);
        }
        // 4) Compass sheets must fit their fixed A4 height.
        if (doc === 'table-compass') {
          for (const sheet of document.querySelectorAll<HTMLElement>('.sheet')) {
            checks++;
            const sr = sheet.getBoundingClientRect();
            if (sheet.scrollHeight > sheet.clientHeight + 1) issues.push(`sheet ${sheet.dataset.mode} overflows: ${sheet.scrollHeight}px > ${sheet.clientHeight}px`);
            for (const child of sheet.children) {
              const cr = child.getBoundingClientRect();
              if (cr.bottom > sr.bottom + 1) issues.push(`sheet ${sheet.dataset.mode}: ${describe(child)} ends ${Math.round(cr.bottom - sr.bottom)}px below the sheet`);
            }
          }
        }
        const toc = [...document.querySelectorAll<HTMLElement>('.toc-entry')].map((el) => ({
          id: el.dataset.chapter ?? '',
          page: el.querySelector<HTMLElement>('.toc-page')?.textContent?.trim() ?? '',
        }));
        const chapterIds = [...document.querySelectorAll<HTMLElement>('section.chapter')].map((el) => el.dataset.chapter ?? '');
        return { issues, toc, chapterIds, checks };
      },
      { doc, families },
    );
    return result;
  } finally {
    await page.close();
  }
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export interface QaOptions {
  root?: string;
  distDir?: string;
  langs?: readonly SupportedLang[];
  scale?: number;
  log?: (message: string) => void;
}

export async function runVisualQa(options: QaOptions = {}): Promise<QaReport> {
  const paths = resolveProjectPaths({ root: options.root, distDir: options.distDir });
  const log = options.log ?? (() => {});
  const scale = options.scale ?? 1.8;
  const pdfs = findBuiltPdfs(paths.distDir, options.langs);
  const report: QaReport = { previews: {}, issues: [], checks: 0 };
  if (pdfs.length === 0) {
    report.issues.push({ pdf: paths.distDir, check: 'inputs', message: 'no built PDFs found — run `npm run build:all` first' });
    return report;
  }
  const pdfjsDir = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  const { server, origin } = await startServer(pdfjsDir, paths.distDir);
  const browser = await launchChrome();
  try {
    for (const pdf of pdfs) {
      const issue = (check: string, message: string) => report.issues.push({ pdf: pdf.name, check, message });
      log(`QA ${pdf.name}`);
      // PNG previews.
      try {
        report.previews[pdf.name] = await renderPdfPreviews(browser, origin, pdf, paths.previewDir, scale);
      } catch (err) {
        issue('preview', err instanceof Error ? err.message : String(err));
      }
      // Page count.
      const pageCount = await getPdfPageCount(pdf.file);
      report.checks++;
      if (pdf.doc === 'table-compass' && pageCount !== COMPASS_PAGE_COUNT) issue('page-count', `expected exactly ${COMPASS_PAGE_COUNT} pages, got ${pageCount}`);
      if (pdf.doc === 'cheat-sheet-yaku' && (pageCount < YAKU_BOOKLET_PAGES.min || pageCount > YAKU_BOOKLET_PAGES.max)) {
        issue('page-count', `Yaku booklet should have ${YAKU_BOOKLET_PAGES.min}–${YAKU_BOOKLET_PAGES.max} pages, got ${pageCount}`);
      }
      if (pdf.doc === 'answer-key' && pageCount < 1) issue('page-count', 'answer key PDF is empty');
      // HTML layout.
      const htmlPath = keptHtmlPath(paths, pdf.name);
      if (!existsSync(htmlPath)) {
        issue('html', `printed HTML not found at ${relative(paths.root, htmlPath)} — rebuild the PDF`);
        continue;
      }
      let layout: LayoutResult;
      try {
        layout = await checkHtmlLayout(browser, htmlPath, pdf.doc);
      } catch (err) {
        issue('fonts', err instanceof Error ? err.message : String(err));
        continue;
      }
      report.checks += layout.checks;
      for (const m of layout.issues) issue('layout', m);
      // TOC.
      if (pdf.doc === 'mahjong-book') {
        report.checks += 3;
        const printed = layout.toc.map((t) => ({ id: t.id, page: Number(t.page) }));
        if (printed.length !== layout.chapterIds.length || printed.some((t, i) => t.id !== layout.chapterIds[i])) {
          issue('toc', 'TOC entries do not match the chapter sequence');
        }
        let prev = 0;
        for (const t of printed) {
          if (!Number.isInteger(t.page) || t.page <= 0) issue('toc', `chapter ${t.id} has no valid page number`);
          else if (t.page <= prev) issue('toc', `chapter ${t.id} page ${t.page} is not after the previous chapter (page ${prev})`);
          else if (t.page > pageCount) issue('toc', `chapter ${t.id} page ${t.page} exceeds the ${pageCount}-page PDF`);
          prev = Number.isInteger(t.page) ? t.page : prev;
        }
        try {
          const actual = await extractTocPagesFromPdf(pdf.file, layout.chapterIds);
          for (const t of printed) {
            if (actual[t.id] !== t.page) issue('toc', `chapter ${t.id}: TOC says page ${t.page}, PDF has it on page ${actual[t.id]}`);
          }
        } catch (err) {
          issue('toc', err instanceof Error ? err.message : String(err));
        }
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  return report;
}

function parseArgs(argv: readonly string[]): QaOptions {
  const o: QaOptions = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    const m = /^--(root|out|lang|scale)(?:=(.*))?$/.exec(arg);
    if (!m) throw new Error(`Unknown argument "${arg}". Usage: tsx src/build/qa-visual.ts [--root DIR] [--out DIR] [--lang en|ru|fr|all] [--scale 1.8]`);
    const value = m[2] ?? argv[++i] ?? '';
    if (m[1] === 'root') o.root = value;
    if (m[1] === 'out') o.distDir = value;
    if (m[1] === 'scale') o.scale = Number(value);
    if (m[1] === 'lang') {
      const langs = value === 'all' ? [...SUPPORTED_LANGS] : value.split(',').map(l => l.trim());
      for (const l of langs) if (!(SUPPORTED_LANGS as readonly string[]).includes(l)) throw new Error(`--lang must be ${SUPPORTED_LANGS.join(', ')} or all (got "${l}")`);
      o.langs = langs as SupportedLang[];
    }
  }
  if (o.scale !== undefined && !(o.scale > 0 && o.scale <= 6)) throw new Error('--scale must be between 0 and 6');
  return o;
}

async function main(): Promise<number> {
  const opts = parseArgs(process.argv.slice(2));
  const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
  const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
  const report = await runVisualQa({ ...opts, log: (m) => console.log(`  … ${m}`) });
  const paths = resolveProjectPaths({ root: opts.root, distDir: opts.distDir });
  for (const [name, files] of Object.entries(report.previews)) {
    const dir = files[0] ? relative(paths.root, dirname(files[0])) : '';
    console.log(`${green('✔')} ${name}: ${files.length} page preview(s) -> ${dir.startsWith('..') ? dirname(files[0] ?? '') : dir}`);
  }
  if (report.issues.length > 0) {
    console.error(`\n${red(`✖ ${report.issues.length} QA issue(s):`)}`);
    for (const i of report.issues) console.error(`  ${red('•')} [${i.pdf}] ${i.check}: ${i.message}`);
    return 1;
  }
  console.log(`\n${green(`✔ Visual QA passed (${report.checks} checks)`)}`);
  return 0;
}

if (isMainModule(import.meta.url)) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    },
  );
}

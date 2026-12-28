/**
 * Build CLI:
 *   tsx src/build/cli.ts [--target book|compass|yaku|answers|all] [--lang en|ru|fr|all] [--review] [--root DIR] [--out DIR]
 *
 * `--target` accepts a comma list (e.g. `book,answers`). `--review` merges every built PDF of each
 * language into `dist/review-complete-{lang}.pdf` (+ `dist/review-all-languages.pdf` for >1 language).
 */
import { relative } from 'node:path';
import { SUPPORTED_LANGS, type SupportedLang, SchemaValidationError } from '../schema/index.js';
import { resolveProjectPaths } from './content-loader.js';
import { isMainModule } from './is-main.js';
import {
  type BookBuildResult,
  type CompassBuildResult,
  type SimpleBuildResult,
  type SkippedBuild,
  buildAnswerKeyPdf,
  buildBookPdf,
  buildCompassCutoutPdf,
  buildCompassPdf,
  buildReviewAllPdf,
  buildReviewPdf,
  buildYakuBookletPdf,
  launchChrome,
} from './pdf.js';

export const BUILD_TARGETS = ['book', 'compass', 'cutout', 'yaku', 'answers'] as const;
export type BuildTarget = (typeof BUILD_TARGETS)[number];

export interface CliOptions {
  targets: BuildTarget[];
  langs: SupportedLang[];
  /** Merge built PDFs into review PDFs after building. */
  review: boolean;
  root?: string;
  out?: string;
}

export function parseCliArgs(argv: readonly string[]): CliOptions {
  const values: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--help' || arg === '-h') throw new UsageError('');
    if (arg === '--review') {
      values.review = 'true';
      continue;
    }
    const m = /^--(target|lang|root|out)(?:=(.*))?$/.exec(arg);
    if (!m) throw new UsageError(`Unknown argument "${arg}"`);
    const key = m[1] ?? '';
    const value = m[2] ?? argv[++i];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`--${key} needs a value`);
    values[key] = value;
  }
  const targetList = (values.target ?? 'all').split(',').map((t) => t.trim());
  const targets: BuildTarget[] = [];
  for (const t of targetList) {
    if (t === 'all') targets.push(...BUILD_TARGETS);
    else if ((BUILD_TARGETS as readonly string[]).includes(t)) targets.push(t as BuildTarget);
    else throw new UsageError(`--target must be book, compass, yaku, answers or all (got "${t}")`);
  }
  const lang = values.lang ?? 'all';
  const langs = lang === 'all' ? [...SUPPORTED_LANGS] : lang.split(',').map((l) => l.trim());
  for (const l of langs) {
    if (!(SUPPORTED_LANGS as readonly string[]).includes(l)) throw new UsageError(`--lang must be ${SUPPORTED_LANGS.join(', ')} or all (got "${l}")`);
  }
  return {
    targets: BUILD_TARGETS.filter((t) => targets.includes(t)),
    langs: langs as SupportedLang[],
    review: values.review === 'true',
    root: values.root,
    out: values.out,
  };
}

export class UsageError extends Error {}

const USAGE = 'Usage: tsx src/build/cli.ts [--target book|compass|yaku|answers|all] [--lang en|ru|fr|all] [--review] [--root DIR] [--out DIR]';

function pad(s: string, n: number): string {
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}

function displayPath(root: string, file: string): string {
  const r = relative(root, file);
  return r.startsWith('..') ? file : r;
}

async function main(): Promise<number> {
  let opts: CliOptions;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof UsageError) {
      if (err.message) console.error(`✖ ${err.message}`);
      console.error(USAGE);
      return err.message ? 2 : 0;
    }
    throw err;
  }
  const paths = resolveProjectPaths({ root: opts.root, distDir: opts.out });
  const started = Date.now();
  const rows: Array<{ file: string; pages: string; toc: string }> = [];
  const failures: string[] = [];
  const browser = await launchChrome();
  try {
    for (const lang of opts.langs) {
      for (const target of opts.targets) {
        try {
          const log = (m: string) => console.log(`  … ${m}`);
          if (target === 'book') {
            const r: BookBuildResult = await buildBookPdf(lang, { paths, browser, log });
            rows.push({ file: displayPath(paths.root, r.pdfPath), pages: String(r.pageCount), toc: Object.entries(r.tocPages).map(([id, p]) => `${id.split('-')[0]}:${p}`).join(' ') });
          } else if (target === 'compass') {
            const r: CompassBuildResult = await buildCompassPdf(lang, { paths, browser, log });
            rows.push({ file: displayPath(paths.root, r.pdfPath), pages: String(r.pageCount), toc: '—' });
          } else if (target === 'cutout') {
            const r: SimpleBuildResult = await buildCompassCutoutPdf(lang, { paths, browser, log });
            rows.push({ file: displayPath(paths.root, r.pdfPath), pages: String(r.pageCount), toc: '1:1 3D base cutout' });
            const r2: SimpleBuildResult = await buildCompassCutoutPdf(lang, { paths, browser, log }, true);
            rows.push({ file: displayPath(paths.root, r2.pdfPath), pages: String(r2.pageCount), toc: '1:1 cutout (laminated)' });
          } else {
            const r: SimpleBuildResult | SkippedBuild =
              target === 'yaku' ? await buildYakuBookletPdf(lang, { paths, browser, log }) : await buildAnswerKeyPdf(lang, { paths, browser, log });
            if ('skipped' in r) console.log(`  ↷ ${target}/${lang} skipped: ${r.reason}`);
            else rows.push({ file: displayPath(paths.root, r.pdfPath), pages: String(r.pageCount), toc: '—' });
          }
        } catch (err) {
          const msg = err instanceof SchemaValidationError || err instanceof Error ? err.message : String(err);
          failures.push(`${target}/${lang}: ${msg}`);
          console.error(`✖ ${target}/${lang} failed:\n${msg}`);
        }
      }
    }
  } finally {
    await browser.close();
  }

  if (opts.review) {
    for (const lang of opts.langs) {
      try {
        const r = await buildReviewPdf(lang, paths);
        rows.push({ file: displayPath(paths.root, r.pdfPath), pages: String(r.pageCount), toc: `merged ${r.inputs.length} PDF(s)` });
      } catch (err) {
        failures.push(`review/${lang}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (opts.langs.length > 1) {
      try {
        const r = await buildReviewAllPdf(opts.langs, paths);
        rows.push({ file: displayPath(paths.root, r.pdfPath), pages: String(r.pageCount), toc: `merged ${r.inputs.length} PDF(s)` });
      } catch (err) {
        failures.push(`review/all: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  if (rows.length > 0) {
    const w = Math.max(4, ...rows.map((r) => r.file.length));
    console.log(`\n${pad('File', w)}  Pages  Verified TOC pages / notes`);
    console.log(`${'─'.repeat(w)}  ─────  ${'─'.repeat(30)}`);
    for (const r of rows) console.log(`${pad(r.file, w)}  ${pad(r.pages, 5)}  ${r.toc}`);
  }
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (failures.length > 0) {
    console.error(`\n✖ ${failures.length} build(s) failed in ${secs}s`);
    return 1;
  }
  console.log(`\n✔ ${rows.length} PDF(s) built in ${secs}s`);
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

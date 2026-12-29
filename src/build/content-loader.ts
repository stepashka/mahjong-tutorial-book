/**
 * Node-only content loader: reads YAML from `content/` and `locales/`, validates with Zod,
 * and interpolates family-name placeholders (`{player1}`, `{player2}`, ...).
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as yaml from 'js-yaml';
import type { z } from 'zod';
import { type LocalizedChapter, type InterpolateOptions, type YakuRenderData, interpolate } from '../render/index.js';
import {
  type BookContent,
  BookContentSchema,
  type CheatSheetContent,
  CheatSheetContentSchema,
  type CheatSheetLocale,
  CheatSheetLocaleSchema,
  type GlossaryLocale,
  GlossaryLocaleSchema,
  type YakuCatalogContent,
  YakuCatalogContentSchema,
  type YakuLocale,
  YakuLocaleSchema,
  type ChapterContent,
  ChapterContentSchema,
  type ChapterLocale,
  ChapterLocaleSchema,
  type CompassContent,
  CompassContentSchema,
  type CompassLocale,
  CompassLocaleSchema,
  type NamesLocale,
  NamesLocaleSchema,
  type SupportedLang,
  type UiLocale,
  UiLocaleSchema,
  parseWithSchema,
} from '../schema/index.js';

export { interpolate, listPlaceholders, UnknownPlaceholderError } from '../render/index.js';

export const DEFAULT_PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export interface ProjectPaths {
  root: string;
  contentDir: string;
  chaptersDir: string;
  localesDir: string;
  fontsDir: string;
  tilesRawDir: string;
  distDir: string;
  tmpDir: string;
  previewDir: string;
}

export interface ProjectPathOverrides {
  root?: string;
  distDir?: string;
  /** Assets (fonts, tile artwork) default to the real project, so fixture roots can omit them. */
  assetsRoot?: string;
}

export function resolveProjectPaths(overrides: ProjectPathOverrides = {}): ProjectPaths {
  const root = resolve(overrides.root ?? DEFAULT_PROJECT_ROOT);
  const assetsRoot = resolve(overrides.assetsRoot ?? (existsSync(join(root, 'assets/fonts')) ? root : DEFAULT_PROJECT_ROOT));
  const distDir = resolve(overrides.distDir ?? join(root, 'dist'));
  return {
    root,
    contentDir: join(root, 'content'),
    chaptersDir: join(root, 'content/chapters'),
    localesDir: join(root, 'locales'),
    fontsDir: join(assetsRoot, 'assets/fonts'),
    tilesRawDir: join(assetsRoot, 'assets/tiles-raw'),
    distDir,
    tmpDir: join(distDir, '.tmp'),
    previewDir: join(distDir, 'preview'),
  };
}

/** `file://` URL of the fonts directory, safe for paths with spaces / iCloud `~` segments. */
export function fontBaseUrl(paths: ProjectPaths): string {
  return `${pathToFileURL(paths.fontsDir).href}/`;
}

export class ContentLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentLoadError';
  }
}

function rel(paths: ProjectPaths | undefined, file: string): string {
  return paths ? relative(paths.root, file) || file : file;
}

/** Reads and parses a YAML file with file-named error messages. */
export function readYamlFile(file: string, paths?: ProjectPaths): unknown {
  if (!existsSync(file)) throw new ContentLoadError(`Missing file: ${rel(paths, file)}`);
  const text = readFileSync(file, 'utf8');
  try {
    return yaml.load(text, { filename: file });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new ContentLoadError(`YAML syntax error in ${rel(paths, file)}:\n  ${msg.split('\n').join('\n  ')}`);
  }
}

function loadValidated<S extends z.ZodTypeAny>(schema: S, file: string, paths: ProjectPaths): z.output<S> {
  return parseWithSchema(schema, readYamlFile(file, paths), rel(paths, file));
}

// ---------------------------------------------------------------------------
// File locations
// ---------------------------------------------------------------------------

export const contentFiles = {
  book: (p: ProjectPaths) => join(p.contentDir, 'book.yaml'),
  compass: (p: ProjectPaths) => join(p.contentDir, 'compass.yaml'),
  chapter: (p: ProjectPaths, id: string) => join(p.chaptersDir, `${id}.yaml`),
  names: (p: ProjectPaths, lang: string) => join(p.localesDir, lang, 'names.yaml'),
  ui: (p: ProjectPaths, lang: string) => join(p.localesDir, lang, 'ui.yaml'),
  compassLocale: (p: ProjectPaths, lang: string) => join(p.localesDir, lang, 'compass.yaml'),
  chapterLocale: (p: ProjectPaths, lang: string, id: string) => join(p.localesDir, lang, `${id}.yaml`),
  yakuCatalog: (p: ProjectPaths) => join(p.contentDir, 'yaku-catalog.yaml'),
  cheatSheet: (p: ProjectPaths) => join(p.contentDir, 'cheat-sheet-yaku.yaml'),
  yakuLocale: (p: ProjectPaths, lang: string) => join(p.localesDir, lang, 'yaku.yaml'),
  cheatSheetLocale: (p: ProjectPaths, lang: string) => join(p.localesDir, lang, 'cheat-sheet-yaku.yaml'),
  glossary: (p: ProjectPaths, lang: string) => join(p.localesDir, lang, 'glossary.yaml'),
};

// ---------------------------------------------------------------------------
// Interpolation
// ---------------------------------------------------------------------------

/** Deep-interpolates every string in a locale value (objects & arrays preserved). */
export function interpolateDeep<T>(value: T, vars: Readonly<Record<string, string>>, options: InterpolateOptions = {}, path = ''): T {
  if (typeof value === 'string') {
    try {
      return interpolate(value, vars, options) as T;
    } catch (err) {
      throw new ContentLoadError(`${path || '(value)'}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (Array.isArray(value)) return value.map((v, i) => interpolateDeep(v, vars, options, `${path}[${i}]`)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = interpolateDeep(v, vars, options, path ? `${path}.${k}` : k);
    return out as T;
  }
  return value;
}

function interpolateFile<T>(value: T, names: NamesLocale, file: string, paths: ProjectPaths, options: InterpolateOptions = {}): T {
  try {
    return interpolateDeep(value, names, options);
  } catch (err) {
    throw new ContentLoadError(`${rel(paths, file)}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ---------------------------------------------------------------------------
// Loaders
// ---------------------------------------------------------------------------

export function loadBookContent(paths: ProjectPaths): BookContent {
  return loadValidated(BookContentSchema, contentFiles.book(paths), paths);
}

export function loadCompassContent(paths: ProjectPaths): CompassContent {
  return loadValidated(CompassContentSchema, contentFiles.compass(paths), paths);
}

export function loadChapterContent(paths: ProjectPaths, id: string): ChapterContent {
  const file = contentFiles.chapter(paths, id);
  const chapter = loadValidated(ChapterContentSchema, file, paths);
  if (chapter.id !== id) throw new ContentLoadError(`${rel(paths, file)}: id "${chapter.id}" does not match its file name "${id}"`);
  return chapter;
}

export function loadNames(paths: ProjectPaths, lang: SupportedLang): NamesLocale {
  return loadValidated(NamesLocaleSchema, contentFiles.names(paths, lang), paths);
}

/** Raw (un-interpolated) locale loaders, used by the validator for parity checks. */
export function loadRawUi(paths: ProjectPaths, lang: SupportedLang): UiLocale {
  return loadValidated(UiLocaleSchema, contentFiles.ui(paths, lang), paths);
}
export function loadRawCompassLocale(paths: ProjectPaths, lang: SupportedLang): CompassLocale {
  return loadValidated(CompassLocaleSchema, contentFiles.compassLocale(paths, lang), paths);
}
export function loadRawChapterLocale(paths: ProjectPaths, lang: SupportedLang, id: string): ChapterLocale {
  return loadValidated(ChapterLocaleSchema, contentFiles.chapterLocale(paths, lang, id), paths);
}

/** UI strings with names interpolated; `{n}` is preserved for the step badge formatter. */
export function loadUi(paths: ProjectPaths, lang: SupportedLang, names: NamesLocale): UiLocale {
  return interpolateFile(loadRawUi(paths, lang), names, contentFiles.ui(paths, lang), paths, { preserve: ['n'] });
}

export function loadCompassLocale(paths: ProjectPaths, lang: SupportedLang, names: NamesLocale): CompassLocale {
  return interpolateFile(loadRawCompassLocale(paths, lang), names, contentFiles.compassLocale(paths, lang), paths);
}

export function loadChapterLocale(paths: ProjectPaths, lang: SupportedLang, id: string, names: NamesLocale): ChapterLocale {
  return interpolateFile(loadRawChapterLocale(paths, lang, id), names, contentFiles.chapterLocale(paths, lang, id), paths);
}

// ---------------------------------------------------------------------------
// Optional companions: Yaku catalog, Yaku cheat sheet, glossary
// ---------------------------------------------------------------------------

/** `content/yaku-catalog.yaml`, or `undefined` when the project has none. */
export function loadYakuCatalog(paths: ProjectPaths): YakuCatalogContent | undefined {
  const file = contentFiles.yakuCatalog(paths);
  return existsSync(file) ? loadValidated(YakuCatalogContentSchema, file, paths) : undefined;
}

/** `content/cheat-sheet-yaku.yaml`, or `undefined` when the project has none. */
export function loadCheatSheetContent(paths: ProjectPaths): CheatSheetContent | undefined {
  const file = contentFiles.cheatSheet(paths);
  return existsSync(file) ? loadValidated(CheatSheetContentSchema, file, paths) : undefined;
}

export function hasYakuBooklet(paths: ProjectPaths): boolean {
  return existsSync(contentFiles.cheatSheet(paths));
}

function loadOptionalLocale<S extends z.ZodTypeAny>(schema: S, file: string, paths: ProjectPaths, names: NamesLocale): z.output<S> | undefined {
  if (!existsSync(file)) return undefined;
  return interpolateFile(loadValidated(schema, file, paths), names, file, paths);
}

export function loadYakuLocale(paths: ProjectPaths, lang: SupportedLang, names: NamesLocale): YakuLocale | undefined {
  return loadOptionalLocale(YakuLocaleSchema, contentFiles.yakuLocale(paths, lang), paths, names);
}

export function loadCheatSheetLocale(paths: ProjectPaths, lang: SupportedLang, names: NamesLocale): CheatSheetLocale | undefined {
  return loadOptionalLocale(CheatSheetLocaleSchema, contentFiles.cheatSheetLocale(paths, lang), paths, names);
}

export function loadGlossary(paths: ProjectPaths, lang: SupportedLang, names: NamesLocale): GlossaryLocale | undefined {
  return loadOptionalLocale(GlossaryLocaleSchema, contentFiles.glossary(paths, lang), paths, names);
}

/** Catalog + localized strings, or `undefined` when either file is absent. */
export function loadYakuData(paths: ProjectPaths, lang: SupportedLang, names: NamesLocale): YakuRenderData | undefined {
  const catalog = loadYakuCatalog(paths);
  if (!catalog) return undefined;
  const locale = loadYakuLocale(paths, lang, names);
  if (!locale) return undefined;
  const missing = catalog.yaku.filter((y) => !locale.entries[y.id]).map((y) => y.id);
  if (missing.length > 0) {
    throw new ContentLoadError(`${rel(paths, contentFiles.yakuLocale(paths, lang))}: missing entries for yaku ${missing.map((m) => `"${m}"`).join(', ')}`);
  }
  return { catalog, locale };
}

export interface LoadedBook {
  lang: SupportedLang;
  book: BookContent;
  names: NamesLocale;
  ui: UiLocale;
  chapters: LocalizedChapter[];
  /** Present when `content/yaku-catalog.yaml` and `locales/{lang}/yaku.yaml` exist. */
  yaku?: YakuRenderData;
  /** Present when `locales/{lang}/glossary.yaml` exists. */
  glossary?: GlossaryLocale;
}

export function loadBook(lang: SupportedLang, paths: ProjectPaths): LoadedBook {
  const book = loadBookContent(paths);
  if (!book.languages.includes(lang)) {
    throw new ContentLoadError(`content/book.yaml does not list language "${lang}" (languages: ${book.languages.join(', ')})`);
  }
  const names = loadNames(paths, lang);
  const ui = loadUi(paths, lang, names);
  const chapters = book.chapters.map((id) => ({
    content: loadChapterContent(paths, id),
    strings: loadChapterLocale(paths, lang, id, names),
  }));
  const usesYaku = chapters.some((c) => c.content.blocks.some((b) => b.type === 'yaku_catalog'));
  const usesGlossary = chapters.some((c) => c.content.blocks.some((b) => b.type === 'glossary_block'));
  const yaku = loadYakuData(paths, lang, names);
  const glossary = loadGlossary(paths, lang, names);
  if (usesYaku && !yaku) {
    throw new ContentLoadError(`a chapter uses a "yaku_catalog" block but content/yaku-catalog.yaml or locales/${lang}/yaku.yaml is missing`);
  }
  if (usesGlossary && !glossary) throw new ContentLoadError(`a chapter uses a "glossary_block" but locales/${lang}/glossary.yaml is missing`);
  return { lang, book, names, ui, chapters, ...(yaku ? { yaku } : {}), ...(glossary ? { glossary } : {}) };
}

export interface LoadedCompass {
  lang: SupportedLang;
  content: CompassContent;
  names: NamesLocale;
  locale: CompassLocale;
}

export function loadCompass(lang: SupportedLang, paths: ProjectPaths): LoadedCompass {
  const content = loadCompassContent(paths);
  if (!content.languages.includes(lang)) {
    throw new ContentLoadError(`content/compass.yaml does not list language "${lang}" (languages: ${content.languages.join(', ')})`);
  }
  const names = loadNames(paths, lang);
  return { lang, content, names, locale: loadCompassLocale(paths, lang, names) };
}

export interface LoadedYakuBooklet {
  lang: SupportedLang;
  content: CheatSheetContent;
  names: NamesLocale;
  ui: UiLocale;
  locale: CheatSheetLocale;
  yaku: YakuRenderData;
}

/** Everything the Yaku booklet needs. Throws a readable error when a required file is missing. */
export function loadYakuBooklet(lang: SupportedLang, paths: ProjectPaths): LoadedYakuBooklet {
  const content = loadCheatSheetContent(paths);
  if (!content) throw new ContentLoadError(`Missing file: ${rel(paths, contentFiles.cheatSheet(paths))}`);
  if (!content.languages.includes(lang)) {
    throw new ContentLoadError(`content/cheat-sheet-yaku.yaml does not list language "${lang}" (languages: ${content.languages.join(', ')})`);
  }
  const names = loadNames(paths, lang);
  const ui = loadUi(paths, lang, names);
  const locale = loadCheatSheetLocale(paths, lang, names);
  if (!locale) throw new ContentLoadError(`Missing file: ${rel(paths, contentFiles.cheatSheetLocale(paths, lang))}`);
  if (!existsSync(contentFiles.yakuCatalog(paths))) throw new ContentLoadError(`Missing file: ${rel(paths, contentFiles.yakuCatalog(paths))}`);
  if (!existsSync(contentFiles.yakuLocale(paths, lang))) throw new ContentLoadError(`Missing file: ${rel(paths, contentFiles.yakuLocale(paths, lang))}`);
  const yaku = loadYakuData(paths, lang, names) as YakuRenderData;
  return { lang, content, names, ui, locale, yaku };
}

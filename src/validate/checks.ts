/**
 * Build-time content validation (pure Node, no browser): schemas, locale presence, i18n key &
 * placeholder parity, key references, tile DSL sanity and asset integrity.
 */
import { existsSync, readdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { loadTileFaces } from '../assets/tile-faces.js';
import {
  type ProjectPaths,
  contentFiles,
  loadBookContent,
  loadChapterContent,
  loadCheatSheetContent,
  loadCompassContent,
  loadYakuCatalog,
  readYamlFile,
} from '../build/content-loader.js';
import { BUNDLED_FONTS, describeValue, isStringArray, isStringMap, isStringTable, listPlaceholders } from '../render/index.js';
import {
  type BookContent,
  type ChapterContent,
  type CheatSheetContent,
  CheatSheetLocaleSchema,
  GlossaryLocaleSchema,
  NAME_CASE_KEY_RE,
  type YakuCatalogContent,
  YakuLocaleSchema,
  baseNameKey,
  ChapterLocaleSchema,
  type CompassContent,
  CompassLocaleSchema,
  NAME_KEYS,
  NamesLocaleSchema,
  SUPPORTED_LANGS,
  type SupportedLang,
  UiLocaleSchema,
  formatZodError,
} from '../schema/index.js';
import {
  ALL_TILE_CODES,
  TILE_ASSET_MAP,
  type TileCode,
  extractAllTiles,
  handTileCount,
  isFaceTile,
  isRedFive,
  isTileCode,
  normalizeTile,
  parseTileDsl,
} from '../tiles/index.js';
import { evaluateHand } from '../rules/index.js';

export interface CheckSection {
  title: string;
  passed: number;
  errors: string[];
  warnings: string[];
}

export interface ValidationReport {
  sections: CheckSection[];
  errorCount: number;
  warningCount: number;
}

class Section implements CheckSection {
  passed = 0;
  errors: string[] = [];
  warnings: string[] = [];
  constructor(readonly title: string) {}
  ok(): void {
    this.passed++;
  }
  error(msg: string): void {
    this.errors.push(msg);
  }
  warn(msg: string): void {
    this.warnings.push(msg);
  }
  /** Runs `fn`, counting a pass or recording its error message. */
  attempt<T>(fn: () => T): T | undefined {
    try {
      const v = fn();
      this.ok();
      return v;
    } catch (err) {
      this.error(err instanceof Error ? err.message : String(err));
      return undefined;
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Flattens nested YAML into leaf paths -> string values (array indices become `[i]`). */
export function flattenLeaves(value: unknown, prefix = '', out: Map<string, string> = new Map()): Map<string, string> {
  if (Array.isArray(value)) {
    if (value.length === 0) out.set(prefix, '');
    value.forEach((v, i) => flattenLeaves(v, `${prefix}[${i}]`, out));
  } else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flattenLeaves(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out.set(prefix, value === null || value === undefined ? '' : String(value));
  }
  return out;
}

export interface ParityIssue {
  kind: 'missing' | 'extra' | 'placeholder';
  path: string;
  message: string;
}

/**
 * Placeholder name used for parity: grammatical case suffixes on family names are dropped, so
 * `{player2}` (EN/FR) and `{player2_gen}` (RU) count as the same participant.
 */
export function normalizePlaceholder(name: string): string {
  return baseNameKey(name);
}

/** Only the 6 base family names take part in names.yaml parity (RU may add `*_gen`, `*_dat`, ...). */
export function baseNamesOnly(names: unknown): Record<string, unknown> {
  if (names === null || typeof names !== 'object' || Array.isArray(names)) return {};
  return Object.fromEntries(Object.entries(names).filter(([k]) => (NAME_KEYS as readonly string[]).includes(k)));
}

/** Glossary parity is compared per entry id (each language sorts its entries differently). */
export function glossaryById(data: unknown): unknown {
  if (data === null || typeof data !== 'object' || !Array.isArray((data as { entries?: unknown }).entries)) return data;
  const { entries, ...rest } = data as { entries: Array<Record<string, unknown>> };
  const byId: Record<string, unknown> = {};
  entries.forEach((e, i) => {
    const { id, reading: _reading, ...fields } = e;
    byId[typeof id === 'string' ? id : `#${i}`] = fields;
  });
  return { ...rest, entries: byId };
}

/** Compares a translation against the reference (`en`) for leaf-key and placeholder parity. */
export function compareLocaleParity(reference: unknown, other: unknown): ParityIssue[] {
  const ref = flattenLeaves(reference);
  const oth = flattenLeaves(other);
  const issues: ParityIssue[] = [];
  for (const [path, text] of ref) {
    const t = oth.get(path);
    if (t === undefined) {
      issues.push({ kind: 'missing', path, message: `missing key "${path}"` });
      continue;
    }
    const a = [...new Set(listPlaceholders(text).map(normalizePlaceholder))].sort();
    const b = [...new Set(listPlaceholders(t).map(normalizePlaceholder))].sort();
    if (a.join(',') !== b.join(',')) {
      const fmt = (l: string[]) => (l.length ? l.map((p) => `{${p}}`).join(' ') : 'none');
      issues.push({ kind: 'placeholder', path, message: `placeholder mismatch at "${path}": reference has ${fmt(a)}, translation has ${fmt(b)}` });
    }
  }
  for (const path of oth.keys()) {
    if (!ref.has(path)) issues.push({ kind: 'extra', path, message: `extra key "${path}" not present in the reference` });
  }
  return issues;
}

export type ExpectedShape = 'string' | 'list' | 'table' | 'map' | 'string-or-list';

export interface KeyReference {
  key: string;
  shape: ExpectedShape;
  where: string;
}

function shapeFor(prop: string): ExpectedShape {
  if (prop === 'itemsKey' || prop === 'headersKey') return 'list';
  if (prop === 'rowsKey') return 'table';
  if (prop === 'labelsKey') return 'map';
  if (prop === 'bodyKeys') return 'string-or-list';
  return 'string';
}

/** Collects every `...Key` / `...Keys` reference in a chapter blueprint (structural walk). */
export function collectKeyReferences(chapter: ChapterContent): KeyReference[] {
  const refs: KeyReference[] = [];
  const walk = (node: unknown, where: string): void => {
    if (Array.isArray(node)) {
      node.forEach((n, i) => walk(n, `${where}[${i}]`));
      return;
    }
    if (node === null || typeof node !== 'object') return;
    for (const [prop, v] of Object.entries(node)) {
      const here = `${where}.${prop}`;
      if (prop.endsWith('Key') && typeof v === 'string') refs.push({ key: v, shape: shapeFor(prop), where: here });
      else if (prop.endsWith('Keys') && isStringArray(v)) v.forEach((k, i) => refs.push({ key: k, shape: shapeFor(prop), where: `${here}[${i}]` }));
      else walk(v, here);
    }
  };
  walk({ titleKey: chapter.titleKey, subtitleKey: chapter.subtitleKey, introKey: chapter.introKey, badgeKey: chapter.badgeKey }, chapter.id);
  walk(chapter.blocks, `${chapter.id}.blocks`);
  return refs;
}

function matchesShape(value: unknown, shape: ExpectedShape): boolean {
  switch (shape) {
    case 'string':
      return typeof value === 'string';
    case 'list':
      return isStringArray(value);
    case 'table':
      return isStringTable(value);
    case 'map':
      return isStringMap(value);
    case 'string-or-list':
      return typeof value === 'string' || isStringArray(value);
  }
}

export interface HandSanity {
  errors: string[];
  warnings: string[];
}

/** Tile-count sanity for a tile collection: max 4 physical copies per kind, max one red five per suit. */
export function checkTileCopies(tiles: readonly TileCode[], context: string): HandSanity {
  const result: HandSanity = { errors: [], warnings: [] };
  const counts = new Map<string, number>();
  const reds = new Map<string, number>();
  for (const t of tiles) {
    if (!isFaceTile(t)) continue;
    const kind = normalizeTile(t);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    if (isRedFive(t)) reds.set(t, (reds.get(t) ?? 0) + 1);
  }
  for (const [kind, n] of counts) if (n > 4) result.errors.push(`${context}: tile ${kind} appears ${n} times (a set has only 4)`);
  for (const [red, n] of reds) if (n > 1) result.warnings.push(`${context}: red five ${red} appears ${n} times (standard sets have one per suit)`);
  return result;
}

/** Parses a hand DSL and checks copies and total size (≤ 14 tiles, kans counting as 3). */
export function checkHandDsl(dsl: string, context: string): HandSanity & { standing?: number } {
  let parsed;
  try {
    parsed = parseTileDsl(dsl);
  } catch (err) {
    return { errors: [`${context}: ${err instanceof Error ? err.message : String(err)}`], warnings: [] };
  }
  const result = checkTileCopies(extractAllTiles(parsed), context);
  const total = handTileCount(parsed) + (parsed.drawn ? 1 : 0);
  if (total > 14) result.errors.push(`${context}: hand has ${total} tiles (max 14, kans count as 3)`);
  return { ...result, standing: parsed.standing.length };
}

// ---------------------------------------------------------------------------
// Main validation
// ---------------------------------------------------------------------------

function rel(paths: ProjectPaths, file: string): string {
  return relative(paths.root, file) || file;
}

export function validateProject(paths: ProjectPaths, selectedLangs?: SupportedLang[]): ValidationReport {
  // Which languages to validate. When a subset is given, parity uses 'en' as reference if included.
  const activeLangs: readonly SupportedLang[] = selectedLangs ?? SUPPORTED_LANGS;
  const sections: Section[] = [];
  const section = (title: string) => {
    const s = new Section(title);
    sections.push(s);
    return s;
  };

  // 1. Assets ----------------------------------------------------------------
  const assets = section('Tile & font assets');
  for (const code of ALL_TILE_CODES) {
    const file = join(paths.tilesRawDir, TILE_ASSET_MAP[code]);
    if (existsSync(file)) assets.ok();
    else assets.error(`missing tile artwork ${rel(paths, file)} (${code})`);
  }
  if (assets.errors.length === 0) {
    const faces = assets.attempt(() => loadTileFaces(paths.tilesRawDir));
    if (faces) {
      for (const code of ALL_TILE_CODES) {
        const face = faces[code];
        if (typeof face === 'string' && face.startsWith('<g') && face.endsWith('</g>')) assets.ok();
        else assets.error(`tile face ${code} (${TILE_ASSET_MAP[code]}) did not extract to a valid <g> group`);
      }
    }
  }
  for (const font of BUNDLED_FONTS) {
    const file = join(paths.fontsDir, font.file);
    if (existsSync(file)) assets.ok();
    else assets.error(`missing font ${rel(paths, file)}`);
  }

  // 2. Content schemas ----------------------------------------------------------
  const content = section('Content schemas (content/)');
  const book: BookContent | undefined = content.attempt(() => loadBookContent(paths));
  const compass: CompassContent | undefined = content.attempt(() => loadCompassContent(paths));
  const yakuCatalog: YakuCatalogContent | undefined = existsSync(contentFiles.yakuCatalog(paths)) ? content.attempt(() => loadYakuCatalog(paths)) : undefined;
  const cheatSheet: CheatSheetContent | undefined = existsSync(contentFiles.cheatSheet(paths)) ? content.attempt(() => loadCheatSheetContent(paths)) : undefined;
  if (cheatSheet && !existsSync(contentFiles.yakuCatalog(paths))) content.error('content/cheat-sheet-yaku.yaml needs content/yaku-catalog.yaml');
  const chapters: ChapterContent[] = [];
  for (const id of book?.chapters ?? []) {
    const ch = content.attempt(() => loadChapterContent(paths, id));
    if (ch) chapters.push(ch);
  }
  if (book && existsSync(paths.chaptersDir)) {
    for (const f of readdirSync(paths.chaptersDir)) {
      if (f.endsWith('.yaml') && !book.chapters.includes(basename(f, '.yaml'))) content.warn(`content/chapters/${f} is not listed in content/book.yaml`);
    }
  }
  if (book) {
    for (const lang of activeLangs) if (!book.languages.includes(lang)) content.warn(`content/book.yaml does not list "${lang}"`);
  }

  // 3. Locale presence & schemas ----------------------------------------------------
  const locales = section('Locale files & schemas (locales/)');
  type FileKind = { name: string; file: (lang: SupportedLang) => string; schema: import('zod').ZodTypeAny; parityView?: (data: unknown) => unknown };
  const anyLang = (file: (l: SupportedLang) => string) => activeLangs.some((l) => existsSync(file(l)));
  const yakuLocaleFile = (l: SupportedLang) => contentFiles.yakuLocale(paths, l);
  const cheatLocaleFile = (l: SupportedLang) => contentFiles.cheatSheetLocale(paths, l);
  const glossaryFile = (l: SupportedLang) => contentFiles.glossary(paths, l);
  const usesBlock = (type: string) => chapters.some((c) => c.blocks.some((b) => b.type === type));
  const fileKinds: FileKind[] = [
    { name: 'names.yaml', file: (l) => contentFiles.names(paths, l), schema: NamesLocaleSchema, parityView: baseNamesOnly },
    { name: 'ui.yaml', file: (l) => contentFiles.ui(paths, l), schema: UiLocaleSchema },
    { name: 'compass.yaml', file: (l) => contentFiles.compassLocale(paths, l), schema: CompassLocaleSchema },
    ...(book?.chapters ?? []).map((id) => ({ name: `${id}.yaml`, file: (l: SupportedLang) => contentFiles.chapterLocale(paths, l, id), schema: ChapterLocaleSchema })),
    ...(yakuCatalog || cheatSheet || usesBlock('yaku_catalog') || anyLang(yakuLocaleFile) ? [{ name: 'yaku.yaml', file: yakuLocaleFile, schema: YakuLocaleSchema }] : []),
    ...(cheatSheet || anyLang(cheatLocaleFile) ? [{ name: 'cheat-sheet-yaku.yaml', file: cheatLocaleFile, schema: CheatSheetLocaleSchema }] : []),
    ...(usesBlock('glossary_block') || anyLang(glossaryFile) ? [{ name: 'glossary.yaml', file: glossaryFile, schema: GlossaryLocaleSchema, parityView: glossaryById }] : []),
  ];
  const raw = new Map<string, Map<SupportedLang, unknown>>();
  for (const kind of fileKinds) {
    const byLang = new Map<SupportedLang, unknown>();
    raw.set(kind.name, byLang);
    for (const lang of activeLangs) {
      const file = kind.file(lang);
      if (!existsSync(file)) {
        locales.error(`missing ${rel(paths, file)}`);
        continue;
      }
      let data: unknown;
      try {
        data = readYamlFile(file, paths);
      } catch (err) {
        locales.error(err instanceof Error ? err.message : String(err));
        continue;
      }
      const parsed = kind.schema.safeParse(data);
      if (!parsed.success) {
        locales.error(formatZodError(parsed.error, `Invalid ${rel(paths, file)}:`));
        continue;
      }
      byLang.set(lang, data);
      locales.ok();
    }
  }

  // 4. Parity -----------------------------------------------------------------------
  const parityLangs = activeLangs;
  const refLang: SupportedLang = parityLangs.includes('en') ? 'en' : (parityLangs[0] ?? 'en');
  const parity = section(`i18n key & placeholder parity (${refLang} ⇄ ${parityLangs.filter(l => l !== refLang).join(' ⇄ ')})`);
  // Each language may use the 6 base names plus whatever case forms ITS names.yaml defines.
  const knownByLang = new Map<SupportedLang, Set<string>>();
  for (const lang of activeLangs) {
    const names = raw.get('names.yaml')?.get(lang);
    const declared = names && typeof names === 'object' ? Object.keys(names).filter((k) => NAME_CASE_KEY_RE.test(k)) : [];
    knownByLang.set(lang, new Set<string>([...NAME_KEYS, ...declared]));
  }
  for (const kind of fileKinds) {
    const byLang = raw.get(kind.name);
    const refData = byLang?.get(refLang);
    if (!byLang || refData === undefined) continue;
    const view = kind.parityView ?? ((d: unknown) => d);
    for (const lang of activeLangs) {
      const data = byLang.get(lang);
      if (data === undefined) continue;
      const known = knownByLang.get(lang) ?? new Set<string>(NAME_KEYS);
      // Unknown placeholders.
      for (const [path, text] of flattenLeaves(data)) {
        for (const p of listPlaceholders(text)) {
          const stepOk = p === 'n' && ((kind.name === 'ui.yaml' && path === 'stepLabel') || (kind.name === 'glossary.yaml' && path === 'stepLabel'));
          if (known.has(p) || stepOk) continue;
          if (NAME_CASE_KEY_RE.test(p)) parity.error(`locales/${lang}/${kind.name}: {${p}} at "${path}" needs "${p}" in locales/${lang}/names.yaml`);
          else parity.error(`locales/${lang}/${kind.name}: unknown placeholder {${p}} at "${path}" (allowed: ${[...known].map((k) => `{${k}}`).join(' ')})`);
        }
      }
      if (lang === refLang) continue;
      const issues = compareLocaleParity(view(refData), view(data));
      if (issues.length === 0) parity.ok();
      for (const i of issues) parity.error(`locales/${lang}/${kind.name}: ${i.message}`);
    }
  }

  // Key references from content/ into locale files.
  const refs = section('Locale key references (content → locales)');
  for (const chapter of chapters) {
    const references = collectKeyReferences(chapter);
    const byLang = raw.get(`${chapter.id}.yaml`);
    for (const lang of activeLangs) {
      const data = byLang?.get(lang) as Record<string, unknown> | undefined;
      if (!data) continue;
      const used = new Set<string>();
      for (const r of references) {
        used.add(r.key);
        const v = Object.prototype.hasOwnProperty.call(data, r.key) ? data[r.key] : undefined;
        if (v === undefined) refs.error(`locales/${lang}/${chapter.id}.yaml: missing key "${r.key}" (referenced by ${r.where})`);
        else if (!matchesShape(v, r.shape)) refs.error(`locales/${lang}/${chapter.id}.yaml: "${r.key}" should be ${r.shape}, got ${describeValue(v as never)} (${r.where})`);
        else refs.ok();
      }
      if (lang === refLang) {
        for (const k of Object.keys(data)) if (!used.has(k)) refs.warn(`locales/${lang}/${chapter.id}.yaml: key "${k}" is never referenced`);
      }
      // Table row widths.
      for (const block of chapter.blocks) {
        if (block.type !== 'table') continue;
        const headers = data[block.headersKey];
        const rows = data[block.rowsKey];
        if (isStringArray(headers) && isStringTable(rows)) {
          rows.forEach((row, i) => {
            if (row.length !== headers.length) refs.error(`locales/${lang}/${chapter.id}.yaml: "${block.rowsKey}" row ${i + 1} has ${row.length} cells, headers have ${headers.length}`);
          });
        }
      }
    }
  }
  if (compass) {
    for (const lang of activeLangs) {
      const data = raw.get('compass.yaml')?.get(lang) as
        | { fourPlayer?: { setupSteps?: unknown[] }; threePlayer?: { reminders?: unknown[] } }
        | undefined;
      if (!data) continue;
      const steps = data.fourPlayer?.setupSteps?.length ?? 0;
      const rems = data.threePlayer?.reminders?.length ?? 0;
      if (steps !== compass.pages['4p'].setupSteps.length) refs.error(`locales/${lang}/compass.yaml: ${steps} setup steps, content/compass.yaml defines ${compass.pages['4p'].setupSteps.length}`);
      else refs.ok();
      if (rems !== compass.pages['3p'].reminders.length) refs.error(`locales/${lang}/compass.yaml: ${rems} reminders, content/compass.yaml defines ${compass.pages['3p'].reminders.length}`);
      else refs.ok();
    }
  }

  // Yaku catalog <-> yaku.yaml, cheat sheet tiers.
  if (yakuCatalog) {
    const ids = new Set(yakuCatalog.yaku.map((y) => y.id));
    const bracketKeys = new Set(yakuCatalog.yaku.flatMap((y) => (y.brackets ?? []).map((b) => b.labelKey)));
    for (const lang of activeLangs) {
      const data = raw.get('yaku.yaml')?.get(lang) as { entries?: Record<string, unknown>; bracketLabels?: Record<string, unknown> } | undefined;
      if (!data) continue;
      for (const id of ids) {
        if (data.entries && Object.prototype.hasOwnProperty.call(data.entries, id)) refs.ok();
        else refs.error(`locales/${lang}/yaku.yaml: missing entry for yaku "${id}"`);
      }
      for (const k of Object.keys(data.entries ?? {})) if (!ids.has(k)) refs.warn(`locales/${lang}/yaku.yaml: entry "${k}" is not in content/yaku-catalog.yaml`);
      for (const k of bracketKeys) {
        if (data.bracketLabels && Object.prototype.hasOwnProperty.call(data.bracketLabels, k)) refs.ok();
        else refs.error(`locales/${lang}/yaku.yaml: bracketLabels is missing "${k}"`);
      }
    }
  }
  if (cheatSheet && yakuCatalog) {
    for (const tier of cheatSheet.tiers) {
      if (yakuCatalog.yaku.some((y) => y.tier === tier)) refs.ok();
      else refs.error(`content/cheat-sheet-yaku.yaml: tier "${tier}" has no yaku in content/yaku-catalog.yaml`);
    }
  }
  for (const chapter of chapters) {
    for (const block of chapter.blocks) {
      if (block.type === 'yaku_catalog') {
        if (!yakuCatalog) refs.error(`content/chapters/${chapter.id}.yaml: "yaku_catalog" block needs content/yaku-catalog.yaml`);
        else refs.ok();
      }
    }
  }

  // 5. Tiles & hands --------------------------------------------------------------------
  const tiles = section('Tile codes & hand sanity');
  const apply = (r: HandSanity) => {
    r.errors.forEach((e) => tiles.error(e));
    r.warnings.forEach((w) => tiles.warn(w));
    if (r.errors.length === 0) tiles.ok();
  };
  const checkCode = (code: unknown, where: string) => {
    if (isTileCode(code)) tiles.ok();
    else tiles.error(`${where}: unknown tile code "${String(code)}"`);
  };
  book?.coverTiles.forEach((t, i) => checkCode(t, `content/book.yaml coverTiles[${i}]`));
  if (compass) {
    for (const [mode, items] of [['4p', compass.pages['4p'].setupSteps], ['3p', compass.pages['3p'].reminders]] as const) {
      items.forEach((it) => it.tiles?.forEach((t, i) => checkCode(t, `content/compass.yaml ${mode}/${it.id}.tiles[${i}]`)));
    }
  }
  for (const chapter of chapters) {
    chapter.blocks.forEach((block, bi) => {
      const where = `content/chapters/${chapter.id}.yaml blocks[${bi}] (${block.type})`;
      switch (block.type) {
        case 'hand_diagram': {
          const r = checkHandDsl(block.dsl, `${where} dsl "${block.dsl}"`);
          apply(r);
          for (const b of block.brackets ?? []) {
            if (r.standing !== undefined && b.endIndex >= r.standing) {
              tiles.error(`${where}: bracket "${b.labelKey}" ends at index ${b.endIndex} but the hand has ${r.standing} standing tiles`);
            }
          }
          break;
        }
        case 'training_game':
          if (block.exampleHandDsl) apply(checkHandDsl(block.exampleHandDsl, `${where} exampleHandDsl "${block.exampleHandDsl}"`));
          break;
        case 'puzzle_set':
          for (const p of block.puzzles) {
            if (p.handDsl) apply(checkHandDsl(p.handDsl, `${where} puzzle ${p.id} handDsl "${p.handDsl}"`));
            if (p.tiles) {
              p.tiles.forEach((t, i) => checkCode(t, `${where} puzzle ${p.id} tiles[${i}]`));
              apply(checkTileCopies(p.tiles, `${where} puzzle ${p.id} tiles`));
            }
            if (!p.handDsl && !p.tiles && !p.choices?.length && p.questionType && p.questionType !== 'general') tiles.warn(`${where} puzzle ${p.id}: "${p.questionType}" puzzle has no tiles to look at`);
            if (p.choices) {
              for (const c of p.choices) {
                if (c.tile) checkCode(c.tile, `${where} puzzle ${p.id} choice tile`);
                c.tiles?.forEach((t, i) => checkCode(t, `${where} puzzle ${p.id} choice tiles[${i}]`));
              }
            }
          }
          break;
        case 'table_setup':
          block.openHands?.forEach((hand, hi) => hand.forEach((t, i) => checkCode(t, `${where} openHands[${hi}][${i}]`)));
          block.bottomHand?.forEach((t, i) => checkCode(t, `${where} bottomHand[${i}]`));
          block.meldTiles?.forEach((t, i) => checkCode(t, `${where} meldTiles[${i}]`));
          if (block.doraIndicator) checkCode(block.doraIndicator, `${where} doraIndicator`);
          break;
        case 'tile_row':
          block.items.forEach((it, i) => checkCode(it.tile, `${where} items[${i}]`));
          {
            const r = checkTileCopies(block.items.map((i) => i.tile), where);
            r.errors.forEach((e) => tiles.warn(`${e} — fine for a showcase row, but double-check`));
          }
          break;
        case 'mnemonic_grid':
          block.items.forEach((it, i) => checkCode(it.tile, `${where} items[${i}]`));
          break;
        case 'box_inventory':
          block.items.forEach((it, i) => {
            if (it.tile) checkCode(it.tile, `${where} items[${i}].tile`);
            it.tiles?.forEach((t, j) => checkCode(t, `${where} items[${i}].tiles[${j}]`));
          });
          break;
        case 'dead_wall_diagram':
          checkCode(block.doraIndicator, `${where} doraIndicator`);
          break;
        default:
          break;
      }
    });
  }
  for (const y of yakuCatalog?.yaku ?? []) {
    const where = `content/yaku-catalog.yaml yaku "${y.id}"`;
    const r = checkHandDsl(y.dsl, `${where} dsl "${y.dsl}"`);
    apply(r);
    if (r.errors.length === 0) {
      const parsed = parseTileDsl(y.dsl);
      const total = handTileCount(parsed) + (parsed.drawn ? 1 : 0);
      if (total !== 14) {
        tiles.warn(`${where}: example hand has ${total} tiles (a complete winning hand has 14, kans counting as 3)`);
      } else {
        // Rules-engine check: verify authentic yaku eligibility & han value.
        try {
          const isOpen = y.openHan !== null;
          const eval_ = evaluateHand(y.dsl, {
            seatWind: y.seatWind ?? '1z',
            roundWind: y.roundWind ?? '1z',
            winType: y.winType,
            isRiichi: y.isRiichi,
            isIppatsu: y.isIppatsu,
            doraIndicators: y.doraIndicators,
            uraDoraIndicators: y.uraDoraIndicators,
            skipValidation: true,
          });
          if (!eval_.isWinningShape) {
            tiles.warn(`${where}: example hand is not a winning shape`);
          } else if (!eval_.hasYaku) {
            tiles.warn(`${where}: example hand has no yaku (dora alone does not qualify)`);
          } else {
            // Check that the declared yaku id is detected (normalizing kebab-case <-> snake_case and yakuhai_*).
            const normId = y.id.replace(/-/g, '_');
            const detectedId = eval_.yaku.find((e) => e.id === normId || (normId === 'yakuhai' && e.id.startsWith('yakuhai_')));
            if (!detectedId) {
              tiles.warn(`${where}: yaku "${y.id}" was not detected in example hand (detected: ${eval_.yaku.map((e) => e.id).join(', ') || 'none'})`);
            } else {
              // Verify han value matches closedHan or openHan.
              const hand = parseTileDsl(y.dsl);
              const hasOpenMeld = hand.melds.some((m) => !m.closed);
              const expectedHan = hasOpenMeld && y.openHan !== null ? y.openHan : y.closedHan;
              if (detectedId.han !== expectedHan) {
                tiles.warn(`${where}: yaku "${y.id}" expected ${expectedHan} han but got ${detectedId.han} han`);
              } else {
                tiles.ok();
              }
            }
          }
        } catch (err) {
          tiles.warn(`${where}: rules check failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
    for (const b of y.brackets ?? []) {
      if (r.standing !== undefined && b.endIndex >= r.standing) tiles.error(`${where}: bracket "${b.labelKey}" ends at index ${b.endIndex} but the hand has ${r.standing} standing tiles`);
    }
    y.doraIndicators?.forEach((t, i) => checkCode(t, `${where} doraIndicators[${i}]`));
    y.uraDoraIndicators?.forEach((t, i) => checkCode(t, `${where} uraDoraIndicators[${i}]`));
  }
  if (cheatSheet) checkCode(cheatSheet.doraIndicator, 'content/cheat-sheet-yaku.yaml doraIndicator');

  // ui.tileCaptions keys.
  for (const lang of activeLangs) {
    const ui = raw.get('ui.yaml')?.get(lang) as { tileCaptions?: Record<string, unknown> } | undefined;
    for (const key of Object.keys(ui?.tileCaptions ?? {})) {
      if (isFaceTile(key)) tiles.ok();
      else tiles.error(`locales/${lang}/ui.yaml tileCaptions: "${key}" is not a face tile code`);
    }
  }

  return {
    sections,
    errorCount: sections.reduce((n, s) => n + s.errors.length, 0),
    warningCount: sections.reduce((n, s) => n + s.warnings.length, 0),
  };
}

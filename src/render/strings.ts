/**
 * Locale lookup helpers used by the templates. Values are expected to be pre-interpolated
 * (names already substituted by the content loader); these helpers only enforce shape.
 */
import type { ChapterLocale, ChapterLocaleValue } from '../schema/index.js';

export class MissingLocaleKeyError extends Error {
  constructor(
    readonly scope: string,
    readonly key: string,
    readonly expected: string,
    found?: ChapterLocaleValue,
  ) {
    super(
      found === undefined
        ? `[${scope}] missing locale key "${key}" (expected ${expected})`
        : `[${scope}] locale key "${key}" has the wrong shape (expected ${expected}, got ${describeValue(found)})`,
    );
    this.name = 'MissingLocaleKeyError';
  }
}

export function describeValue(value: ChapterLocaleValue | undefined): string {
  if (value === undefined) return 'nothing';
  if (typeof value === 'string') return 'a string';
  if (Array.isArray(value)) return value.every((v) => Array.isArray(v)) && value.length > 0 ? 'a 2D string array' : 'a string array';
  return 'a map';
}

export function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

export function isStringTable(value: unknown): value is string[][] {
  return Array.isArray(value) && value.every((row) => isStringArray(row));
}

export function isStringMap(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((v) => typeof v === 'string');
}

/** Typed accessors over one chapter's locale strings. */
export class ChapterStrings {
  constructor(
    readonly scope: string,
    private readonly strings: ChapterLocale,
  ) {}

  has(key: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.strings, key);
  }

  raw(key: string): ChapterLocaleValue | undefined {
    return this.has(key) ? this.strings[key] : undefined;
  }

  text(key: string): string {
    const v = this.raw(key);
    if (typeof v !== 'string') throw new MissingLocaleKeyError(this.scope, key, 'a string', v);
    return v;
  }

  optText(key: string | undefined): string | undefined {
    return key === undefined ? undefined : this.text(key);
  }

  list(key: string): string[] {
    const v = this.raw(key);
    if (!isStringArray(v)) throw new MissingLocaleKeyError(this.scope, key, 'a string array', v);
    return v;
  }

  table(key: string): string[][] {
    const v = this.raw(key);
    if (!isStringTable(v)) throw new MissingLocaleKeyError(this.scope, key, 'a 2D string array', v);
    return v;
  }

  map(key: string): Record<string, string> {
    const v = this.raw(key);
    if (!isStringMap(v)) throw new MissingLocaleKeyError(this.scope, key, 'a map of strings', v);
    return v;
  }
}

/**
 * Shared Zod building blocks (tile codes, DSL strings, keys) and friendly error formatting.
 */
import { z } from 'zod';
import { type FaceTileCode, type TileCode, isFaceTile, isTileCode, parseTileDsl } from '../tiles/index.js';

export const SUPPORTED_LANGS = ['en', 'ru', 'fr', 'de'] as const;
export const SupportedLangSchema = z.enum(SUPPORTED_LANGS);
export type SupportedLang = z.infer<typeof SupportedLangSchema>;

export const NonEmptyString = z.string().trim().min(1, 'must be a non-empty string');

/** Locale key reference (e.g. `intro`, `tiles.manzu.title`). */
export const KeySchema = z
  .string()
  .regex(/^[A-Za-z][\w.-]*$/, 'locale keys must start with a letter and contain only letters, digits, "_", "-" or "."');

/** Kebab-case identifier used for chapters, puzzles, games. */
export const IdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'ids must be lowercase kebab-case (a-z, 0-9, "-")');

export const TileCodeSchema = z.custom<TileCode>((v) => isTileCode(v), {
  message: 'unknown tile code (expected 1-9/0 + m|p|s, 1-7z, or "b")',
});

export const FaceTileCodeSchema = z.custom<FaceTileCode>((v) => isFaceTile(v), {
  message: 'unknown face tile code (expected 1-9/0 + m|p|s or 1-7z)',
});

/** A tile-DSL hand string that must parse cleanly. */
export const TileDslSchema = z.string().superRefine((value, ctx) => {
  try {
    parseTileDsl(value);
  } catch (err) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: err instanceof Error ? err.message : String(err) });
  }
});

export const HexColorSchema = z.string().regex(/^#[0-9A-Fa-f]{3}(?:[0-9A-Fa-f]{3})?$/, 'expected a hex color like #1E4D3B');

/** Formats a ZodError as readable, path-prefixed lines. */
export function formatZodError(error: z.ZodError, source?: string): string {
  const lines = error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.map((p) => (typeof p === 'number' ? `[${p}]` : `.${String(p)}`)).join('').replace(/^\./, '') : '(root)';
    let message = issue.message;
    if (issue.code === 'invalid_union' && 'discriminator' in issue && 'options' in issue && Array.isArray(issue.options)) {
      message = `unknown block type; expected one of ${issue.options.map((o) => `"${String(o)}"`).join(', ')}`;
    }
    return `  • ${path}: ${message}`;
  });
  return `${source ? `${source}\n` : ''}${lines.join('\n')}`;
}

export class SchemaValidationError extends Error {
  constructor(
    readonly source: string,
    readonly zodError: z.ZodError,
  ) {
    super(formatZodError(zodError, `Invalid ${source}:`));
    this.name = 'SchemaValidationError';
  }
}

/** Parses `data` with `schema`, throwing a `SchemaValidationError` that names `source`. */
export function parseWithSchema<S extends z.ZodTypeAny>(schema: S, data: unknown, source: string): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new SchemaValidationError(source, result.error);
  return result.data;
}

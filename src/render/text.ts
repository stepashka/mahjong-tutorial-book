/**
 * Safe text helpers for the print templates: HTML escaping, `{placeholder}` interpolation and a
 * tiny inline-markdown formatter (`**bold**`, `*italic*`, `` `code` ``, `[[Term]]`).
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escapes a value for a double-quoted CSS string (`content: "..."`). */
export function cssString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ')}"`;
}

/** Matches `{identifier}` placeholders (other braces are left alone). */
export const PLACEHOLDER_RE = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/** Lists the distinct placeholder names used in a string, in order of appearance. */
export function listPlaceholders(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(PLACEHOLDER_RE)) {
    const name = m[1] ?? '';
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

export class UnknownPlaceholderError extends Error {
  constructor(
    readonly placeholder: string,
    readonly text: string,
    readonly known: readonly string[],
  ) {
    super(`Unknown placeholder "{${placeholder}}" in "${text.length > 80 ? `${text.slice(0, 77)}...` : text}". Known: ${known.map((k) => `{${k}}`).join(', ')}`);
    this.name = 'UnknownPlaceholderError';
  }
}

export interface InterpolateOptions {
  /** Placeholders left untouched for a later formatting stage (e.g. `['n']` for "Step {n}"). */
  preserve?: readonly string[];
}

/**
 * Replaces `{name}` placeholders using `vars`. Throws `UnknownPlaceholderError` for any placeholder
 * that is neither in `vars` nor in `options.preserve`.
 *
 * Deliberately STRICT for case-inflected names: `{player2_gen}` never falls back to `{player2}`, so a
 * Russian string that needs the genitive fails loudly unless `ru/names.yaml` defines `player2_gen`.
 */
export function interpolate(text: string, vars: Readonly<Record<string, string>>, options: InterpolateOptions = {}): string {
  const preserve = options.preserve ?? [];
  return text.replace(PLACEHOLDER_RE, (whole, name: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, name)) return vars[name] ?? '';
    if (preserve.includes(name)) return whole;
    throw new UnknownPlaceholderError(name, text, [...Object.keys(vars), ...preserve]);
  });
}

/** `[[Term]]` -> highlighted Mahjong terminology (input is already HTML-escaped). */
function formatTerms(escaped: string): string {
  return escaped.replace(/\[\[(?!\s)([^[\]\n]*?[^\s[\]])\]\]/g, '<span class="term">$1</span>');
}

function formatEmphasis(escaped: string): string {
  return escaped
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=[^\s*])([^*]*?[^\s*])\*(?![*\w])/g, '$1<em>$2</em>');
}

/**
 * Formats a single line of inline markdown into safe HTML.
 * Everything is HTML-escaped first; code spans are emitted verbatim (no emphasis inside them).
 * `[[Term]]` becomes `<span class="term">Term</span>` (emphasis may appear inside or around it).
 * A single `\n` becomes `<br>`.
 */
/** Prevents French double-punctuation (` :`, ` ;`, ` ?`, ` !`, `« … »`) and em-dashes from wrapping onto a new line. */
function bindTypographySpaces(text: string): string {
  return text
    .replace(/ :/g, '\u00A0:')
    .replace(/ ([;?!])/g, '\u202F$1')
    .replace(/« /g, '«\u00A0')
    .replace(/ »/g, '\u00A0»')
    .replace(/ —/g, '\u00A0—');
}

export function formatInline(text: string): string {
  const codes: string[] = [];
  const tokenized = text.replace(/`([^`\n]+)`/g, (_, inner: string) => {
    const id = codes.length;
    codes.push(`<code>${escapeHtml(inner)}</code>`);
    return `\uE000CODE${id}\uE001`;
  });
  const formatted = formatEmphasis(formatTerms(escapeHtml(bindTypographySpaces(tokenized)))).replace(/\r?\n/g, '<br>');
  return formatted.replace(/\uE000CODE(\d+)\uE001/g, (_, idx: string) => codes[Number(idx)] ?? '');
}

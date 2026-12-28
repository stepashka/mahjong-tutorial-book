/**
 * Validator CLI: `tsx src/validate/cli.ts [--root DIR] [--lang en,ru]`
 * Prints a green/red report, exits 1 on errors.
 *
 * --lang accepts a comma-separated subset of supported languages.
 * Validation and i18n parity checks only cover those languages.
 */
import { resolveProjectPaths } from '../build/content-loader.js';
import { isMainModule } from '../build/is-main.js';
import { SUPPORTED_LANGS, type SupportedLang } from '../schema/index.js';
import { type ValidationReport, validateProject } from './checks.js';

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: number) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
const green = paint(32);
const red = paint(31);
const yellow = paint(33);
const dim = paint(2);

export function formatReport(report: ValidationReport): string {
  const lines: string[] = [];
  for (const s of report.sections) {
    const mark = s.errors.length > 0 ? red('✖') : s.warnings.length > 0 ? yellow('▲') : green('✔');
    lines.push(`${mark} ${s.title} ${dim(`(${s.passed} passed${s.errors.length ? `, ${s.errors.length} failed` : ''})`)}`);
    for (const e of s.errors) lines.push(`    ${red('•')} ${e.split('\n').join('\n      ')}`);
    for (const w of s.warnings) lines.push(`    ${yellow('•')} ${w}`);
  }
  lines.push('');
  lines.push(
    report.errorCount > 0
      ? red(`✖ Validation failed: ${report.errorCount} error(s), ${report.warningCount} warning(s)`)
      : green(`✔ Validation passed${report.warningCount ? ` with ${report.warningCount} warning(s)` : ''}`),
  );
  return lines.join('\n');
}

function main(): number {
  const args = process.argv.slice(2);
  let root: string | undefined;
  let langs: SupportedLang[] | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? '';
    if (a === '--root') { root = args[++i]; continue; }
    if (a.startsWith('--root=')) { root = a.slice('--root='.length); continue; }
    if (a === '--lang') { langs = parseLangs(args[++i] ?? ''); continue; }
    if (a.startsWith('--lang=')) { langs = parseLangs(a.slice('--lang='.length)); continue; }
    console.error(`Unknown argument "${a}". Usage: tsx src/validate/cli.ts [--root DIR] [--lang en,ru]`);
    return 2;
  }
  const report = validateProject(resolveProjectPaths({ root }), langs);
  const out = formatReport(report);
  if (report.errorCount > 0) console.error(out);
  else console.log(out);
  return report.errorCount > 0 ? 1 : 0;
}

function parseLangs(value: string): SupportedLang[] {
  const list = value.split(',').map((l) => l.trim()).filter(Boolean);
  for (const l of list) {
    if (!(SUPPORTED_LANGS as readonly string[]).includes(l)) {
      throw new Error(`--lang: unknown language "${l}" (supported: ${SUPPORTED_LANGS.join(', ')})`);
    }
  }
  return list as SupportedLang[];
}

if (isMainModule(import.meta.url)) process.exit(main());

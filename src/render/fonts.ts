/**
 * Bundled font registry (`assets/fonts/`) and `@font-face` CSS generation.
 * Fonts are referenced by URL (normally `file://` URLs) so the HTML stays lightweight.
 */

export interface FontFaceDef {
  family: 'PT Serif' | 'PT Sans' | 'JetBrains Mono';
  file: string;
  weight: string;
  style: 'normal' | 'italic';
}

export const BUNDLED_FONTS: readonly FontFaceDef[] = [
  { family: 'PT Serif', file: 'PTSerif-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'PT Serif', file: 'PTSerif-Italic.ttf', weight: '400', style: 'italic' },
  { family: 'PT Serif', file: 'PTSerif-Bold.ttf', weight: '700', style: 'normal' },
  { family: 'PT Serif', file: 'PTSerif-BoldItalic.ttf', weight: '700', style: 'italic' },
  { family: 'PT Sans', file: 'PTSans-Regular.ttf', weight: '400', style: 'normal' },
  { family: 'PT Sans', file: 'PTSans-Italic.ttf', weight: '400', style: 'italic' },
  { family: 'PT Sans', file: 'PTSans-Bold.ttf', weight: '700', style: 'normal' },
  { family: 'PT Sans', file: 'PTSans-BoldItalic.ttf', weight: '700', style: 'italic' },
  { family: 'JetBrains Mono', file: 'JetBrainsMono-Variable.ttf', weight: '100 800', style: 'normal' },
];

export const BODY_FONT_STACK = `'PT Serif', 'Hiragino Mincho ProN', 'Yu Mincho', Georgia, serif`;
export const SANS_FONT_STACK = `'PT Sans', 'Hiragino Sans', 'Yu Gothic', sans-serif`;
export const MONO_FONT_STACK = `'JetBrains Mono', monospace`;
export const JP_FONT_STACK = `'PT Serif', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif CJK JP', serif`;

/** `@font-face` rules for all bundled fonts. `baseUrl` is the fonts directory URL (trailing slash optional). */
export function fontFaceCss(baseUrl: string): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return BUNDLED_FONTS.map(
    (f) =>
      `@font-face{font-family:'${f.family}';src:url('${base}${encodeURIComponent(f.file)}') format('truetype');` +
      `font-weight:${f.weight};font-style:${f.style};font-display:block;}`,
  ).join('\n');
}

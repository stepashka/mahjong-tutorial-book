/**
 * Fast (<1s) standalone HTML preview & Side-by-Side EN/RU Diagram Gallery generator.
 * Lets us iterate on diagrams, typography, and prose in Chrome/Safari before running PDF builds.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadTileFaces } from '../assets/tile-faces.js';
import { renderAnswerKeyHtml, renderBookHtml, renderCompassCutoutHtml, renderCompassHtml, renderYakuBookletHtml } from '../render/index.js';
import { renderBlock } from '../render/blocks.js';
import { bookCss } from '../render/styles.js';
import { ChapterStrings } from '../render/strings.js';
import { fontFaceCss } from '../render/fonts.js';
import type { SupportedLang } from '../schema/index.js';
import {
  fontBaseUrl,
  hasYakuBooklet,
  loadBook,
  loadCompass,
  loadGlossary,
  loadYakuBooklet,
  resolveProjectPaths,
} from './content-loader.js';

const ROOT = resolve(process.cwd());
const PATHS = resolveProjectPaths({ root: ROOT });
const OUT_DIR = join(ROOT, 'dist', 'preview-html');
const FONT_BASE = fontBaseUrl(PATHS);

function parseLangs(): SupportedLang[] {
  const idx = process.argv.indexOf('--lang');
  const raw = idx >= 0 ? process.argv[idx + 1] : 'en,ru';
  return (raw ?? 'en,ru').split(',').map((s) => s.trim()) as SupportedLang[];
}

function addScreenPreviewShell(html: string): string {
  const screenCss = `
<style>
@media screen {
  html { background: #E9E4D8; }
  body { max-width: 210mm; margin: 12mm auto; padding: 14mm 16mm; background: #FFFFFF; box-shadow: 0 4px 24px rgba(0,0,0,0.12); border-radius: 3px; }
  .cover { min-height: 260mm; margin: -14mm -16mm 14mm; }
}
</style>`;
  return html.replace('</head>', `${screenCss}\n</head>`);
}

function buildGallery(langs: SupportedLang[]): string {
  const faces = loadTileFaces(join(ROOT, 'assets', 'tiles-raw'));
  const loaded = new Map(langs.map((l) => [l, loadBook(l, PATHS)]));

  const findBlock = (lang: SupportedLang, chId: string, predicate: (b: { type: string; mode?: string }) => boolean): string => {
    const data = loaded.get(lang)!;
    const ch = data.chapters.find((c) => c.content.id === chId);
    if (!ch) return '<em>Missing chapter</em>';
    const blk = ch.content.blocks.find((b) => predicate(b as { type: string; mode?: string }));
    if (!blk) return '<em>Missing block</em>';
    const strings = new ChapterStrings(`${lang}/${chId}`, ch.strings);
    return renderBlock(
      { faces, ui: data.ui, strings, showTileCaptions: ch.content.showTileCaptions, lang },
      blk,
    );
  };

  const sections: Array<{ title: string; render: (lang: SupportedLang) => string }> = [
    { title: '1. Box Inventory (Dark Red Rectangular Marker + Compact Cards)', render: (l) => findBlock(l, 'ch01-box-and-first-tiles', (b) => b.type === 'box_inventory') },
    { title: '2. Compact Horizontal A/B/C/D Exercises (Step 1)', render: (l) => findBlock(l, 'ch01-box-and-first-tiles', (b) => b.type === 'puzzle_set') },
    { title: '3. Step 1 First Turn (Split Into Two Clear Steps: Draw → Discard)', render: (l) => findBlock(l, 'ch01-box-and-first-tiles', (b) => b.type === 'table_setup' && b.mode === 'first_turn') },
    { title: '4. Step 2 Called Chii Table (From Player on LEFT → Right Corner)', render: (l) => findBlock(l, 'ch02-chii-and-simples', (b) => b.type === 'table_setup' && b.mode === 'called_meld') },
    { title: '5. Step 2 Starting Setup Pile (7 + 1 Mahjong)', render: (l) => findBlock(l, 'ch02-chii-and-simples', (b) => b.type === 'table_setup' && b.mode === 'pile') },
    { title: '6. Step 3 Called Pon Table (From Discarder Across → Right Corner)', render: (l) => findBlock(l, 'ch03-dragons-and-pon', (b) => b.type === 'table_setup' && b.mode === 'called_meld') },
    { title: '7. Step 6 Four-Panel Wall & Dice Strip (Dice = 1+4=5, 2-Tile-High Walls, Dead Wall Wraps 5+2 Around Corner)', render: (l) => findBlock(l, 'ch06-walls-dice-and-13tile', (b) => b.type === 'wall_build_strip') },
    { title: '8. Step 6 Full 4-Player Table (Mid-Game Realistic Snapshot)', render: (l) => findBlock(l, 'ch06-walls-dice-and-13tile', (b) => b.type === 'table_setup' && b.mode === 'full_wall') },
  ];

  const blocksHtml = sections
    .map(
      (sec) =>
        `<section class="gal-section"><h2>${sec.title}</h2><div class="gal-grid">${langs
          .map((l) => `<div class="gal-col"><div class="gal-lang">${l.toUpperCase()}</div>${sec.render(l)}</div>`)
          .join('')}</div></section>`,
    )
    .join('\n');

  const baseCss = bookCss({
    runningLeft: 'Diagram Gallery',
    runningRight: 'EN / RU Preview',
    pagePrefix: 'p.',
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Mahjong Book — Side-by-Side Diagram Gallery (${langs.join(' / ').toUpperCase()})</title>
<style>${fontFaceCss(FONT_BASE)}${baseCss}
body { max-width: 1460px; margin: 0 auto; padding: 18px 24px 48px; background: #F4F1E8; }
.gal-header { background: #1E4D3B; color: #fff; padding: 16px 22px; border-radius: 10px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }
.gal-header h1 { color: #fff; margin: 0; font-size: 20pt; }
.gal-links a { color: #F2C95D; font-family: 'PT Sans', sans-serif; font-weight: 700; margin-left: 14px; text-decoration: none; }
.gal-links a:hover { text-decoration: underline; }
.gal-section { background: #fff; border: 1px solid #DDD6C5; border-radius: 10px; padding: 16px 20px; margin-bottom: 22px; }
.gal-section > h2 { margin-top: 0; border-bottom: 1px solid #EAE4D5; padding-bottom: 6px; }
.gal-grid { display: grid; grid-template-columns: repeat(${Math.min(langs.length, 2)}, minmax(0, 1fr)); gap: 20px; align-items: start; }
.gal-col { min-width: 0; border: 1px dashed #DFD8C8; border-radius: 8px; padding: 12px; background: #FCFBF7; }
.gal-lang { display: inline-block; font-family: 'PT Sans', sans-serif; font-size: 9pt; font-weight: 700; background: #C98A1C; color: #fff; padding: 2px 10px; border-radius: 99px; margin-bottom: 8px; }
.gal-col .figure svg { max-width: 100%; height: auto; max-height: none; }
</style>
</head>
<body>
<header class="gal-header">
  <h1>Diagram &amp; Layout Review Gallery (${langs.map((l) => l.toUpperCase()).join(' ⇄ ')})</h1>
  <nav class="gal-links">
    ${langs.map((l) => `<a href="book-${l}.html">Book (${l.toUpperCase()})</a><a href="compass-${l}.html">Compass (${l.toUpperCase()})</a><a href="compass-cutout-${l}.html">3D Cutout (${l.toUpperCase()})</a><a href="cheat-sheet-${l}.html">Cheat Sheet (${l.toUpperCase()})</a><a href="answer-key-${l}.html">Answers (${l.toUpperCase()})</a>`).join('')}
  </nav>
</header>
${blocksHtml}
</body>
</html>`;
}

function main(): void {
  const t0 = Date.now();
  const langs = parseLangs();
  mkdirSync(OUT_DIR, { recursive: true });
  const faces = loadTileFaces(join(ROOT, 'assets', 'tiles-raw'));

  for (const lang of langs) {
    const bookData = loadBook(lang, PATHS);
    const compassData = loadCompass(lang, PATHS);
    const glossary = loadGlossary(PATHS, lang, bookData.names);

    const bookHtml = renderBookHtml({
      lang,
      book: bookData.book,
      ui: bookData.ui,
      chapters: bookData.chapters,
      faces,
      fontBaseUrl: FONT_BASE,
      yaku: bookData.yaku,
      glossary,
    });
    writeFileSync(join(OUT_DIR, `book-${lang}.html`), addScreenPreviewShell(bookHtml));

    const compassHtml = renderCompassHtml({
      lang,
      content: compassData.content,
      locale: compassData.locale,
      faces,
      fontBaseUrl: FONT_BASE,
    });
    writeFileSync(join(OUT_DIR, `compass-${lang}.html`), addScreenPreviewShell(compassHtml));

    const cutoutHtml = renderCompassCutoutHtml({
      lang,
      content: compassData.content,
      locale: compassData.locale,
      faces,
      fontBaseUrl: FONT_BASE,
    });
    writeFileSync(join(OUT_DIR, `compass-cutout-${lang}.html`), addScreenPreviewShell(cutoutHtml));

    if (hasYakuBooklet(PATHS)) {
      const yakuBooklet = loadYakuBooklet(lang, PATHS);
      const yakuHtml = renderYakuBookletHtml({
        lang,
        content: yakuBooklet.content,
        locale: yakuBooklet.locale,
        yaku: yakuBooklet.yaku,
        ui: yakuBooklet.ui,
        faces,
        fontBaseUrl: FONT_BASE,
        glossary,
        chapters: bookData.chapters,
      });
      writeFileSync(join(OUT_DIR, `cheat-sheet-${lang}.html`), addScreenPreviewShell(yakuHtml));
    }

    const akHtml = renderAnswerKeyHtml({
      lang,
      book: bookData.book,
      ui: bookData.ui,
      chapters: bookData.chapters,
      faces,
      fontBaseUrl: FONT_BASE,
    });
    writeFileSync(join(OUT_DIR, `answer-key-${lang}.html`), addScreenPreviewShell(akHtml));
  }

  writeFileSync(join(OUT_DIR, 'diagrams-gallery.html'), buildGallery(langs));
  console.log(`✔ Built standalone HTML previews + diagrams-gallery.html for [${langs.join(', ')}] in ${Date.now() - t0}ms -> dist/preview-html/`);
}

main();

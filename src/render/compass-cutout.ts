/**
 * Exact 1:1 printable glue-on paper cutout sheet for the Bambu Lab A1 Mini 3D-printed Square & Triangle compass bases.
 * Prints at 100% scale on a single A4 page with zero extra setup/discard elements:
 * - 4P Square cutout: 105.0 mm × 105.0 mm (drops cleanly into the 106.0 × 106.0 mm STL pocket)
 * - 3P Triangle cutout: 106.0 mm side equilateral triangle (drops cleanly into the 107.5 mm STL pocket)
 * - 50.0 mm calibration ruler bar to verify 100% printer scale before cutting.
 */
import type { CompassContent, CompassLocale, SupportedLang } from '../schema/index.js';
import { type TileFaceMap, renderWindCompassSvg } from '../svg/index.js';
import { fontFaceCss } from './fonts.js';
import { escapeHtml } from './text.js';

export interface CompassCutoutRenderInput {
  lang: SupportedLang;
  content: CompassContent;
  locale: CompassLocale;
  faces: TileFaceMap;
  fontBaseUrl: string;
  laminated?: boolean;
}

const LABELS: Record<SupportedLang, { title: string; subtitle: string; ruler: string; sqLabel: string; triLabel: string }> = {
  en: {
    title: '3D-Print Base Glue-On Cutouts (Print at 100% Scale)',
    subtitle: 'Cut along the thin outer line and glue into the recessed pockets of models/3d/compass-4p-square.stl & compass-3p-triangle.stl.',
    ruler: 'Scale check: 50 mm (5 cm)',
    sqLabel: '4-Player Square Cutout — 117 × 117 mm',
    triLabel: '3-Player Triangle Cutout — 117.5 mm side',
  },
  ru: {
    title: 'Вкладыши 1:1 для 3D-печатного компаса (печать 100%)',
    subtitle: 'Вырежьте по тонкой внешней линии и вклейте в углубления баз models/3d/compass-4p-square.stl и compass-3p-triangle.stl.',
    ruler: 'Проверка масштаба: 50 мм (5 см)',
    sqLabel: 'Квадрат на 4 игрока — 117 × 117 мм',
    triLabel: 'Треугольник на 3 игрока — сторона 117,5 мм',
  },
  fr: {
    title: 'Découpes 1:1 pour bases 3D (imprimer à 100 %)',
    subtitle: 'Découpez le long du fin trait extérieur et collez dans le creux des bases models/3d/compass-4p-square.stl et compass-3p-triangle.stl.',
    ruler: 'Vérification d’échelle : 50 mm (5 cm)',
    sqLabel: 'Carré 4 joueurs — 117 × 117 mm',
    triLabel: 'Triangle 3 joueurs — côté 117,5 mm',
  },
  de: {
    title: '1:1-Ausschnitte für 3D-Druck-Basen (100 % Skalierung)',
    subtitle: 'Entlang der dünnen Außenlinie ausschneiden und in die Vertiefungen von compass-4p-square.stl & compass-3p-triangle.stl kleben.',
    ruler: 'Maßstabsprüfung: 50 mm (5 cm)',
    sqLabel: '4-Personen-Quadrat — 117 × 117 mm',
    triLabel: '3-Personen-Dreieck — 117,5 mm Seitenlänge',
  },
};

export function renderCompassCutoutHtml(input: CompassCutoutRenderInput): string {
  const { locale, faces, lang, laminated } = input;
  const L = LABELS[lang];
  const sqSize = laminated ? 115 : 116;
  const triSize = laminated ? 113 : 114;
  const triHeight = (triSize * Math.sqrt(3) / 2).toFixed(2);

  const sqSvg = renderWindCompassSvg(faces, {
    mode: '4p',
    ...locale.fourPlayer.compass,
    omitDiscardGuide: true,
    cutout: true,
  });

  const triSvg = renderWindCompassSvg(faces, {
    mode: '3p',
    ...locale.threePlayer.compass,
    omitDiscardGuide: true,
    cutout: true,
  });

  const css = `${fontFaceCss(input.fontBaseUrl)}
@page { size: A4 portrait; margin: 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'PT Sans', sans-serif; color: #1F2421; background: #fff; }
.cut-page { width: 186mm; margin: 0 auto; display: flex; flex-direction: column; align-items: center; gap: 6mm; }
.cut-head { width: 100%; border-bottom: 0.4mm solid #D7D0C0; padding-bottom: 3mm; display: flex; justify-content: space-between; align-items: flex-end; gap: 4mm; }
.cut-head h1 { margin: 0; font-size: 13pt; color: #1E4D3B; }
.cut-head p { margin: 1mm 0 0; font-size: 8.2pt; color: #56605A; }
.ruler-box { flex: 0 0 auto; text-align: right; }
.ruler-bar { width: 50mm; height: 4mm; border: 0.35mm solid #1E4D3B; background: repeating-linear-gradient(90deg, #1E4D3B 0, #1E4D3B 10mm, #fff 10mm, #fff 20mm); margin-left: auto; }
.ruler-label { font-size: 7.5pt; color: #1E4D3B; font-weight: 700; margin-top: 0.8mm; }
.cut-block { display: flex; flex-direction: column; align-items: center; gap: 2mm; }
.cut-label { font-size: 8.5pt; font-weight: 700; color: #56605A; letter-spacing: 0.04em; text-transform: uppercase; }
/* The SVG viewBox is exactly the cut shape (dark field + dashed cut line on its edge). */
.cut-square { width: ${sqSize}mm; height: ${sqSize}mm; }
.cut-square svg { width: ${sqSize}mm; height: ${sqSize}mm; display: block; }
.cut-triangle { width: ${triSize}mm; height: ${triHeight}mm; }
.cut-triangle svg { width: ${triSize}mm; height: ${triHeight}mm; display: block; }
`;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(L.title)}</title>
<style>${css}</style>
</head>
<body class="compass-cutout" data-doc="compass-cutout" data-lang="${lang}">
<main class="cut-page">
  <header class="cut-head">
    <div>
      <h1>${escapeHtml(L.title)}</h1>
      <p>${escapeHtml(L.subtitle)}</p>
    </div>
    <div class="ruler-box">
      <div class="ruler-bar"></div>
      <div class="ruler-label">${escapeHtml(L.ruler)}</div>
    </div>
  </header>
  <section class="cut-block">
    <div class="cut-label">${escapeHtml(L.sqLabel)}</div>
    <div class="cut-square">${sqSvg}</div>
  </section>
  <section class="cut-block">
    <div class="cut-label">${escapeHtml(L.triLabel)}</div>
    <div class="cut-triangle">${triSvg}</div>
  </section>
</main>
</body>
</html>`;
}

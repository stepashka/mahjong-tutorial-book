/**
 * `renderCompassHtml`: the strictly 2-page Tabletop Wind Compass & Dice Guide (4P + 3P).
 */
import type { CompassContent, CompassLocale, SupportedLang } from '../schema/index.js';
import { type TileFaceMap, renderDealerRotationSvg, renderWindCompassSvg } from '../svg/index.js';
import { fontFaceCss } from './fonts.js';
import { pictogramSvg } from './icons.js';
import { compassCss } from './styles.js';
import { escapeHtml, formatInline } from './text.js';

export interface CompassRenderInput {
  lang: SupportedLang;
  content: CompassContent;
  /** Compass locale strings with `{names}` already interpolated. */
  locale: CompassLocale;
  faces: TileFaceMap;
  fontBaseUrl: string;
}

const md = formatInline;

function header(title: string, badge: string, subtitle: string): string {
  return (
    `<header class="sheet-header"><div class="sheet-header-text"><h1 class="sheet-title">${md(title)}</h1>` +
    `<p class="sheet-subtitle">${md(subtitle)}</p></div><span class="sheet-badge">${md(badge)}</span></header>`
  );
}

function footer(locale: CompassLocale, pageLabel: string): string {
  return `<footer class="sheet-footer"><span>${md(locale.docTitle)} · ${md(locale.docSubtitle)}</span><span>${escapeHtml(pageLabel)}</span></footer>`;
}

function assertSameLength(what: string, content: number, locale: number): void {
  if (content !== locale) {
    throw new Error(`compass: content defines ${content} ${what} but the locale provides ${locale}`);
  }
}

/** Renders both compass pages. Throws when structure and locale disagree. */
export function renderCompassHtml(input: CompassRenderInput): string {
  const { content, locale, faces } = input;
  const p4 = content.pages['4p'];
  const p3 = content.pages['3p'];
  const l4 = locale.fourPlayer;
  const l3 = locale.threePlayer;
  assertSameLength('4-player setup steps', p4.setupSteps.length, l4.setupSteps.length);
  assertSameLength('3-player reminders', p3.reminders.length, l3.reminders.length);

  const compass4 = renderWindCompassSvg(faces, { mode: '4p', faceSeats: p4.faceSeats, ...l4.compass });
  const compass3 = renderWindCompassSvg(faces, { mode: '3p', faceSeats: p3.faceSeats, ...l3.compass });
  const wind = locale.windNames;
  const rotation4 = renderDealerRotationSvg(faces, {
    mode: '4p',
    title: l4.rotationTitle,
    caption: l4.rotationCaption,
    windNames: wind && wind.north ? { east: wind.east, south: wind.south, west: wind.west, north: wind.north } : undefined,
    dealerBadge: locale.dealerBadge,
    tileWidth: p4.rotationTileWidth ?? 40,
  });
  const rotation3 = renderDealerRotationSvg(faces, {
    mode: '3p',
    title: l3.rotationTitle,
    caption: l3.rotationCaption,
    windNames: wind ? { east: wind.east, south: wind.south, west: wind.west } : undefined,
    dealerBadge: locale.dealerBadge,
    tileWidth: p3.rotationTileWidth ?? 40,
  });

  const steps = p4.setupSteps
    .map((step, i) => {
      const l = l4.setupSteps[i];
      if (!l) return '';
      return (
        `<div class="card" data-id="${escapeHtml(step.id)}"><div class="card-top"><span class="card-number">${md(l.number)}</span>` +
        `<span class="card-icon">${pictogramSvg(faces, step.icon, step.tiles, l.title)}</span></div>` +
        `<div class="card-title">${md(l.title)}</div><p class="card-detail">${md(l.detail)}</p></div>`
      );
    })
    .join('');

  const reminders = p3.reminders
    .map((rem, i) => {
      const l = l3.reminders[i];
      if (!l) return '';
      return (
        `<div class="card" data-id="${escapeHtml(rem.id)}"><div class="card-top"><span class="card-badge">${md(l.badge)}</span>` +
        `<span class="card-icon">${pictogramSvg(faces, rem.icon, rem.tiles, l.title)}</span></div>` +
        `<div class="card-title">${md(l.title)}</div><p class="card-detail">${md(l.detail)}</p></div>`
      );
    })
    .join('');

  const cols = (n: number): string => `cards-${Math.min(4, Math.max(2, n))}`;

  const page1 =
    `<section class="sheet" data-mode="4p">` +
    header(l4.headerTitle, l4.headerBadge, l4.headerSubtitle) +
    `<figure class="compass-figure">${compass4}</figure>` +
    `<h2 class="strip-title">${md(l4.setupStripTitle)}</h2>` +
    `<div class="cards ${cols(p4.setupSteps.length)}">${steps}</div>` +
    `<figure class="rotation">${rotation4}</figure>` +
    footer(locale, '1 / 2') +
    `</section>`;

  const page2 =
    `<section class="sheet" data-mode="3p">` +
    header(l3.headerTitle, l3.headerBadge, l3.headerSubtitle) +
    `<figure class="compass-figure">${compass3}</figure>` +
    `<h2 class="strip-title">${md(l3.remindersTitle)}</h2>` +
    `<div class="cards ${cols(p3.reminders.length)}">${reminders}</div>` +
    `<figure class="rotation">${rotation3}</figure>` +
    footer(locale, '2 / 2') +
    `</section>`;

  return [
    '<!DOCTYPE html>',
    `<html lang="${input.lang}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(locale.docTitle)}</title>`,
    `<style>\n${fontFaceCss(input.fontBaseUrl)}\n${compassCss()}\n</style>`,
    '</head>',
    `<body class="compass" data-doc="compass" data-lang="${input.lang}">`,
    page1,
    page2,
    '</body>',
    '</html>',
  ].join('\n');
}

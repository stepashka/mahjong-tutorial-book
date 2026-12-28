/**
 * Print stylesheets (CSS Paged Media) for the study book and the tabletop compass.
 */
import { BODY_FONT_STACK, JP_FONT_STACK, MONO_FONT_STACK, SANS_FONT_STACK } from './fonts.js';
import { SCOREKEEPER_CSS } from './scorekeeper.js';
import { cssString } from './text.js';

export const COLORS = {
  jade: '#1E4D3B',
  jadeSoft: '#2C6E49',
  vermilion: '#B53D34',
  gold: '#C98A1C',
  goldText: '#9A6410',
  ink: '#1F2421',
  inkSoft: '#4F5651',
  inkMuted: '#8C8778',
  parchment: '#F6EFDF',
  ivory: '#FBF8F0',
  rule: '#DCCFB4',
  sage: '#EDF5F0',
  slate: '#2F5D8A',
} as const;

const C = COLORS;

const BASE_CSS = `
:root{--jade:${C.jade};--vermilion:${C.vermilion};--gold:${C.gold};--ink:${C.ink};}
*,*::before,*::after{box-sizing:border-box;}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
body{margin:0;color:${C.ink};font-family:${BODY_FONT_STACK};font-size:10.5pt;line-height:1.56;
  font-kerning:normal;font-variant-ligatures:common-ligatures;text-rendering:geometricPrecision;
  hyphens:none !important;-webkit-hyphens:none !important;text-align:left;}
code,.mono{font-family:${MONO_FONT_STACK};font-size:0.86em;background:${C.parchment};border-radius:1mm;padding:0 0.8mm;color:${C.jade};}
strong{font-weight:700;}
.term{color:#1A4A38;font-weight:600;border-bottom:0.35mm dotted #B98324;padding-bottom:0.15mm;}
svg{display:block;max-width:100%;height:auto;}
.toc-marker{position:absolute;font-size:1px;line-height:1px;color:transparent;white-space:nowrap;user-select:none;pointer-events:none;}
`;

/** Yaku cards (shared by the book appendix and the Yaku booklet). */
const YAKU_CSS = `
.yaku-tier{margin:4mm 0 2mm;}
.yaku-tier-title{display:flex;align-items:center;gap:2.4mm;font-family:${SANS_FONT_STACK};color:${C.jade};break-after:avoid;page-break-after:avoid;}
.yaku-tier-count{display:inline-flex;align-items:center;justify-content:center;min-width:6.4mm;height:6.4mm;border-radius:3.2mm;padding:0 1.6mm;
  background:${C.gold};color:#fff;font-size:8.5pt;font-weight:700;}
.yaku-tier.tier-yakuman .yaku-tier-count{background:${C.vermilion};}
.yaku-tier-intro{font-size:9.4pt;color:${C.inkSoft};font-style:italic;margin:0 0 2mm;break-after:avoid;page-break-after:avoid;}
.yaku-cards{display:grid;gap:3mm;margin:2mm 0 3mm;}
.yaku-cards.cols-1{grid-template-columns:1fr;}
.yaku-cards.cols-2{grid-template-columns:repeat(2,minmax(0,1fr));}
.yaku-card{break-inside:avoid;page-break-inside:avoid;display:flex;flex-direction:column;gap:1.4mm;min-width:0;
  background:#fff;border:0.35mm solid ${C.rule};border-left:1.3mm solid ${C.jadeSoft};border-radius:2.4mm;padding:2.6mm 3.2mm 2.6mm;}
.yaku-card.tier-mid{border-left-color:${C.slate};}
.yaku-card.tier-big{border-left-color:${C.gold};}
.yaku-card.tier-yakuman{border-left-color:${C.vermilion};background:#FFFBF4;}
.yaku-head{display:flex;justify-content:space-between;align-items:flex-start;gap:2mm;}
.yaku-names{min-width:0;}
.yaku-jp{font-family:${JP_FONT_STACK};font-size:11pt;color:${C.vermilion};margin-right:1.8mm;}
.yaku-romaji{font-family:${SANS_FONT_STACK};font-size:8.4pt;font-style:italic;color:${C.inkMuted};}
.yaku-name{font-family:${SANS_FONT_STACK};font-size:11pt;font-weight:700;color:${C.jade};margin:0.4mm 0 0;text-transform:none;letter-spacing:0;line-height:1.2;}
.yaku-pills{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:0.8mm;}
.yaku-pill{font-family:${SANS_FONT_STACK};font-size:7.6pt;font-weight:700;border-radius:2.4mm;padding:0.3mm 2.2mm;white-space:nowrap;}
.pill-open{background:${C.sage};color:${C.jadeSoft};border:0.3mm solid ${C.jadeSoft};}
.pill-closed{background:#FBEDEB;color:${C.vermilion};border:0.3mm solid ${C.vermilion};}
.pill-han{background:${C.jade};color:#fff;}
.pill-yakuman{background:${C.vermilion};}
.yaku-summary{font-size:9.2pt;line-height:1.4;margin:0;}
.yaku-hand{display:flex;justify-content:center;padding:1mm 0;}
.yaku-hand svg{max-width:100%;max-height:26mm;width:auto;}
.yaku-conds{display:flex;flex-wrap:wrap;gap:1.2mm;}
.yaku-chip{display:inline-flex;align-items:center;gap:1mm;font-family:${SANS_FONT_STACK};font-size:7.6pt;color:${C.inkSoft};
  background:${C.ivory};border:0.25mm solid ${C.rule};border-radius:2mm;padding:0.3mm 1.6mm;}
.yaku-chip-art svg{height:5.4mm;width:auto;}
.chip-riichi{color:${C.vermilion};border-color:${C.vermilion};}
.chip-win{color:${C.jade};border-color:${C.jadeSoft};}
.yaku-tip{font-size:8.6pt;line-height:1.38;color:${C.inkSoft};margin:0;font-style:italic;}
.yaku-tip-label{font-family:${SANS_FONT_STACK};font-style:normal;font-weight:700;font-size:7.4pt;letter-spacing:0.08em;text-transform:uppercase;color:${C.goldText};}
`;

const GLOSSARY_CSS = `
.glossary-list{margin:3mm 0;column-count:2;column-gap:7mm;}
.glossary-entry{break-inside:avoid;page-break-inside:avoid;margin:0 0 2.6mm;}
.glossary-entry dt{font-family:${SANS_FONT_STACK};line-height:1.25;}
.glossary-term{font-weight:700;font-size:10.5pt;color:${C.jade};}
.glossary-reading{font-family:${JP_FONT_STACK};font-size:9pt;color:${C.vermilion};}
.glossary-step{font-size:6.8pt;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#fff;background:${C.gold};border-radius:1.6mm;padding:0.1mm 1.4mm;white-space:nowrap;}
.glossary-entry dd{margin:0.6mm 0 0;font-size:9pt;line-height:1.4;}
.glossary-short{font-weight:700;color:${C.ink};}
`;

export interface BookCssOptions {
  runningLeft: string;
  runningRight: string;
  pagePrefix: string;
}

export function bookCss(o: BookCssOptions): string {
  const pageNo = o.pagePrefix.trim() ? `${cssString(`${o.pagePrefix.trim()} `)} counter(page)` : 'counter(page)';
  const marginBox = `font-family:${SANS_FONT_STACK};font-size:7.8pt;letter-spacing:0.06em;color:${C.inkMuted};`;
  return `${BASE_CSS}
@page{size:216mm 303mm;}
@page :right{margin:21mm 17mm 22mm 26mm;
  @top-right{content:${cssString(o.runningRight)};${marginBox}vertical-align:bottom;padding-bottom:5mm;text-transform:uppercase;}
  @bottom-center{content:${pageNo};${marginBox}font-size:8.5pt;color:${C.jade};vertical-align:top;padding-top:5mm;}}
@page :left{margin:21mm 26mm 22mm 17mm;
  @top-left{content:${cssString(o.runningLeft)};${marginBox}vertical-align:bottom;padding-bottom:5mm;text-transform:uppercase;}
  @bottom-center{content:${pageNo};${marginBox}font-size:8.5pt;color:${C.jade};vertical-align:top;padding-top:5mm;}}
@page :first{margin:0;@top-left{content:none;}@top-right{content:none;}@bottom-center{content:none;}}
@page blank{margin:0;@top-left{content:none;}@top-right{content:none;}@bottom-center{content:none;}}
.inside-front-cover{page:blank;break-after:page;page-break-after:always;height:1mm;}

body{hyphens:none !important;-webkit-hyphens:none !important;orphans:3;widows:3;}
p{margin:0 0 2.6mm;text-align:left;}
h1,h2,h3,h4{font-family:${SANS_FONT_STACK};color:${C.jade};break-after:avoid;page-break-after:avoid;hyphens:none;line-height:1.2;}
h2{font-size:15.5pt;margin:7mm 0 2.6mm;padding-left:3.2mm;border-left:1.6mm solid ${C.gold};}
h3{font-size:12pt;margin:5mm 0 2mm;}
h4{font-size:9.5pt;margin:0 0 1.4mm;text-transform:uppercase;letter-spacing:0.07em;color:${C.goldText};}
ul,ol{margin:0 0 3mm;padding-left:6mm;text-align:left;}
li{margin:0 0 1.2mm;hyphens:none !important;-webkit-hyphens:none !important;}
li::marker{color:${C.vermilion};font-family:${SANS_FONT_STACK};font-weight:700;}

/* ---------- Cover ---------- */
.cover{position:relative;width:210mm;height:296.6mm;overflow:hidden;break-after:page;page-break-after:always;
  background:radial-gradient(ellipse at 50% 30%,#FFFDF7 0%,${C.parchment} 62%,#EADFC6 100%);
  display:flex;flex-direction:column;align-items:center;text-align:center;padding:34mm 26mm 26mm;}
.cover::before{content:'';position:absolute;inset:9mm;border:0.9mm solid ${C.jade};border-radius:4mm;}
.cover::after{content:'';position:absolute;inset:11.5mm;border:0.35mm solid ${C.gold};border-radius:3mm;}
.cover > *{position:relative;z-index:1;}
.cover-badge{font-family:${SANS_FONT_STACK};font-size:9pt;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;
  color:#fff;background:${C.vermilion};border-radius:10mm;padding:1.6mm 6mm;margin-bottom:14mm;}
.cover-title{font-family:${SANS_FONT_STACK};font-size:36pt;line-height:1.08;font-weight:700;color:${C.jade};margin:0 auto 6mm;hyphens:manual;text-align:center;margin-left:auto;margin-right:auto;}
.cover-subtitle{font-size:15pt;font-style:italic;color:${C.inkSoft};margin:0 auto 6mm;max-width:140mm;text-align:center;margin-left:auto;margin-right:auto;}
.cover-rule{width:46mm;height:0.7mm;background:${C.gold};border-radius:1mm;margin:4mm auto 14mm;}
.cover-tiles{width:100%;display:flex;justify-content:center;margin:auto 0;}
.cover-tiles svg{width:132mm;max-width:100%;}
.cover-family{font-family:${SANS_FONT_STACK};font-size:11pt;letter-spacing:0.04em;color:${C.jade};margin-top:10mm;}
.cover-seal{font-family:${JP_FONT_STACK};font-size:30pt;color:${C.vermilion};margin-top:6mm;line-height:1;}

/* ---------- TOC ---------- */
.toc{break-after:page;page-break-after:always;padding-top:2mm;}
.toc h1{font-size:22pt;margin:0 0 4mm;}
.toc-list{list-style:none;margin:0;padding:0;}
.toc-entry{display:flex;align-items:baseline;gap:2.6mm;padding:1.45mm 0;border-bottom:0.25mm solid ${C.rule};break-inside:avoid;}
.toc-badge{flex:0 0 auto;min-width:20mm;font-family:${SANS_FONT_STACK};font-size:7.6pt;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;
  text-align:center;color:#fff;background:${C.jade};border-radius:2mm;padding:0.45mm 2mm;}
.toc-entry.unnumbered .toc-badge{background:${C.gold};}
.toc-text{flex:0 1 auto;font-family:${SANS_FONT_STACK};}
.toc-title{font-size:10.5pt;font-weight:700;color:${C.ink};line-height:1.25;}
.toc-subtitle{display:block;font-family:${BODY_FONT_STACK};font-size:8.4pt;font-style:italic;color:${C.inkSoft};line-height:1.3;}
.toc-leader{flex:1 1 auto;min-width:8mm;border-bottom:0.5mm dotted ${C.inkMuted};transform:translateY(-1.2mm);}
.toc-page{flex:0 0 auto;min-width:9mm;text-align:right;font-family:${SANS_FONT_STACK};font-weight:700;font-size:11pt;color:${C.jade};font-variant-numeric:tabular-nums;}

/* ---------- Chapter opener ---------- */
.chapter{break-before:page;page-break-before:always;}
.chapter-start{position:relative;margin:0 0 7mm;padding:2mm 0 5mm;border-bottom:0.35mm solid ${C.rule};break-inside:avoid;}
.chapter-badge{display:inline-block;font-family:${SANS_FONT_STACK};font-size:8.5pt;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;
  color:#fff;background:${C.vermilion};border-radius:3mm;padding:0.8mm 3.6mm;margin-bottom:3.5mm;}
.chapter.unnumbered .chapter-badge{background:${C.gold};}
.chapter-start h1{font-size:25pt;margin:0 0 2mm;}
.chapter-subtitle{font-size:12.5pt;font-style:italic;color:${C.inkSoft};margin:0;}
.chapter-start::after{content:'';position:absolute;left:0;bottom:-0.6mm;width:30mm;height:0.9mm;background:${C.gold};}
.lead{font-size:11.5pt;line-height:1.55;color:${C.ink};margin-bottom:4mm;}

/* ---------- Callouts ---------- */
.callout{break-inside:avoid;page-break-inside:avoid;margin:4mm 0;padding:3.4mm 4.6mm 2.2mm;border-radius:2.6mm;border-left:1.3mm solid;}
.callout-label{font-family:${SANS_FONT_STACK};font-size:7.4pt;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;margin-bottom:0.6mm;}
.callout-title{font-family:${SANS_FONT_STACK};font-size:11pt;font-weight:700;margin-bottom:1.4mm;color:${C.ink};}
.callout p:last-child,.callout ul:last-child{margin-bottom:1.2mm;}
.callout-family_scene{background:#FBF3E2;border-color:${C.gold};}
.callout-family_scene .callout-label{color:${C.goldText};}
.callout-family_scene p{font-style:italic;}
.callout-tip{background:${C.sage};border-color:${C.jadeSoft};}
.callout-tip .callout-label{color:${C.jadeSoft};}
.callout-poker_bridge{background:#EEF3F8;border-color:${C.slate};}
.callout-poker_bridge .callout-label{color:${C.slate};}
.callout-watch_out{background:#FBEDEB;border-color:${C.vermilion};}
.callout-watch_out .callout-label{color:${C.vermilion};}
.callout-rule_box{background:${C.ivory};border:0.5mm solid ${C.jade};border-left-width:1.3mm;}
.callout-rule_box .callout-label{color:${C.jade};}

/* ---------- Figures ---------- */
.figure{break-inside:avoid;page-break-inside:avoid;margin:4.5mm 0;text-align:center;}
.figure-title{break-after:avoid;page-break-after:avoid;font-family:${SANS_FONT_STACK};font-size:10pt;font-weight:700;color:${C.jade};margin-bottom:2mm;text-align:center;}
.figure .art{display:flex;justify-content:center;}
.figure .art svg{max-height:120mm;width:auto;}
.figure-table-setup .art svg{width:100%;height:auto;max-height:148mm;}
.figure-wall-strip .art svg{width:100%;height:auto;max-height:132mm;}
.figure-compact{margin:3mm 0 0;}
.figure figcaption,.table-block figcaption{font-family:${SANS_FONT_STACK};font-size:8.8pt;font-style:italic;color:${C.inkSoft};margin-top:1.8mm;line-height:1.4;}
.figure-tenbou .art svg{max-height:60mm;}

/* ---------- Mnemonic grid ---------- */
.block-title{margin-top:4mm;}
.mnemonic-cards{display:grid;gap:2.8mm;margin:2.5mm 0 4mm;}
.mnemonic-cards.cols-2{grid-template-columns:repeat(2,1fr);}
.mnemonic-cards.cols-3{grid-template-columns:repeat(3,1fr);}
.mnemonic-card{break-inside:avoid;page-break-inside:avoid;display:flex;gap:2.6mm;align-items:flex-start;
  background:${C.ivory};border:0.3mm solid ${C.rule};border-radius:2.4mm;padding:2.4mm 2.6mm;}
.mnemonic-tile{flex:0 0 auto;width:12mm;}
.mnemonic-tile svg{width:100%;}
.mnemonic-text{flex:1 1 auto;min-width:0;}
.mnemonic-name{font-family:${SANS_FONT_STACK};font-weight:700;font-size:10pt;color:${C.jade};line-height:1.25;}
.mnemonic-reading{font-family:${JP_FONT_STACK};font-size:9pt;color:${C.vermilion};line-height:1.3;}
.mnemonic-hint{font-size:8.9pt;line-height:1.38;margin:0.8mm 0 0;color:${C.ink};hyphens:auto;}

/* ---------- Box inventory ---------- */
.inventory-cards{display:grid;grid-template-columns:repeat(2,1fr);gap:3mm;margin:2.5mm 0 4mm;}
.inventory-card{break-inside:avoid;page-break-inside:avoid;display:flex;flex-direction:column;gap:1.8mm;
  background:${C.ivory};border:0.3mm solid ${C.rule};border-radius:2.6mm;padding:2.8mm 3.2mm;}
.inventory-top{display:flex;align-items:center;gap:3mm;}
.inventory-art{flex:0 0 auto;display:flex;justify-content:center;align-items:center;}
.inventory-art svg{max-width:28mm;max-height:14mm;width:auto;}
.inventory-head{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:0.8mm;}
.inventory-name{font-family:${SANS_FONT_STACK};font-weight:700;font-size:10pt;color:${C.jade};line-height:1.2;}
.inventory-count{font-family:${SANS_FONT_STACK};font-weight:700;font-size:7.6pt;color:#fff;background:${C.gold};border-radius:2.5mm;padding:0.25mm 2.2mm;white-space:nowrap;}
.inventory-desc{font-size:9pt;line-height:1.45;margin:0;color:${C.ink};}

/* ---------- Tables ---------- */
.table-block{margin:4.5mm 0;}
table{width:100%;border-collapse:separate;border-spacing:0;font-family:${SANS_FONT_STACK};font-size:9pt;line-height:1.35;
  border:0.3mm solid ${C.rule};border-radius:2mm;overflow:hidden;}
th{background:${C.jade};color:#fff;text-align:left;font-weight:700;padding:1.8mm 2.4mm;}
td{padding:1.6mm 2.4mm;border-top:0.25mm solid ${C.rule};vertical-align:top;}
tbody tr:nth-child(even) td{background:${C.ivory};}
tr{break-inside:avoid;page-break-inside:avoid;}
thead{display:table-header-group;}

/* ---------- Training game ---------- */
.training-game{break-inside:avoid;page-break-inside:avoid;margin:5mm 0;border:0.5mm solid ${C.jade};border-radius:3mm;overflow:hidden;background:#fff;}
.training-head{background:${C.jade};color:#fff;padding:3mm 4.6mm 2.6mm;}
.training-badge{display:inline-block;font-family:${SANS_FONT_STACK};font-size:7.4pt;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;
  background:${C.gold};color:#fff;border-radius:2mm;padding:0.3mm 2.4mm;margin-bottom:1.2mm;}
.training-head h3{color:#fff;margin:0;font-size:13pt;}
.training-subtitle{margin:0.6mm 0 0;font-style:italic;font-size:9.5pt;color:#E3EFE8;}
.training-facts{display:grid;grid-template-columns:1fr 2fr;gap:3mm;margin:0;padding:3mm 4.6mm;background:${C.sage};}
.training-facts dt{font-family:${SANS_FONT_STACK};font-size:7.6pt;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${C.jadeSoft};}
.training-facts dd{margin:0;font-size:9.8pt;}
.training-cols{display:grid;grid-template-columns:1fr 1fr;gap:5mm;padding:3.2mm 4.6mm 0;}
.training-cols ol,.training-cols ul{font-size:9.6pt;margin-bottom:2mm;}
.training-win{margin:0 4.6mm 3.4mm;padding:2.2mm 3mm;border-radius:2mm;background:#FBF3E2;font-size:9.8pt;}
.training-win-label{font-family:${SANS_FONT_STACK};font-weight:700;font-size:7.8pt;letter-spacing:0.1em;text-transform:uppercase;color:${C.goldText};margin-right:1.5mm;}
.training-game .figure{margin:0 4.6mm 3.6mm;}

/* ---------- Puzzles ---------- */
.puzzle-set{margin:5mm 0;}
.puzzle-head{display:flex;align-items:baseline;gap:3mm;break-after:avoid;}
.puzzle-badge{font-family:${SANS_FONT_STACK};font-size:7.4pt;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#fff;background:${C.vermilion};border-radius:2mm;padding:0.3mm 2.4mm;}
.puzzle-head h3{margin:0;}
.puzzle-intro{margin-top:2mm;}
.puzzles{list-style:none;padding:0;margin:2mm 0 3mm;}
.puzzle{break-inside:avoid;page-break-inside:avoid;border:0.3mm solid ${C.rule};border-radius:2.4mm;padding:2.6mm 3.6mm;margin-bottom:2.6mm;background:#fff;}
.puzzle-number{font-family:${SANS_FONT_STACK};font-size:8pt;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${C.vermilion};}
.puzzle-prompt{margin:0.6mm 0 1.6mm;}
.puzzle-art{display:flex;flex-direction:column;align-items:center;gap:2mm;}
.puzzle-art svg{max-height:40mm;width:auto;}
.answer-key{break-inside:avoid;page-break-inside:avoid;border:0.4mm dashed ${C.gold};background:${C.parchment};border-radius:2.6mm;padding:2.4mm 4mm 3mm;}
.answer-hint{font-family:${SANS_FONT_STACK};font-size:7.8pt;font-style:italic;color:${C.goldText};text-align:right;margin-bottom:1.6mm;}
.answer-flip{transform:rotate(180deg);}
.answer-title{font-family:${SANS_FONT_STACK};font-weight:700;font-size:9pt;letter-spacing:0.08em;text-transform:uppercase;color:${C.jade};margin-bottom:1mm;}
.answers{list-style:none;padding:0;margin:0;font-size:8.8pt;line-height:1.4;}
.answers li{margin-bottom:0.8mm;}
.answer-num{font-family:${SANS_FONT_STACK};font-weight:700;color:${C.vermilion};}
.answer-key-note{break-inside:avoid;page-break-inside:avoid;background:${C.parchment};border:0.3mm solid ${C.rule};border-radius:2.4mm;
  padding:2mm 3.6mm;font-family:${SANS_FONT_STACK};font-size:8.6pt;font-style:italic;color:${C.goldText};text-align:center;}
.answer-key-note-icon{font-style:normal;color:${C.gold};}
/* ---------- Puzzle multiple-choice tile cards (compact horizontal badge + tile) ---------- */
.puzzle-choices{display:flex;flex-wrap:wrap;gap:2.2mm;margin:1.6mm 0 1.8mm;}
.puzzle-choice{break-inside:avoid;page-break-inside:avoid;display:inline-flex;flex-direction:row;align-items:center;gap:1.8mm;
  background:${C.ivory};border:0.35mm solid ${C.rule};border-radius:2.2mm;padding:1.4mm 2.4mm;cursor:default;}
.choice-letter{flex:0 0 auto;font-family:${SANS_FONT_STACK};font-size:8.5pt;font-weight:700;color:#fff;background:${C.jade};
  border-radius:50%;width:5.4mm;height:5.4mm;display:flex;align-items:center;justify-content:center;line-height:1;}
.choice-art{display:flex;align-items:center;}
.choice-art svg{max-height:13.5mm;width:auto;}
.choice-label{font-family:${SANS_FONT_STACK};font-size:8pt;color:${C.inkSoft};}
${YAKU_CSS}
${GLOSSARY_CSS}
`;
}

/** Shared A4 sheet frame for the companion booklets (Answer Key, Yaku booklet). */
function companionCss(o: BookCssOptions): string {
  const pageNo = o.pagePrefix.trim() ? `${cssString(`${o.pagePrefix.trim()} `)} counter(page)` : 'counter(page)';
  const marginBox = `font-family:${SANS_FONT_STACK};font-size:7.6pt;letter-spacing:0.06em;color:${C.inkMuted};`;
  return `${BASE_CSS}
@page{size:A4 portrait;margin:15mm 14mm 16mm 14mm;
  @top-left{content:${cssString(o.runningLeft)};${marginBox}vertical-align:bottom;padding-bottom:4mm;text-transform:uppercase;}
  @top-right{content:${cssString(o.runningRight)};${marginBox}vertical-align:bottom;padding-bottom:4mm;text-transform:uppercase;}
  @bottom-center{content:${pageNo};${marginBox}font-size:8.5pt;color:${C.jade};vertical-align:top;padding-top:4mm;}}
body{hyphens:none !important;-webkit-hyphens:none !important;orphans:3;widows:3;}
p{margin:0 0 2.4mm;text-align:left;}
h1,h2,h3,h4{font-family:${SANS_FONT_STACK};color:${C.jade};break-after:avoid;page-break-after:avoid;hyphens:none;line-height:1.2;}
h2{font-size:14.5pt;margin:6mm 0 2.4mm;padding-left:3mm;border-left:1.5mm solid ${C.gold};}
h3{font-size:12pt;margin:4.5mm 0 2mm;}
ul,ol{margin:0 0 2.6mm;padding-left:5.5mm;}
li{margin:0 0 1mm;}
li::marker{color:${C.vermilion};font-family:${SANS_FONT_STACK};font-weight:700;}
.doc-header{display:flex;align-items:center;gap:4mm;background:${C.jade};color:#fff;border-radius:3mm;padding:4mm 5.4mm;margin:0 0 5mm;}
.doc-header-text{flex:1 1 auto;min-width:0;}
.doc-title{font-size:20pt;line-height:1.1;margin:0;color:#fff;}
.doc-subtitle{font-family:${BODY_FONT_STACK};font-style:italic;font-size:10pt;color:#E3EFE8;margin:1mm 0 0;line-height:1.3;}
.doc-badge{flex:0 0 auto;background:${C.gold};color:#fff;font-family:${SANS_FONT_STACK};font-weight:700;font-size:9pt;letter-spacing:0.08em;text-transform:uppercase;border-radius:5mm;padding:1.4mm 4mm;white-space:nowrap;}
table{width:100%;border-collapse:separate;border-spacing:0;font-family:${SANS_FONT_STACK};font-size:8.8pt;line-height:1.35;border:0.3mm solid ${C.rule};border-radius:2mm;overflow:hidden;}
th{background:${C.jade};color:#fff;text-align:left;font-weight:700;padding:1.6mm 2.2mm;}
td{padding:1.4mm 2.2mm;border-top:0.25mm solid ${C.rule};vertical-align:top;}
tbody tr:nth-child(even) td{background:${C.ivory};}
tr{break-inside:avoid;page-break-inside:avoid;}
.figure{break-inside:avoid;page-break-inside:avoid;margin:3mm 0;text-align:center;}
.figure-title{font-family:${SANS_FONT_STACK};font-size:10pt;font-weight:700;color:${C.jade};margin-bottom:1.6mm;}
.figure .art{display:flex;justify-content:center;}
.figure figcaption{font-family:${SANS_FONT_STACK};font-size:8.6pt;font-style:italic;color:${C.inkSoft};margin-top:1.4mm;line-height:1.4;}
`;
}

export function answerKeyCss(o: BookCssOptions): string {
  return `${companionCss(o)}
.ak-chapter{margin:0 0 5mm;}
.ak-chapter-head{display:flex;align-items:baseline;gap:3mm;border-bottom:0.35mm solid ${C.rule};padding-bottom:1.6mm;margin:5mm 0 3mm;break-after:avoid;page-break-after:avoid;}
.ak-chapter:first-of-type .ak-chapter-head{margin-top:0;}
.ak-badge{flex:0 0 auto;font-family:${SANS_FONT_STACK};font-size:7.8pt;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#fff;background:${C.vermilion};border-radius:2mm;padding:0.4mm 2.6mm;}
.ak-chapter-title{font-size:13pt;margin:0;}
.ak-set-title{font-size:10.5pt;margin:3mm 0 2mm;color:${C.goldText};text-transform:uppercase;letter-spacing:0.06em;}
.ak-list{list-style:none;padding:0;margin:0;}
.ak-puzzle{break-inside:avoid;page-break-inside:avoid;display:grid;grid-template-columns:13mm minmax(0,1fr);gap:1mm 3mm;
  border:0.3mm solid ${C.rule};border-radius:2.4mm;padding:2.4mm 3.2mm;margin:0 0 2.4mm;background:#fff;}
.ak-num{grid-row:span 5;font-family:${SANS_FONT_STACK};font-weight:700;font-size:11pt;color:${C.vermilion};white-space:nowrap;}
.ak-prompt{font-size:9pt;color:${C.inkSoft};font-style:italic;margin:0;}
.ak-art{display:flex;justify-content:flex-start;}
.ak-art svg{max-height:16mm;width:auto;max-width:100%;}
.ak-answer{margin:0;font-size:10pt;}
.ak-answer-badge{display:inline-block;font-family:${SANS_FONT_STACK};font-size:7.6pt;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#fff;background:${C.jadeSoft};border-radius:2mm;padding:0.3mm 2.2mm;margin-right:1.6mm;}
.ak-answer strong{color:${C.jade};}
.ak-explanation{margin:0;font-size:9.2pt;line-height:1.56;}
.puzzle-choices{display:flex;flex-wrap:wrap;gap:1.6mm;margin:1mm 0;}
.puzzle-choice{display:inline-flex;flex-direction:row;align-items:center;gap:1.4mm;background:${C.ivory};border:0.3mm solid ${C.rule};border-radius:2mm;padding:1mm 1.8mm;}
.choice-letter{flex:0 0 auto;font-family:${SANS_FONT_STACK};font-size:7.6pt;font-weight:700;color:#fff;background:${C.jade};border-radius:50%;width:4.8mm;height:4.8mm;display:flex;align-items:center;justify-content:center;}
.choice-art svg{max-height:11mm;width:auto;}
.choice-label{font-size:7.4pt;color:${C.inkSoft};}
${SCOREKEEPER_CSS}
`;
}

export function yakuBookletCss(o: BookCssOptions): string {
  const pageNo = o.pagePrefix.trim() ? `${cssString(`${o.pagePrefix.trim()} `)} counter(page)` : 'counter(page)';
  const marginBox = `font-family:${SANS_FONT_STACK};font-size:7.6pt;letter-spacing:0.06em;color:${C.inkMuted};`;
  return `${companionCss(o)}
/* Wire-O press spec: A4 (210x297mm) + 3mm bleed all around = 216x303mm, extra inner punch gutter */
@page{size:216mm 303mm;}
@page :right{margin:14mm 14mm 15mm 24mm;
  @top-right{content:${cssString(o.runningRight)};${marginBox}vertical-align:bottom;padding-bottom:3mm;text-transform:uppercase;}
  @bottom-center{content:${pageNo};${marginBox}font-size:8.2pt;color:${C.jade};vertical-align:top;padding-top:3mm;}}
@page :left{margin:14mm 24mm 15mm 14mm;
  @top-left{content:${cssString(o.runningLeft)};${marginBox}vertical-align:bottom;padding-bottom:3mm;text-transform:uppercase;}
  @bottom-center{content:${pageNo};${marginBox}font-size:8.2pt;color:${C.jade};vertical-align:top;padding-top:3mm;}}
/* Front Cover: 1-COLUMN (1 Yaku per row!) complete 30-Yaku + Timing visual poster */
@page :first{margin:6.5mm 10.5mm 6.5mm 20.5mm;@top-left{content:none;}@top-right{content:none;}@bottom-center{content:none;}}
.yb-page{break-after:page;page-break-after:always;}
.yb-page:last-child{break-after:auto;page-break-after:auto;}
.yb-cover .doc-header{padding:1.3mm 3.4mm;margin:0 0 0.8mm;}
.yb-cover .doc-title{font-size:13pt;}
.yb-cover .doc-subtitle{font-size:7.2pt;margin-top:0.15mm;}
.yb-cover .doc-badge{font-size:7pt;padding:0.5mm 2.2mm;}
.yb-cover-legend{display:flex;align-items:center;gap:1.6mm;margin:0 0 0.6mm;font-family:${SANS_FONT_STACK};font-size:6.8pt;color:${C.inkSoft};}
.yb-leg-note{flex:1 1 auto;}
.yb-ql-tier{font-family:${SANS_FONT_STACK};font-size:6.8pt;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#fff;background:${C.jade};padding:0.28mm 1.8mm;border-radius:1mm;margin:0.6mm 0 0.35mm;}
.yb-ql-tier.tier-yakuman{background:${C.vermilion};}
.yb-ql-tier.tier-big{background:${C.goldText};}
.yb-row-list{display:flex;flex-direction:column;gap:0.28mm;}
.yb-row{break-inside:avoid;display:flex;align-items:center;gap:1.6mm;border:0.2mm solid ${C.rule};border-left:1mm solid ${C.jadeSoft};border-radius:1.1mm;padding:0.22mm 1.4mm;background:#fff;min-height:6.7mm;}
.yb-row.is-closed{border-left-color:${C.vermilion};background:#FFFCFA;}
.yb-mc-han{flex:0 0 auto;min-width:5.2mm;height:4mm;border-radius:1mm;background:${C.jade};color:#fff;font-family:${SANS_FONT_STACK};font-size:6.9pt;font-weight:700;display:inline-flex;align-items:center;justify-content:center;padding:0 0.8mm;}
.yb-mc-han.tier-yakuman{background:${C.vermilion};}
.yb-mc-han.tier-big{background:${C.goldText};}
.yb-row-text{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:0.1mm;}
.yb-row-head{display:flex;align-items:center;gap:1.3mm;}
.yb-mc-name{font-family:${SANS_FONT_STACK};font-size:7.5pt;font-weight:700;color:${C.ink};line-height:1.08;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.yb-ql-jp{font-family:${JP_FONT_STACK};font-size:6.7pt;color:${C.vermilion};font-weight:400;}
.yb-ql-pill{flex:0 0 auto;display:inline-block;font-family:${SANS_FONT_STACK};font-size:5.6pt;font-weight:700;border-radius:1mm;padding:0.06mm 1mm;color:#fff;white-space:nowrap;}
.yb-ql-pill.open{background:${C.jadeSoft};}
.yb-ql-pill.closed{background:${C.vermilion};}
.yb-mc-desc{font-family:${SANS_FONT_STACK};font-size:6.4pt;line-height:1.1;color:${C.inkSoft};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.yb-row-tiles{flex:0 0 auto;display:flex;align-items:center;justify-content:flex-end;}
.yb-row-tiles svg{max-height:6.5mm;max-width:68mm;width:auto;}
.yb-timing-strip{margin-top:0.7mm;padding:0.8mm 1.8mm;background:${C.ivory};border:0.25mm solid ${C.rule};border-radius:1.2mm;font-family:${SANS_FONT_STACK};font-size:6.3pt;line-height:1.22;color:${C.ink};}
/* Back Cover: single-A4 Scoring Reference (maximized legible font that fits strictly on 1 A4 page!) */
.yb-scoring h2{margin:0 0 1.6mm;font-size:14.2pt;}
.yb-scoring .yb-intro{font-size:8.9pt;margin:0 0 2.2mm;line-height:1.38;}
.yb-scoring .yb-table{margin:0 0 2.8mm;}
.yb-scoring .yb-table h3{font-size:10.4pt;margin:0 0 1mm;}
.yb-scoring table{font-size:8.8pt;line-height:1.3;}
.yb-scoring th{padding:1.2mm 2mm;}
.yb-scoring td{padding:1.05mm 2mm;}
.yb-scoring .yb-extras{padding:2.2mm 3.2mm;margin:1.8mm 0 0;}
.yb-scoring .yb-extras h3{font-size:9.6pt;margin:0 0 0.9mm;}
.yb-scoring .yb-extras li{font-size:8.6pt;line-height:1.36;margin:0 0 0.7mm;}
.yb-scoring .yb-footer{margin-top:2mm;font-size:8pt;}
.yb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2.2mm;}
.yb-box{break-inside:avoid;page-break-inside:avoid;background:${C.ivory};border:0.35mm solid ${C.rule};border-radius:2.6mm;padding:2.2mm 3mm;min-width:0;}
.yb-box.wide{grid-column:1 / -1;}
.yb-box h3{margin:0 0 1.4mm;font-size:10.2pt;}
.yb-box .art{display:flex;justify-content:center;}
.yb-box .art svg{max-width:100%;width:auto;}
.yb-kanji .art svg{max-height:23mm;}
.yb-note{font-size:8.2pt;line-height:1.38;color:${C.inkSoft};margin:1mm 0 0;}
.yb-calls{font-size:8.4pt;line-height:1.4;margin:0;}
.yb-dora .art svg{max-height:45mm;}
.yb-tenbou .art svg{max-height:34mm;}
.yb-intro{font-size:9.6pt;color:${C.inkSoft};}
.yb-table{margin:2mm 0 4mm;break-inside:avoid;page-break-inside:avoid;}
.yb-table-title{font-family:${SANS_FONT_STACK};font-size:10.5pt;font-weight:700;color:${C.jade};margin:0 0 1.6mm;}
.yb-extras{background:${C.parchment};border-radius:2.6mm;padding:3mm 4mm;break-inside:avoid;page-break-inside:avoid;}
.yb-extras h3{margin:0 0 1.6mm;}
.yb-extras ul{margin:0;font-size:9.2pt;}
.yb-footer{font-size:7.8pt;color:${C.inkMuted};text-align:center;margin-top:4mm;}
${YAKU_CSS}
${GLOSSARY_CSS}
/* 1-column full-width Yaku cards in the booklet: full-width text + big crisp 14-tile hand */
.yaku-cards.cols-1{gap:1.7mm;}
.yaku-cards.cols-1 .yaku-card{display:flex;flex-direction:column;gap:0.8mm;padding:1.7mm 3mm 1.8mm;}
.yaku-cards.cols-1 .yaku-head{display:flex;align-items:center;justify-content:space-between;gap:2.5mm;}
.yaku-cards.cols-1 .yaku-names{display:flex;align-items:baseline;gap:2.2mm;flex-wrap:wrap;}
.yaku-cards.cols-1 .yaku-pills{display:flex;flex-direction:row;align-items:center;gap:1.4mm;flex-shrink:0;}
.yaku-cards.cols-1 .yaku-summary{font-size:8.7pt;line-height:1.34;margin:0;}
.yaku-cards.cols-1 .yaku-hand{display:flex;justify-content:center;padding:0.4mm 0;}
.yaku-cards.cols-1 .yaku-hand svg{max-width:100%;max-height:18mm;width:auto;}
.yaku-cards.cols-1 .yaku-tip{font-size:8pt;margin:0;}
.yaku-booklet .glossary-entry{margin:0 0 2mm;}
.yaku-booklet .glossary-entry dd{font-size:8.6pt;line-height:1.35;}
/* Embedded Answer Key inside Cheat Sheet */
.ak-chapter{margin:0 0 4.5mm;}
.ak-chapter-head{display:flex;align-items:center;gap:2.4mm;border-bottom:0.45mm solid ${C.jade};padding-bottom:1.2mm;margin:0 0 2.2mm;break-after:avoid;page-break-after:avoid;}
.ak-badge{flex:0 0 auto;background:${C.jade};color:#fff;font-family:${SANS_FONT_STACK};font-size:7.6pt;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;border-radius:1.8mm;padding:0.4mm 2.2mm;}
.ak-chapter-title{font-size:12pt;margin:0;color:${C.jade};}
.ak-set-title{font-size:9.8pt;margin:2mm 0 1.4mm;color:${C.inkSoft};break-after:avoid;page-break-after:avoid;}
.ak-list{list-style:none;margin:0;padding:0;}
.ak-item{break-inside:avoid;page-break-inside:avoid;border:0.3mm solid ${C.rule};border-radius:2mm;padding:2mm 2.8mm;margin:0 0 2.2mm;background:#fff;}
.ak-q{display:flex;gap:2.2mm;align-items:flex-start;}
.ak-num{flex:0 0 auto;background:${C.jade};color:#fff;font-family:${SANS_FONT_STACK};font-weight:700;font-size:8pt;border-radius:1.4mm;padding:0.25mm 1.8mm;}
.ak-q-body{flex:1 1 auto;min-width:0;}
.ak-prompt{margin:0;font-size:9pt;line-height:1.4;}
.ak-art{margin:1.4mm 0 0;display:flex;justify-content:flex-start;}
.ak-art svg{max-height:14mm;width:auto;}
.ak-a{display:flex;gap:2.2mm;align-items:flex-start;margin-top:1.5mm;padding-top:1.5mm;border-top:0.25mm dashed ${C.rule};}
.ak-a-label{flex:0 0 auto;background:${C.sage};color:${C.jade};border:0.25mm solid ${C.rule};font-family:${SANS_FONT_STACK};font-weight:700;font-size:7.6pt;text-transform:uppercase;letter-spacing:0.06em;border-radius:1.4mm;padding:0.25mm 1.8mm;}
.ak-a-body{flex:1 1 auto;min-width:0;}
.ak-answer{font-family:${SANS_FONT_STACK};font-weight:700;font-size:9.4pt;color:${C.jade};margin:0 0 0.5mm;line-height:1.3;}
.ak-explanation{font-size:8.6pt;line-height:1.4;color:${C.inkSoft};margin:0;}
.yaku-booklet .puzzle-choices{display:flex;flex-wrap:wrap;gap:1.5mm;margin:1mm 0;}
.yaku-booklet .puzzle-choice{display:inline-flex;flex-direction:row;align-items:center;gap:1.3mm;background:${C.ivory};border:0.3mm solid ${C.rule};border-radius:1.8mm;padding:0.8mm 1.6mm;}
.yaku-booklet .choice-letter{flex:0 0 auto;font-family:${SANS_FONT_STACK};font-size:7.4pt;font-weight:700;color:#fff;background:${C.jade};border-radius:50%;width:4.6mm;height:4.6mm;display:flex;align-items:center;justify-content:center;}
.yaku-booklet .choice-art svg{max-height:10.5mm;width:auto;}
.yaku-booklet .choice-label{font-size:7.2pt;color:${C.inkSoft};}
${SCOREKEEPER_CSS}
`;
}

export function compassCss(): string {
  return `${BASE_CSS}
@page{size:A4 portrait;margin:10mm 11mm;}
body{font-family:${SANS_FONT_STACK};}
.sheet{height:276mm;display:flex;flex-direction:column;gap:3.2mm;break-after:page;page-break-after:always;}
.sheet:last-child{break-after:auto;page-break-after:auto;}
.sheet-header{flex:0 0 auto;display:flex;align-items:center;gap:4mm;background:${C.jade};color:#fff;border-radius:3mm;padding:3.4mm 5mm;}
.sheet-header-text{flex:1 1 auto;min-width:0;}
.sheet-title{font-size:18pt;font-weight:700;line-height:1.1;margin:0;color:#fff;}
.sheet-subtitle{font-family:${BODY_FONT_STACK};font-style:italic;font-size:10pt;color:#E3EFE8;margin:0.8mm 0 0;line-height:1.3;}
.sheet-badge{flex:0 0 auto;background:${C.gold};color:#fff;font-weight:700;font-size:10pt;letter-spacing:0.08em;text-transform:uppercase;border-radius:6mm;padding:1.6mm 4.4mm;white-space:nowrap;}
.compass-figure{flex:1 1 0;min-height:0;display:flex;justify-content:center;align-items:center;margin:0;overflow:hidden;}
.compass-figure svg{display:block;height:100%;max-height:162mm;max-width:100%;width:auto;}
.strip-title{flex:0 0 auto;font-size:10.5pt;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${C.jade};margin:0;
  display:flex;align-items:center;gap:3mm;}
.strip-title::after{content:'';flex:1 1 auto;height:0.35mm;background:${C.rule};}
.cards{flex:0 0 auto;display:grid;gap:2.6mm;}
.cards-4{grid-template-columns:repeat(4,1fr);}
.cards-3{grid-template-columns:repeat(3,1fr);}
.cards-2{grid-template-columns:repeat(2,1fr);}
.card{position:relative;display:flex;flex-direction:column;gap:1.2mm;background:${C.ivory};border:0.35mm solid ${C.rule};border-radius:2.6mm;padding:2.4mm 2.8mm 2.6mm;min-width:0;overflow:visible;}
.card-top{display:flex;align-items:center;justify-content:space-between;gap:1.5mm;}
.card-number{flex:0 0 auto;width:7mm;height:7mm;border-radius:50%;background:${C.vermilion};color:#fff;font-weight:700;font-size:11pt;display:flex;align-items:center;justify-content:center;}
.card-badge{flex:0 0 auto;background:${C.vermilion};color:#fff;font-weight:700;font-size:8.2pt;border-radius:2mm;padding:0.4mm 1.8mm;white-space:nowrap;}
.card-icon{flex:0 1 auto;min-width:0;height:10mm;display:flex;align-items:center;justify-content:flex-end;}
.card-icon svg{max-height:10mm;max-width:18mm;width:auto;}
.card-title{font-weight:700;font-size:10pt;line-height:1.2;color:${C.jade};}
.card-detail{font-family:${BODY_FONT_STACK};font-size:8.6pt;line-height:1.33;color:${C.ink};margin:0;hyphens:auto;}
.rotation{flex:0 0 auto;display:flex;justify-content:center;margin:0;padding:2mm 3mm;border-radius:2.6mm;background:${C.sage};}
.rotation svg{max-width:100%;max-height:34mm;width:auto;}
.sheet-footer{margin-top:auto;flex:0 0 auto;display:flex;justify-content:space-between;font-size:7.6pt;color:${C.inkMuted};letter-spacing:0.05em;}
`;
}

/**
 * Reusable localized Family Match Scorekeeper & Table Notes pages for filling
 * Wire-O (20-page min) and Backstitch (16-page min) Bookfactory.ch print minimums
 * with genuinely useful tabletop sheets instead of blank filler!
 */
import type { SupportedLang } from '../schema/index.js';
import { escapeHtml } from './text.js';

interface ScorekeeperCopy {
  scoreTitle: string;
  scoreSubtitle: string;
  matchLabel: string;
  dateLabel: string;
  modeLabel: string;
  roundCol: string;
  playerCol: string;
  totalRow: string;
  winnerLabel: string;
  notesTitle: string;
  notesSubtitle: string;
  rounds: string[];
}

const COPY: Record<SupportedLang, ScorekeeperCopy> = {
  en: {
    scoreTitle: 'Family Match Scorekeeper',
    scoreSubtitle: 'Track East & South rounds, Honba bonuses, and final scores.',
    matchLabel: 'Match #',
    dateLabel: 'Date',
    modeLabel: '☐ 4-Player (25,000)   ☐ 3-Player Sanma (35,000)',
    roundCol: 'Round',
    playerCol: 'Player',
    totalRow: 'Final Score',
    winnerLabel: 'Winner & Best Hand:',
    notesTitle: 'Table Notes & Memorable Hands',
    notesSubtitle: 'Jot down favorite wins, house rules, or rare Yaku spotted at the table.',
    rounds: ['East 1', 'East 2', 'East 3', 'East 4', 'South 1', 'South 2', 'South 3', 'South 4'],
  },
  ru: {
    scoreTitle: 'Бланк счёта семейных партий',
    scoreSubtitle: 'Записывайте раунды Востока и Юга, бонусы хонба и итоговые очки.',
    matchLabel: 'Партия №',
    dateLabel: 'Дата',
    modeLabel: '☐ Вчетвером (25 000)   ☐ Санма втроём (35 000)',
    roundCol: 'Раунд',
    playerCol: 'Игрок',
    totalRow: 'Итоговый счёт',
    winnerLabel: 'Победитель и лучшая рука:',
    notesTitle: 'Заметки и памятные раздачи',
    notesSubtitle: 'Записывайте красивые победы, домашние договорённости и редкие яку.',
    rounds: ['Восток 1', 'Восток 2', 'Восток 3', 'Восток 4', 'Юг 1', 'Юг 2', 'Юг 3', 'Юг 4'],
  },
  fr: {
    scoreTitle: 'Feuille de scores familiale',
    scoreSubtitle: 'Notez les manches Est et Sud, les bonus Honba et les scores finaux.',
    matchLabel: 'Partie n°',
    dateLabel: 'Date',
    modeLabel: '☐ 4 joueurs (25 000)   ☐ Sanma à 3 (35 000)',
    roundCol: 'Manche',
    playerCol: 'Joueur',
    totalRow: 'Score final',
    winnerLabel: 'Vainqueur & plus belle main\u00A0:',
    notesTitle: 'Notes de table & mains mémorables',
    notesSubtitle: 'Notez vos plus belles victoires, règles maison ou Yaku rares.',
    rounds: ['Est 1', 'Est 2', 'Est 3', 'Est 4', 'Sud 1', 'Sud 2', 'Sud 3', 'Sud 4'],
  },
  de: {
    scoreTitle: 'Punktebogen für Spielrunden',
    scoreSubtitle: 'Haltet Ost- und Süd-Runden, Honba-Boni und Endstände fest.',
    matchLabel: 'Partie Nr.',
    dateLabel: 'Datum',
    modeLabel: '☐ Zu viert (25.000)   ☐ Sanma zu dritt (35.000)',
    roundCol: 'Runde',
    playerCol: 'Name',
    totalRow: 'Endstand',
    winnerLabel: 'Sieg & schönste Hand:',
    notesTitle: 'Notizen & unvergessliche Hände',
    notesSubtitle: 'Platz für Hausregeln, Rekordsiege oder seltene Yaku am Tisch.',
    rounds: ['Ost 1', 'Ost 2', 'Ost 3', 'Ost 4', 'Süd 1', 'Süd 2', 'Süd 3', 'Süd 4'],
  },
};

export const SCOREKEEPER_CSS = `
.sk-page{break-before:page;page-break-before:always;break-after:page;page-break-after:always;}
.sk-page h2{margin:0 0 1mm;font-size:13.5pt;}
.sk-sub{font-size:8.6pt;color:#56605A;margin:0 0 3mm;font-style:italic;}
.sk-card{border:0.35mm solid #CFC8B8;border-radius:2.4mm;padding:2.6mm 3.2mm;margin:0 0 4.2mm;background:#fff;break-inside:avoid;}
.sk-meta{display:flex;justify-content:space-between;align-items:center;gap:3mm;font-family:'PT Sans',sans-serif;font-size:8.4pt;color:#1E4D3B;font-weight:700;margin-bottom:2mm;flex-wrap:wrap;}
.sk-line{display:inline-block;border-bottom:0.3mm solid #999;min-width:22mm;height:3.6mm;}
.sk-table{width:100%;border-collapse:collapse;font-family:'PT Sans',sans-serif;font-size:8.4pt;border:0.3mm solid #CFC8B8;}
.sk-table th{background:#1E4D3B;color:#fff;padding:1.4mm 2mm;text-align:left;font-weight:700;}
.sk-table td{padding:2.1mm 2mm;border-top:0.25mm solid #DDD6C5;border-left:0.25mm solid #EAE4D6;}
.sk-table tr.sk-total td{background:#F7F3E9;font-weight:700;color:#1E4D3B;border-top:0.45mm solid #1E4D3B;}
.sk-winner{margin-top:2mm;font-family:'PT Sans',sans-serif;font-size:8.4pt;color:#56605A;display:flex;gap:2mm;align-items:flex-end;}
.sk-winner span:last-child{flex:1;border-bottom:0.3mm solid #B5AEA0;height:4mm;}
.notes-grid{display:flex;flex-direction:column;gap:0;border:0.35mm solid #D7D0C0;border-radius:2.4mm;padding:3mm 4mm;background:#FCFBF7;}
.notes-line{height:8.4mm;border-bottom:0.25mm solid #DDD6C5;}
.notes-line:last-child{border-bottom:none;}
`;

function scoreCard(c: ScorekeeperCopy): string {
  const rows = c.rounds
    .map((r) => `<tr><td><strong>${escapeHtml(r)}</strong></td><td></td><td></td><td></td><td></td></tr>`)
    .join('');
  return (
    `<div class="sk-card">` +
    `<div class="sk-meta">` +
    `<span>${escapeHtml(c.matchLabel)} <span class="sk-line" style="min-width:12mm"></span></span>` +
    `<span>${escapeHtml(c.dateLabel)} <span class="sk-line"></span></span>` +
    `<span>${escapeHtml(c.modeLabel)}</span>` +
    `</div>` +
    `<table class="sk-table"><thead><tr>` +
    `<th style="width:18%">${escapeHtml(c.roundCol)}</th>` +
    `<th style="width:20.5%">${escapeHtml(c.playerCol)} 1</th>` +
    `<th style="width:20.5%">${escapeHtml(c.playerCol)} 2</th>` +
    `<th style="width:20.5%">${escapeHtml(c.playerCol)} 3</th>` +
    `<th style="width:20.5%">${escapeHtml(c.playerCol)} 4</th>` +
    `</tr></thead><tbody>${rows}` +
    `<tr class="sk-total"><td>${escapeHtml(c.totalRow)}</td><td></td><td></td><td></td><td></td></tr>` +
    `</tbody></table>` +
    `<div class="sk-winner"><span>${escapeHtml(c.winnerLabel)}</span><span></span></div>` +
    `</div>`
  );
}

/** Renders `scorePages` pages of 2-match scorekeepers + `notePages` pages of lined table notes. */
export function renderScorekeeperAndNotesHtml(lang: SupportedLang, scorePages: number, notePages: number): string {
  const c = COPY[lang];
  const out: string[] = [];
  for (let i = 0; i < scorePages; i++) {
    out.push(
      `<section class="sk-page" data-page="scorekeeper-${i + 1}">` +
      `<h2>${escapeHtml(c.scoreTitle)}</h2><p class="sk-sub">${escapeHtml(c.scoreSubtitle)}</p>` +
      scoreCard(c) +
      scoreCard(c) +
      `</section>`,
    );
  }
  for (let i = 0; i < notePages; i++) {
    const lines = Array.from({ length: 26 }, () => '<div class="notes-line"></div>').join('');
    out.push(
      `<section class="sk-page" data-page="notes-${i + 1}">` +
      `<h2>${escapeHtml(c.notesTitle)}</h2><p class="sk-sub">${escapeHtml(c.notesSubtitle)}</p>` +
      `<div class="notes-grid">${lines}</div>` +
      `</section>`,
    );
  }
  return out.join('\n');
}

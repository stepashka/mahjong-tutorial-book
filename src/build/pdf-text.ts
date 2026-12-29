/**
 * Node-side `pdfjs-dist` helpers: page counts, text extraction, TOC marker lookup.
 */
import { readFileSync } from 'node:fs';
import { tocMarker } from '../render/index.js';

type PdfjsModule = typeof import('pdfjs-dist/legacy/build/pdf.mjs');

let pdfjsPromise: Promise<PdfjsModule> | undefined;

/** Loads the legacy (Node-friendly) pdf.js build once, muting its harmless polyfill warnings. */
export function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const original = console.log;
      console.log = (...args: unknown[]) => {
        if (typeof args[0] === 'string' && args[0].startsWith('Warning:')) return;
        original(...args);
      };
      try {
        return await import('pdfjs-dist/legacy/build/pdf.mjs');
      } finally {
        console.log = original;
      }
    })();
  }
  return pdfjsPromise;
}

async function openPdf(pdfPath: string) {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(readFileSync(pdfPath));
  const task = pdfjs.getDocument({ data, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  return { task, doc };
}

export async function getPdfPageCount(pdfPath: string): Promise<number> {
  const { task, doc } = await openPdf(pdfPath);
  try {
    return doc.numPages;
  } finally {
    await task.destroy();
  }
}

/** Concatenated text of every page (index 0 = page 1). Items are joined without separators. */
export async function extractPdfPageTexts(pdfPath: string): Promise<string[]> {
  const { task, doc } = await openPdf(pdfPath);
  try {
    const out: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      out.push(content.items.map((item) => ('str' in item ? item.str : '')).join(''));
      page.cleanup();
    }
    return out;
  } finally {
    await task.destroy();
  }
}

export class TocExtractionError extends Error {
  constructor(
    readonly missing: string[],
    pdfPath: string,
  ) {
    super(`TOC markers not found in ${pdfPath} for: ${missing.join(', ')}`);
    this.name = 'TocExtractionError';
  }
}

/** Locates the first page (1-based) carrying each chapter's `[[TOC:id]]` marker. */
export function findTocPages(pageTexts: readonly string[], chapterIds: readonly string[]): { pages: Record<string, number>; missing: string[] } {
  const squashed = pageTexts.map((t) => t.replace(/\s+/g, ''));
  const pages: Record<string, number> = {};
  const missing: string[] = [];
  for (const id of chapterIds) {
    const marker = tocMarker(id).replace(/\s+/g, '');
    const index = squashed.findIndex((t) => t.includes(marker));
    if (index === -1) missing.push(id);
    else pages[id] = index + 1;
  }
  return { pages, missing };
}

/** Scans every page of a PDF and returns exact 1-based page numbers for each chapter id. */
export async function extractTocPagesFromPdf(pdfPath: string, chapterIds: string[]): Promise<Record<string, number>> {
  const { pages, missing } = findTocPages(await extractPdfPageTexts(pdfPath), chapterIds);
  if (missing.length > 0) throw new TocExtractionError(missing, pdfPath);
  return pages;
}

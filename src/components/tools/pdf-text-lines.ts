/**
 * FreeSeak — the PDF text layer's line geometry (v1.16.12, Part D:
 * "Edit existing text").
 *
 * The editor already covered text by hand (white-out) and replaced
 * recognised OCR lines (cover + editable text). This module gives the
 * SAME ability on pages that have a real text layer: pdf.js hands us
 * the positioned text items, we cluster them into visual lines, and the
 * editor can cover-and-replace the exact line a person clicked.
 *
 * Coordinates are normalised 0–1 against the page with y growing DOWN
 * (the editor's overlay convention, same as OcrLine). Line clustering
 * is deliberately simple and honest: items whose baselines sit within
 * a fraction of the text height and whose gap is small join one line;
 * anything else stays separate. A page with no text items returns an
 * empty list — the caller treats that as "this looks like a scan" and
 * points at the existing OCR flow (never auto-runs it).
 */

export interface PdfTextLine {
  text: string;
  /** line box, normalised 0–1 against the page, y growing downwards */
  x: number;
  y: number;
  w: number;
  h: number;
}

interface RawItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** extract the positioned text lines of one page (normalized, y down) */
export async function extractPageTextLines(
  pdf: import("pdfjs-dist").PDFDocumentProxy,
  pageNumber: number,
): Promise<PdfTextLine[]> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items: RawItem[] = [];
  for (const item of content.items) {
    if (!("str" in item)) continue;
    if (!item.str.trim()) continue;
    const tx = (item.transform as number[]) ?? [1, 0, 0, 1, 0, 0];
    const h = item.height ?? Math.abs(tx[3]) ?? 10;
    const w = item.width ?? 0;
    const x = tx[4];
    const yTop = tx[5] + h; /* pdf space: y grows up; convert below */
    items.push({
      str: item.str,
      x: x / viewport.width,
      w: w / viewport.width,
      h: h / viewport.height,
      y: 1 - yTop / viewport.height,
    });
  }
  page.cleanup();
  if (items.length === 0) return [];

  /* cluster: sort by vertical position, walk items into lines whose
     baselines are close and whose horizontal gap is small */
  const sorted = [...items].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const lines: RawItem[][] = [];
  let current: RawItem[] = [];
  const sameLine = (a: RawItem, b: RawItem) => {
    const hRef = Math.min(a.h, b.h) || Math.max(a.h, b.h);
    const midA = a.y + a.h / 2;
    const midB = b.y + b.h / 2;
    return Math.abs(midA - midB) <= hRef * 0.45;
  };
  for (const item of sorted) {
    if (current.length === 0 || sameLine(current[current.length - 1], item)) {
      current.push(item);
    } else {
      lines.push(current);
      current = [item];
    }
  }
  if (current.length > 0) lines.push(current);

  /* join each cluster into one line box + one string */
  const out: PdfTextLine[] = [];
  for (const cluster of lines) {
    const ordered = [...cluster].sort((a, b) => a.x - b.x);
    let text = "";
    let prev: RawItem | null = null;
    for (const item of ordered) {
      if (prev) {
        const gap = item.x - (prev.x + prev.w);
        const hRef = Math.min(prev.h, item.h) || prev.h;
        /* a real space is roughly a quarter of the text height */
        if (gap > hRef * 0.18 && !/\s$/.test(text) && !/^\s/.test(item.str)) text += " ";
      }
      text += item.str;
      prev = item;
    }
    const x = Math.min(...ordered.map((i) => i.x));
    const y = Math.min(...ordered.map((i) => i.y));
    const right = Math.max(...ordered.map((i) => i.x + i.w));
    const bottom = Math.max(...ordered.map((i) => i.y + i.h));
    const cleaned = text.trim();
    if (!cleaned) continue;
    out.push({ text: cleaned, x, y, w: Math.max(0.005, right - x), h: Math.max(0.004, bottom - y) });
  }
  return out;
}

/** the line under a normalised point (with a little click tolerance) */
export function textLineAtPoint(
  lines: PdfTextLine[],
  p: { x: number; y: number },
): PdfTextLine | null {
  const pad = 0.006;
  for (const line of lines) {
    if (
      p.x >= line.x - pad &&
      p.x <= line.x + line.w + pad &&
      p.y >= line.y - pad &&
      p.y <= line.y + line.h + pad
    ) {
      return line;
    }
  }
  return null;
}

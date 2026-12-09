/* ============================================================================
 * QR label sheets — print-ready PDF grids for stickers and signs.
 * ----------------------------------------------------------------------------
 * v1.5.0. One code, laid out as a whole sheet of labels: 2 × 2 poster
 * blocks, 3 × 3 flyers, 4 × 4 and 5 × 5 sticker sheets on A4. The code is
 * rendered through the same style engine as the preview (shapes, gradients,
 * eye colours, word art — everything), rasterised at ~216 DPI for the
 * label size, and placed with pdf-lib, which is already in the tree from
 * the PDF tools. Captions use the locally-shipped Noto Sans (the same
 * font kit the other PDF tools embed), so Latin, Greek and Cyrillic text
 * renders exactly; other scripts are the caption's job to avoid.
 *
 * A4 geometry: 595.28 × 841.89 pt, 36 pt margins, 10 pt gutters. The
 * sheet is a normal PDF — any print shop's "actual size / 100 %" setting
 * produces true-to-design labels.
 * ========================================================================== */

import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { renderQrCanvas, type EccLevel, type QrStyle } from "./qr-style";

export const SHEET_LAYOUTS = [
  { value: "2x2", label: "2 × 2 — poster blocks" },
  { value: "3x3", label: "3 × 3 — flyers" },
  { value: "4x4", label: "4 × 4 — label sheet" },
  { value: "5x5", label: "5 × 5 — stickers" },
] as const;

export type SheetLayout = (typeof SHEET_LAYOUTS)[number]["value"];

export interface SheetOptions {
  payload: string;
  style: QrStyle;
  ecc: EccLevel;
  marginModules: number;
  /** caption drawn under every label (same text as the design's caption) */
  caption: string;
  layout: SheetLayout;
}

export async function buildSheetPdf(opts: SheetOptions): Promise<Uint8Array> {
  const [rowsStr, colsStr] = opts.layout.split("x");
  const rows = parseInt(rowsStr, 10);
  const cols = parseInt(colsStr, 10);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = await fetch("/fonts/NotoSans-Regular.ttf").then((r) => {
    if (!r.ok) throw new Error("font-missing");
    return r.arrayBuffer();
  });
  const font = await doc.embedFont(fontBytes, { subset: true });

  /* A4 in points, generous margins, clean gutters */
  const page: [number, number] = [595.28, 841.89];
  const outer = 36;
  const gap = 10;
  const cellW = (page[0] - outer * 2 - gap * (cols - 1)) / cols;
  const cellH = (page[1] - outer * 2 - gap * (rows - 1)) / rows;
  const side = Math.min(cellW, cellH);
  const caption = opts.caption.trim();
  const captionH = caption ? Math.min(side * 0.2, 16) : 0;
  const codePt = side - captionH;

  /* render once, rasterise at ~216 DPI for the label size */
  const sizePx = Math.min(1024, Math.max(256, Math.round(codePt * 3)));
  const { canvas } = renderQrCanvas({
    payload: opts.payload,
    ecc: opts.ecc,
    marginModules: opts.marginModules,
    sizePx,
    style: opts.style,
  });
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("png-encode-failed");
  const png = await doc.embedPng(await blob.arrayBuffer());

  const pdfPage = doc.addPage(page);
  pdfPage.drawRectangle({
    x: 0,
    y: 0,
    width: page[0],
    height: page[1],
    color: rgb(1, 1, 1),
  });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellX = outer + c * (cellW + gap);
      const cellTop = page[1] - outer - r * (cellH + gap);
      const codeX = cellX + (cellW - codePt) / 2;
      const codeY = cellTop - side + captionH;
      pdfPage.drawImage(png, {
        x: codeX,
        y: codeY,
        width: codePt,
        height: codePt,
      });
      if (caption) {
        const fontSize = Math.min(11, captionH * 0.62);
        const textWidth = font.widthOfTextAtSize(caption, fontSize);
        pdfPage.drawText(caption, {
          x: cellX + (cellW - textWidth) / 2,
          y: codeY - captionH * 0.45,
          size: fontSize,
          font,
          color: rgb(0.1, 0.1, 0.1),
        });
      }
    }
  }

  return doc.save();
}

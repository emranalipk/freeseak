/**
 * FreeSeak Image Studio — the passport photo engine (v1.15.01, wave V1.19).
 *
 * The official photo-size catalogue and the print-sheet layout maths,
 * pure and testable. No React, no canvas — the studio's Passport tool,
 * the standalone tool and the bun tests share it.
 *
 * Honesty boundaries: this engine sizes and lays out to the published
 * millimetre specs at 300 DPI — it does not claim to verify official
 * compliance (lighting, head height, background colour are outside what
 * a size engine can promise). The UI says so plainly. It is also
 * privacy-safe by construction: the crop and the sheet are composed on
 * your device, and the subject's face never touches a server.
 */

export interface PassportSpec {
  id: string;
  /** the official size in millimetres */
  mmW: number;
  mmH: number;
  country: string;
  label: string;
  /** the official note (head height / background hints) shown in the UI */
  note: string;
}

export const PASSPORT_PRINT_DPI = 300;

export const PASSPORT_SPECS: PassportSpec[] = [
  { id: "us-2x2", mmW: 50.8, mmH: 50.8, country: "United States", label: "US visa / passport — 2 × 2 in", note: "Head between 50% and 69% of the frame height; white background." },
  { id: "us-visa-51", mmW: 50.8, mmH: 50.8, country: "United States", label: "US DV lottery — 600 × 600 px", note: "Same square, checked at exactly 600 × 600 px." },
  { id: "uk-35x45", mmW: 35, mmH: 45, country: "United Kingdom", label: "UK passport — 35 × 45 mm", note: "Head 29–34 mm from crown to chin; plain light-grey background." },
  { id: "eu-35x45", mmW: 35, mmH: 45, country: "Schengen / EU", label: "Schengen visa — 35 × 45 mm", note: "Face 70–80% of the frame; light background." },
  { id: "in-35x45", mmW: 35, mmH: 45, country: "India", label: "India passport / PAN — 35 × 45 mm", note: "Face 70–80%; white background preferred." },
  { id: "ca-50x70", mmW: 50, mmH: 70, country: "Canada", label: "Canada passport — 50 × 70 mm", note: "Head 31–36 mm crown to chin; neutral expression allowed." },
  { id: "au-35x45", mmW: 35, mmH: 45, country: "Australia", label: "Australia passport — 35 × 45 mm", note: "Head 32–36 mm; plain light background." },
  { id: "cn-33x48", mmW: 33, mmH: 48, country: "China", label: "China visa — 33 × 48 mm", note: "Face 70–80% of frame width guidance; white background." },
  /* v1.16.12 (Part E2): the two international presets added from OFFICIAL
     sources, each with its source and read date in the note. Bangladesh,
     Sri Lanka and Qatar were checked too (2026-12-22) but their results
     were only third-party photo-vendor pages with conflicting figures —
     per the owner's no-invention rule they are NOT added; the passport
     requirements guide lists them as "verify before publishing". */
  { id: "ae-icp-35x45", mmW: 35, mmH: 45, country: "UAE", label: "UAE (ICP) — 35 × 45 mm", note: "ICP Personal Photo Specifications: photos 35–40 mm wide, face 70–80%, white background (icp.gov.ae, ICAO English PDF, read 2026-12-22); 35 × 45 mm is the standard print cut within that range." },
  { id: "sg-ica-online", mmW: 35, mmH: 45, country: "Singapore", label: "Singapore (ICA) online — 400 × 514 px", note: "ICA's recommended dimensions for online photo submissions: 400 × 514 px (ica.gov.sg photo-guidelines, read 2026-12-22); same 35 × 45 mm ratio at print." },
  /* the two Pakistan specs (v1.16.03, the Doors plan's PK form pack):
     the sizes are the plan's own (owner-provided 2026-12-14) — the notes
     say so, because these are the doors' source of record, not an
     official-page citation */
  { id: "pk-35x45", mmW: 35, mmH: 45, country: "Pakistan", label: "Pakistan passport / forms — 35 × 45 mm", note: "The common Pakistan form size (FPSC, PPSC, NTS and passport): face 60–70% of the frame, plain white or light background. Source: FreeSeak Doors Plan v1.0 (2026-12-14)." },
  { id: "pk-dgip", mmW: 35, mmH: 46.7, country: "Pakistan", label: "Pakistan DGIP online — 350 × 467 px", note: "DGIP's online application size (350 × 467 px at 254 DPI, JPEG under 20 KB): compose here, then use the 20 KB compress door for the upload file. Source: FreeSeak Doors Plan v1.0 (2026-12-14) — re-check the portal's current rules." },
];

/** the pixel size a spec prints at (mm → px at the print DPI) */
export function specPixels(spec: PassportSpec, dpi: number = PASSPORT_PRINT_DPI): { w: number; h: number } {
  return {
    w: Math.round((spec.mmW / 25.4) * dpi),
    h: Math.round((spec.mmH / 25.4) * dpi),
  };
}

/** the exact pixel dimension of a 600×600px spec */
export const US_DIGITAL_600 = { w: 600, h: 600 };

export interface PrintSheetLayout {
  sheetW: number;
  sheetH: number;
  cols: number;
  rows: number;
  count: number;
  cellW: number;
  cellH: number;
  gapX: number;
  gapY: number;
  marginX: number;
  marginY: number;
}

/**
 * The 4 × 6 inch print sheet (photo-lab standard, 152.4 × 101.6 mm),
 * computed at the print DPI: how many passport cells fit with margins
 * and cut gaps. Pure arithmetic — the panel just draws it.
 */
export function computePrintSheet(
  cellMm: { w: number; h: number },
  options?: { dpi?: number; sheetMm?: { w: number; h: number }; marginMm?: number; gapMm?: number },
): PrintSheetLayout {
  const dpi = options?.dpi ?? PASSPORT_PRINT_DPI;
  /* portrait 4 × 6 photo paper — 4 in wide, 6 in tall */
  const sheet = options?.sheetMm ?? { w: 101.6, h: 152.4 };
  /* 2 mm margins + gaps: safe inside every photo printer's unprintable
     edge, still tight enough for the sheets labs actually cut */
  const margin = options?.marginMm ?? 2;
  const gap = options?.gapMm ?? 2;
  const px = (mm: number) => Math.round((mm / 25.4) * dpi);
  const sheetW = px(sheet.w);
  const sheetH = px(sheet.h);
  const cellW = px(cellMm.w);
  const cellH = px(cellMm.h);
  const gapX = px(gap);
  const gapY = px(gap);
  const marginX = px(margin);
  const marginY = px(margin);
  const cols = Math.max(0, Math.floor((sheetW - 2 * marginX + gapX) / (cellW + gapX)));
  const rows = Math.max(0, Math.floor((sheetH - 2 * marginY + gapY) / (cellH + gapY)));
  return { sheetW, sheetH, cols, rows, count: cols * rows, cellW, cellH, gapX, gapY, marginX, marginY };
}

/**
 * The centred cover-crop frame for a spec: the largest crop with the
 * spec's aspect that fits inside the image, centred. The user nudges it
 * in the UI; this is the default. Pure.
 */
export function defaultCropFrame(
  spec: PassportSpec,
  imageW: number,
  imageH: number,
  digital600: boolean = false,
): { x: number; y: number; w: number; h: number } {
  const target = digital600 && spec.id === "us-visa-51" ? US_DIGITAL_600 : specPixels(spec);
  const specAspect = target.w / target.h;
  const imgAspect = imageW / imageH;
  let w: number;
  let h: number;
  if (imgAspect > specAspect) {
    /* image is wider — the crop spans the full height */
    h = imageH;
    w = imageH * specAspect;
  } else {
    w = imageW;
    h = imageW / specAspect;
  }
  return {
    x: Math.max(0, Math.round((imageW - w) / 2)),
    y: Math.max(0, Math.round((imageH - h) / 2)),
    w: Math.round(w),
    h: Math.round(h),
  };
}

/** the output file name for a single spec crop */
export function passportFileName(docName: string, spec: PassportSpec): string {
  const base = docName.replace(/\.[a-z0-9]+$/i, "") || "photo";
  return `${base}-${spec.id}-${specPixels(spec).w}x${specPixels(spec).h}.png`;
}

/** the output file name for a print sheet */
export function sheetFileName(docName: string, spec: PassportSpec): string {
  const base = docName.replace(/\.[a-z0-9]+$/i, "") || "photo";
  return `${base}-${spec.id}-print-sheet.png`;
}

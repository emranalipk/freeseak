/**
 * FreeSeak — the tool category metadata (v1.16.04, split out of the
 * catalogue for the master plan's W2 "slim client search index").
 *
 * The category ids, labels, slugs and homepage blurbs are the SMALL
 * half of the catalogue — the half the client components (search,
 * grids, navigation) need. The heavy half (intro copy, how-tos, FAQs)
 * stays in src/lib/tools.ts, imported by server components only; this
 * module keeps the client bundle from pulling 117 KB of article text
 * to render a menu. tools.ts re-exports everything, so server callers
 * are untouched.
 */

export type CategoryId = "pdf" | "image" | "calc" | "prod";

export const CATEGORIES: { id: CategoryId | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pdf", label: "PDF Tools" },
  { id: "image", label: "Image Studio" },
  { id: "calc", label: "Calculators" },
  { id: "prod", label: "Productivity & Business" },
];

export const CATEGORY_LABEL: Record<CategoryId, string> = {
  pdf: "PDF Tools",
  image: "Image Studio",
  calc: "Calculators",
  prod: "Productivity & Business",
};

/**
 * v1.1.0 — the four category landing pages (/pdf-tools etc.). The footer
 * column headings, the sitemap and the pages themselves all derive from
 * this map, so the URL of a category lives in exactly one place (same
 * idea as Rule 3, one level down).
 */
export const CATEGORY_SLUG: Record<CategoryId, string> = {
  pdf: "pdf-tools",
  image: "image-tools",
  calc: "calculators",
  prod: "productivity-tools",
};

/**
 * v1.8.0 (M2) — the one-line summary on the homepage category cards.
 * Kept with the catalogue like every other word the homepage shows, so
 * the cards stay generated data.
 */
export const CATEGORY_BLURB: Record<CategoryId, string> = {
  pdf: "Edit text, merge, split, organise, watermark, compress and sign PDFs — the complete suite, all in your browser.",
  image: "Enhance, curves, retouch, redact, crop, resize, compress, convert, favicons, passport photos and batch — all on your device.",
  calc: "The numbers people actually need: percentages, exact age, land units and the Punjab registry costs.",
  prod: "QR codes, scanning and word counting — the small jobs that repeat, done privately in the browser.",
};

/**
 * v1.0.3 — real lastmod dates for the sitemap, one entry per route.
 *
 * Sourced from git history (git log -1 --format=%cs -- <file>) when this
 * file was generated. The rule (SEO brief, Task 3): never emit build time
 * as lastmod — Google ignores sitemaps where every URL changes date on
 * every build, and it is dishonest about which pages actually moved.
 *
 * WHEN TO UPDATE: when a page's content meaningfully changes, update its
 * date here in the same commit. Adding a route = adding a line.
 */
export const ROUTE_DATES: Record<string, string> = {
  "": "2026-12-10", // homepage — v1.8.0 M2 reference redesign
  tools: "2026-12-10", // v1.8.0 M2: the grid reads ?q= from the hero search hand-off
  // v1.1.0: the four category landing pages
  // v1.8.0 (M3): copy moved into the catalogue group records + restyle
  "pdf-tools": "2026-12-10",
  "image-tools": "2026-12-12", // v1.15.01: the Studio entity page — full-viewport app, crawlable block above
  "guides/online-photo-editor-without-upload": "2026-12-12", // v1.15.01: the Studio's money-keyword guide
  "guides/remove-photo-metadata-online": "2026-12-12", // v1.15.01: the privacy moat guide
  calculators: "2026-12-10",
  "productivity-tools": "2026-12-10",
  "punjab-registry-costs": "2026-12-10", // v1.8.0 M3: shared-shell restyle + hex literal → token
  "guides/compress-images-without-uploading": "2026-12-10", // v1.8.0 M3: shared-shell restyle
  "guides/how-animated-qr-codes-work": "2026-12-10", // v1.8.0 M3: shared-shell restyle
  // v1.16.10: the six guide briefs (19 Dec 2026) — pages ship noindex and
  // OUT of the sitemap until each one's publish flag flips in lib/guides.ts;
  // the route date is their content date
  "guides/filer-vs-non-filer-registry-saving-punjab": "2026-12-19",
  "guides/gift-deed-legal-heir-registry-cost-punjab": "2026-12-19",
  "guides/registry-documents-checklist-punjab": "2026-12-19",
  "guides/ppsc-fpsc-photo-size-kb-guide": "2026-12-19",
  "guides/cnic-front-back-one-pdf": "2026-12-19",
  "guides/mutation-intiqal-charges-punjab": "2026-12-19",
  // v1.6.0 (Bet A): the five QR use-case landing pages
  "wifi-qr-code-generator": "2026-12-09",
  "qr-code-menu-generator": "2026-12-09",
  "wedding-qr-code-generator": "2026-12-09",
  "vcard-qr-code-generator": "2026-12-09",
  "event-qr-code-generator": "2026-12-09",
  // v1.6.0: the two QR tool pages gained deep-content sections
  // v1.8.0 (M5): the route-date list is complete — every sitemap URL has
  // an explicit entry (the M0 audit found 22 of 43 falling back to the
  // homepage date). All tool pages carry today's date honestly: the M1
  // shell changed their shared markup and M5 corrected three `short`
  // descriptions (crop-image, edit-pdf, qr-generator) in the same release.
  "tools/edit-pdf": "2026-12-10",
  "tools/merge-pdf": "2026-12-10",
  "tools/split-pdf": "2026-12-10",
  "tools/images-to-pdf": "2026-12-10",
  "tools/pdf-to-images": "2026-12-10",
  "tools/organize-pdf-pages": "2026-12-10",
  "tools/add-page-numbers": "2026-12-10",
  "tools/watermark-pdf": "2026-12-10",
  "tools/extract-pdf-text": "2026-12-10",
  "tools/edit-pdf-metadata": "2026-12-10",
  "tools/compress-pdf": "2026-12-10",
  "tools/compress-image": "2026-12-10",
  "tools/resize-image": "2026-12-10",
  "tools/enhance-image": "2026-12-10",
  "tools/convert-image": "2026-12-10",
  "tools/crop-image": "2026-12-10",
  // v1.15.01: the five wave tools (tone, retouch, privacy, passport, batch)
  "tools/tone-image": "2026-12-12",
  "tools/retouch-image": "2026-12-12",
  "tools/privacy-guard": "2026-12-12",
  "tools/passport-photo": "2026-12-12",
  "tools/batch-image": "2026-12-12",
  "tools/favicon-generator": "2026-12-10",
  "tools/percentage-calculator": "2026-12-10",
  "tools/age-calculator": "2026-12-10",
  "tools/calculator": "2026-12-20", // v1.16.11: the shared calculator + its pop-out window
  "tools/punjab-registry-estimator": "2026-12-10",
  "tools/word-counter": "2026-12-10",
  "tools/qr-generator": "2026-12-10",
  "tools/qr-scanner": "2026-12-10",
  about: "2026-12-10", // v1.8.0 M3: shared-shell restyle
  contact: "2026-12-10", // v1.8.0 M3: shared-shell restyle
  "privacy-policy": "2026-12-10", // v1.8.0 M3: shared-shell restyle
  terms: "2026-12-10", // v1.8.0 M3: shared-shell restyle
  disclaimer: "2026-12-10", // v1.8.0 M3: shared-shell restyle
  guides: "2026-12-10", // v1.8.0 M3: shared-shell restyle
  /* v1.16.04 (the master-plan release): the marla converter + the door landing pages */
  "tools/marla-kanal-converter": "2026-12-14",
  "doors/dgip-passport-photo": "2026-12-14",
  "doors/enhance-photo": "2026-12-14",
  "doors/sharpen-blurry-photo": "2026-12-14",
  "doors/fix-dark-photo": "2026-12-14",
  "doors/document-photo-enhance": "2026-12-14",
  "doors/daraz-product-photo-enhance": "2026-12-14",
  "doors/ppsc-photo-cnic-front": "2026-12-14",
  "doors/fpsc-photo-30kb": "2026-12-14",
  "doors/compress-image-to-20kb-50kb-100kb": "2026-12-14",
  "doors/heic-to-jpg-no-upload": "2026-12-14",
  "doors/daraz-product-image-1200x1200": "2026-12-14",
  "doors/hide-cnic-number-in-photo": "2026-12-14",
  "doors/cnic-front-back-one-pdf": "2026-12-14",
  doors: "2026-12-14",
};

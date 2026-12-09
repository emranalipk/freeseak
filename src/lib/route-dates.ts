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
  "": "2026-11-24", // homepage — v1.1.0 trust copy + metadata rewrite
  tools: "2026-11-18",
  // v1.1.0: the four category landing pages
  "pdf-tools": "2026-11-24",
  "image-tools": "2026-11-24",
  calculators: "2026-11-24",
  "productivity-tools": "2026-11-24",
  "punjab-registry-costs": "2026-11-18", // v1.0.3 new landing page
  "guides/compress-images-without-uploading": "2026-11-18",
  "guides/how-animated-qr-codes-work": "2026-12-09", // v1.6.0: Bet C guide
  // v1.6.0 (Bet A): the five QR use-case landing pages
  "wifi-qr-code-generator": "2026-12-09",
  "qr-code-menu-generator": "2026-12-09",
  "wedding-qr-code-generator": "2026-12-09",
  "vcard-qr-code-generator": "2026-12-09",
  "event-qr-code-generator": "2026-12-09",
  // v1.6.0: the two QR tool pages gained deep-content sections
  "tools/qr-generator": "2026-12-09",
  "tools/qr-scanner": "2026-12-09",
  about: "2026-11-18",
  contact: "2026-12-07", // v1.2.0: new contact page
  "privacy-policy": "2026-11-18",
  terms: "2026-11-18",
  disclaimer: "2026-11-18",
};

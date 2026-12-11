/**
 * v1.9.0 (Priority 8) — homepage variant decision, as a pure function.
 * v1.9.1 (Correction C) — crawler precedence corrected to FIRST.
 *
 * The edge worker (src/worker.ts) calls pickHomeVariant() for homepage
 * requests on the canonical production host only (see worker Step 4) and
 * serves either the global homepage or the Pakistan variant (/pk —
 * exported as pk.html) for that same address. This module holds every
 * rule so the decision is unit-testable without a Worker runtime
 * (scripts/test-worker-region.ts exercises it directly).
 *
 * Decision order (first match wins) — v1.9.1: the crawler rule now runs
 * BEFORE the override and the cookie, matching the documented SEO
 * guarantee ("crawlers always receive the global homepage"). In v1.9.0 a
 * crawler carrying `?home=pk` or an fs_home=pk cookie could receive the
 * Pakistan variant, which contradicted that guarantee; the tests
 * "a pk cookie still beats the bot rule" encoded that wrong behaviour and
 * were removed with the fix.
 *
 *   1. Crawler and social-bot user agents — ALWAYS the GLOBAL homepage,
 *      regardless of any URL override or saved cookie. Search engines and
 *      link-preview bots see one consistent, indexable page, so the
 *      Pakistan variant can never become a duplicate indexed homepage.
 *      (Google/Bing also crawl from non-PK ranges; this rule makes the
 *      guarantee explicit rather than incidental.)
 *   2. `?home=pk|global` URL override — the explicit, no-JavaScript path
 *      for NORMAL human visitors; an unknown value is ignored. This never
 *      persists anything: it is a per-request selection (the persistent
 *      mechanism is the cookie below).
 *   3. `fs_home=pk|global` cookie — the visitor's saved choice from the
 *      homepage region control (one anonymous cookie, no personal data).
 *   4. CF country "PK" → Pakistan homepage.
 *   5. Anything else — global. Missing country info ("XX"), Tor exits
 *      ("T1"), an absent request.cf and unknown values all fall through to
 *      the global homepage: fail-safe towards the normal worldwide page,
 *      never towards a regional variant.
 *
 * The Pakistan homepage is NOT a separate indexable search landing page;
 * the global homepage remains the canonical indexable homepage. IP
 * location is treated as a hint, never as a person's real location —
 * that is exactly why steps 2 and 3 exist for human visitors.
 */

export const HOME_VARIANT_COOKIE = "fs_home";
export const HOME_QUERY_OVERRIDE = "home";

export type HomeVariant = "global" | "pk";

/* crawler/social-bot tokens — matched case-insensitively against the UA.
   Deliberately a short list of the crawlers that actually matter for
   indexing and link previews; an unknown bot simply falls through to the
   human rules (override/cookie/country), which is acceptable (worst case:
   it sees the PK variant of the same content class, a page that is
   noindexed anyway). Kept unchanged in v1.9.1 (Correction C) — the list
   itself had no defect. */
const BOT_TOKENS = [
  "googlebot",
  "bingbot",
  "duckduckbot",
  "yandexbot",
  "yandeximages",
  "baiduspider",
  "slurp",
  "applebot",
  "facebookexternalhit",
  "linkedinbot",
  "twitterbot",
  "whatsapp",
  "telegrambot",
  "semrushbot",
  "ahrefsbot",
  "mj12bot",
  "petalbot",
];

/** true when the CF country value is a real, usable country code */
export function usableCountry(code: string | null | undefined): code is string {
  return (
    typeof code === "string" &&
    /^[A-Z]{2}$/.test(code) &&
    code !== "XX" && /* Cloudflare: country unknown */
    code !== "T1" /* Cloudflare: Tor exit node */
  );
}

/** parse a Cookie header into a map — no dependency, testable */
export function parseCookies(header: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

export interface HomeVariantInput {
  /** raw Cookie header (or null) */
  cookie: string | null | undefined;
  /** CF country code — request.cf.country or the CF-IPCountry header (or null) */
  country: string | null | undefined;
  /** User-Agent header (or null) */
  userAgent: string | null | undefined;
  /** URL query string, with or without the leading "?" (or null) */
  search: string | null | undefined;
}

export function pickHomeVariant(input: HomeVariantInput): HomeVariant {
  /* 1 — crawlers and link-preview bots: ALWAYS global, ahead of any
     override or cookie (v1.9.1 Correction C — the SEO guarantee) */
  const ua = (input.userAgent ?? "").toLowerCase();
  if (BOT_TOKENS.some((t) => ua.includes(t))) return "global";

  /* 2 — the human's explicit URL override (also the no-JavaScript way in) */
  const override = new URLSearchParams(input.search ?? "").get(HOME_QUERY_OVERRIDE);
  if (override === "pk") return "pk";
  if (override === "global") return "global";

  /* 3 — the human's saved choice */
  const saved = parseCookies(input.cookie)[HOME_VARIANT_COOKIE];
  if (saved === "pk") return "pk";
  if (saved === "global") return "global";

  /* 4 — the connection's country, when Cloudflare reported one */
  if (usableCountry(input.country) && input.country === "PK") return "pk";

  /* 5 — everyone and everything else: the global homepage */
  return "global";
}

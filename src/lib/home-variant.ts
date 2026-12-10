/**
 * v1.9.0 (Priority 8) — homepage variant decision, as a pure function.
 *
 * The edge worker (src/worker.ts) calls pickHomeVariant() for requests to
 * "/" and serves either the global homepage or the Pakistan variant
 * (/pk — exported as pk.html) for that same address. This module holds every rule so
 * the decision is unit-testable without a Worker runtime
 * (scripts/test-worker-region.mjs exercises it directly).
 *
 * Decision order (first match wins):
 *   1. `?home=pk|global` URL override — the explicit, no-JavaScript path;
 *      an unknown value is ignored. This never persists anything: it is a
 *      per-request selection (the persistent mechanism is the cookie below).
 *   2. `fs_home=pk|global` cookie — the visitor's saved choice from the
 *      homepage region control (one anonymous cookie, no personal data).
 *   3. Search-engine and social-bot user agents — always the GLOBAL
 *      homepage, so crawlers see one consistent, indexable page and the
 *      Pakistan variant can never become a duplicate indexed homepage.
 *      (Google/Bing crawl from non-PK ranges anyway; this is belt and
 *      braces, not the primary control.)
 *   4. CF country "PK" → Pakistan homepage.
 *   5. Anything else — global. Missing country info ("XX"), Tor exits
 *      ("T1"), an absent request.cf and unknown values all fall through to
 *      the global homepage: fail-safe towards the normal worldwide page,
 *      never towards a regional variant.
 *
 * IP location is treated as a hint, never as a person's real location —
 * that is exactly why steps 1 and 2 exist.
 */

export const HOME_VARIANT_COOKIE = "fs_home";
export const HOME_QUERY_OVERRIDE = "home";

export type HomeVariant = "global" | "pk";

/* crawler/social-bot tokens — matched case-insensitively against the UA.
   Deliberately a short list of the crawlers that actually matter for
   indexing and link previews; an unknown bot simply falls through to the
   country rule, which is acceptable (worst case: it sees the PK variant of
   the same content class). */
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
  /* 1 — explicit URL override (also the no-JavaScript way in) */
  const override = new URLSearchParams(input.search ?? "").get(HOME_QUERY_OVERRIDE);
  if (override === "pk") return "pk";
  if (override === "global") return "global";

  /* 2 — the visitor's saved choice */
  const saved = parseCookies(input.cookie)[HOME_VARIANT_COOKIE];
  if (saved === "pk") return "pk";
  if (saved === "global") return "global";

  /* 3 — crawlers and link-preview bots see one consistent homepage */
  const ua = (input.userAgent ?? "").toLowerCase();
  if (BOT_TOKENS.some((t) => ua.includes(t))) return "global";

  /* 4 — the connection's country, when Cloudflare reported one */
  if (usableCountry(input.country) && input.country === "PK") return "pk";

  /* 5 — everyone and everything else: the global homepage */
  return "global";
}

# Country-aware homepage — Pakistan-only Registry Estimator placement

Status: implemented v1.9.0 (Priority 8, owner-approved) · Corrected v1.9.1
(own-approved corrective release: host-routing order, crawler-first
precedence) · Companion: `tool-registration-and-routes.md` (M4-A),
`LAUNCH_CHECKLIST.md`

## 1. What it does

Visitors whose connection is in **Pakistan** — and visitors who choose it —
receive a homepage variant that presents the **Punjab Registry Estimator
first** in the featured tools ("Featured for Pakistan / Start with the
Registry Estimator."), with Pakistan-relevant framing. Everyone else sees
the unchanged global homepage ("Featured Tools / Start with these."),
which does **not** promote the estimator.

This is homepage *promotion only*. The estimator itself is untouched:

- its normal URL `/tools/punjab-registry-estimator` stays reachable from
  every country;
- it remains in the catalogue, the search index, the footer, the
  /calculators category page, the full tool index and the sitemap;
- no tool, route or file is geographically restricted.

## 2. Architecture (no new infrastructure)

The site is a Next.js static export served through a Cloudflare Worker in
front of the static assets (`wrangler.json`: `main` = `src/worker.ts`,
`run_worker_first` = true). The homepage variant is one branch inside that
worker. No Pages Functions, no KV, no new bindings, no new deploy step.

Two homepage HTML files exist at build time:

| File | Route | Who renders it |
| --- | --- | --- |
| `out/index.html` | `/` | `src/app/page.tsx` → `<HomePage region="global" />` |
| `out/pk.html` | `/pk` | `src/app/pk/page.tsx` → `<HomePage region="pk" />` |

For a homepage request the worker decides which of the two to serve **for
the same address** — the URL stays `/`, there is no redirect, no extra
hop, and the canonical homepage address never forks. Direct visits to
`/pk` work worldwide (that is also the no-JavaScript way in).

### Request order in the worker (v1.9.1, Correction A)

The v1.9.0 structure ran homepage variant selection BEFORE the hostname
checks, which let a preview/staging host reach the selection branch and
kept the www redirect from applying to `/`. The corrected order in
`src/worker.ts`:

1. **Parse and identify.** Only the exact hostname `freeseak.com` is
   canonical; `www.freeseak.com` is NOT treated as canonical.
2. **Canonical host redirect first, on every route:**
   `www.freeseak.com/*` → 301 `https://freeseak.com/*` with path and query
   preserved. No www request ever reaches the country-aware branch.
3. **Non-canonical hosts (workers.dev, previews, localhost):** NO variant
   selection at all — `?home=` and a PK cookie/country cannot reach it.
   The optional `REDIRECT_STAGING=yes` 301 (runtime) comes first; every
   other response carries `X-Robots-Tag: noindex, nofollow`. This is a
   runtime check, so staging stays protected even if the deployed build
   was generated in production SEO mode.
4. **Country-aware homepage selection — canonical host only**, and only
   for GET/HEAD on `/` and `/index.html`.
5. **All other canonical routes** pass through the normal asset handler
   untouched (`/tools/*`, `/calculators`, `/pk`, every category page).

Failure handling is host-aware: if variant selection or the pk asset
fails on canonical, the worker falls back to the GLOBAL homepage with the
same private cache header (never a 500 while the global page is
servable); on non-canonical hosts the noindex header is re-applied even
in the failure path, and a double failure returns a minimal noindexed
503. `scripts/test-worker-edge.ts` verifies all of these paths.

## 3. The decision (src/lib/home-variant.ts)

`pickHomeVariant({cookie, country, userAgent, search})` — pure, unit-tested
(`scripts/test-worker-region.ts`) and integration-tested against
the real worker + built output (`scripts/test-worker-edge.ts`). First match
wins — **v1.9.1 (Correction C): the crawler rule runs FIRST, before any
override or cookie**:

1. **Crawler / social-bot user agents — ALWAYS the global homepage,**
   regardless of any `?home=` override or saved cookie. Search engines
   and link previews see one consistent, indexable homepage; a crawler
   carrying `?home=pk` or an `fs_home=pk` cookie still receives the
   global page. (In v1.9.0 the override and cookie ran first, which
   contradicted this guarantee — corrected in v1.9.1.)
2. **`?home=pk|global` URL override** for normal human visitors —
   explicit, per-request, the no-JavaScript path; unknown values are
   ignored.
3. **`fs_home=pk|global` cookie** — the visitor's saved choice from the
   homepage region control (one anonymous cookie, one year, SameSite=Lax,
   no identifier).
4. **CF country `PK`** — read from the `CF-IPCountry` header Cloudflare
   sets on every request (no client geolocation, no third-party lookup,
   nothing sent anywhere for this decision).
5. **Everything else → global.** Missing country, `XX` (unknown), `T1`
   (Tor), malformed values — all fall through to the global page:
   fail-safe towards the normal worldwide experience, never towards a
   regional variant.

IP location is treated as a hint about the connection, never as a fact
about the person — which is why steps 2 and 3 exist for human visitors.

## 4. User control (Priority 8-E)

Both homepage variants render a small region control under the figures
strip (`src/components/site/region-preference.tsx`): "Global homepage /
Pakistan homepage" buttons plus one sentence explaining that the region is
guessed from the connection and can be wrong. Choosing sets the anonymous
`fs_home` cookie (and a localStorage mirror for the UI's current-choice
state) and reloads the same address — no redirect, no data entered, no
geolocation API. The control is visible on both variants, so a visitor in
Pakistan can pick the global homepage and a visitor anywhere else can pick
the Pakistan one.

## 5. Cache strategy (Priority 8-D)

- **Homepage HTML at `/`** (both variants): the worker stamps
  `Cache-Control: private, max-age=0, must-revalidate` on the response —
  including the failure-fallback responses. Shared caches must not store
  it, so a cached Pakistan homepage can never be served to another
  country or vice versa. Browsers may still revalidate via etag.
- **Direct `/pk` (and `/pk.html`) visits**: the same private policy via
  the generated `_headers` (scripts/seo-mode.mjs), plus a scoped
  `X-Robots-Tag: noindex`.
- **Everything else**: unchanged. Hashed `/_next/static/*` stays
  immutable-public; engine assets stay on their 86400 rules; all other
  routes are untouched by the worker branch.

## 6. SEO guardrails (Priority 8-G)

- **Crawlers receive the global homepage regardless of query override or
  cookie** (decision rule 1 — worker-level tests enforce it with
  Googlebot/Bingbot carrying Pakistan overrides and cookies).
- **Normal human visitors can still override automatic country
  selection**, via the URL override, the saved cookie, or the region
  control on the homepage itself.
- **The Pakistan homepage is not a separate indexable search landing
  page**: `/pk` is NOT in the sitemap (`src/app/sitemap.ts` was not
  modified) and carries `robots: { index: false, follow: true }` plus the
  scoped `X-Robots-Tag` header. Crawlers are additionally served the
  global homepage by decision rule 1, and Google/Bing also crawl from
  non-PK ranges.
- **The global homepage remains the canonical indexable homepage**: its
  canonical URL, metadata, sitemap entry and robots.txt line are
  unchanged. No cloaking — the Pakistan variant is the same content class
  (same tools, one extra featured card), shown to people, never presented
  to search engines as a different page.
- No duplicate indexable homepage exists, and no redirect traps visitors
  (the only redirects are the canonical-host ones a visitor initiates by
  typing `www.`).

## 7. What the owner must configure at deployment (Priority 8-H)

Nothing new. The variant needs **no dashboard change, no DNS change, no
new build variable**: it is code (worker + the two routes) that ships with
the normal `npm run build` → deploy. Cloudflare automatically sets
`CF-IPCountry` on every request — no setting exists to enable.

Two notes for launch day:

- Verify with:
  `curl -s -H "CF-IPCountry: PK" https://freeseak.com/ | grep -c "Registry Estimator"`
  (expect ≥ 1 — the featured card) and
  `curl -s -H "CF-IPCountry: US" https://freeseak.com/ | grep -c "Featured for Pakistan"`
  (expect 0 — cache-bypass with `-H "Cache-Control: no-cache"` on repeat
  checks, since browsers/CDN respect the private header).
- The Pakistan variant is also directly checkable at `https://freeseak.com/pk`.

## 8. Testing summary

- `bun scripts/test-worker-region.ts` — the pure decision function:
  crawler-first precedence (including bots carrying Pakistan overrides
  and cookies), human override/cookie ladders, every missing/unknown
  country fallback, VPN scenarios.
- `bun scripts/test-worker-edge.ts` — integration: the real worker's
  `fetch` with a mocked ASSETS binding serving `./out`: canonical-host
  redirects, staging noindex with no variant bypass, crawler integration,
  the private cache header on every homepage response, fallback paths on
  asset failure, untouched tool routes. Run after a build.
- Real-browser checks on the built site (documented in the delivery
  report) plus a manual real-device checklist in the delivery report.

# Country-aware homepage — Pakistan-only Registry Estimator placement

Status: implemented v1.9.0 (Priority 8, owner-approved) · Companion:
`tool-registration-and-routes.md` (M4-A), `LAUNCH_CHECKLIST.md`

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
`run_worker_first` = true). That worker already handled every request
(host guard, canonical redirect) — the homepage variant is one new branch
in it. No Pages Functions, no KV, no new bindings, no new deploy step.

Two homepage HTML files exist at build time:

| File | Route | Who renders it |
| --- | --- | --- |
| `out/index.html` | `/` | `src/app/page.tsx` → `<HomePage region="global" />` |
| `out/pk.html` | `/pk` | `src/app/pk/page.tsx` → `<HomePage region="pk" />` |

For a request to `/` the worker decides which of the two to serve **for
that same address** — the URL stays `/`, there is no redirect, no extra
hop, and the canonical homepage address never forks. Direct visits to
`/pk` work worldwide (that is also the no-JavaScript way in).

## 3. The decision (src/lib/home-variant.ts)

`pickHomeVariant({cookie, country, userAgent, search})` — pure, unit-tested
(`scripts/test-worker-region.ts`, 42 checks) and integration-tested against
the real worker + built output (`scripts/test-worker-edge.ts`). First match
wins:

1. **`?home=pk|global` URL override** — explicit, per-request, the
   no-JavaScript path; unknown values are ignored.
2. **`fs_home=pk|global` cookie** — the visitor's saved choice from the
   homepage region control (one anonymous cookie, one year, SameSite=Lax,
   no identifier).
3. **Crawler / social-bot user agents** — always the **global** homepage,
   so search engines see one consistent, indexable homepage and the
   Pakistan variant can never become a duplicate indexed page.
4. **CF country `PK`** — read from the `CF-IPCountry` header Cloudflare
   sets on every request (no client geolocation, no third-party lookup,
   nothing sent anywhere for this decision).
5. **Everything else → global.** Missing country, `XX` (unknown), `T1`
   (Tor), malformed values — all fall through to the global page:
   fail-safe towards the normal worldwide experience, never towards a
   regional variant.

IP location is treated as a hint about the connection, never as a fact
about the person — which is why steps 1 and 2 exist.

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
  `Cache-Control: private, max-age=0, must-revalidate` on the response.
  Shared caches must not store it, so a cached Pakistan homepage can never
  be served to another country or vice versa. Browsers may still revalidate
  via etag.
- **Direct `/pk` (and `/pk.html`) visits**: the same private policy via the generated
  `_headers` (scripts/seo-mode.mjs), plus a scoped `X-Robots-Tag: noindex`.
- **Everything else**: unchanged. Hashed `/_next/static/*` stays
  immutable-public; engine assets stay on their 86400 rules; all other
  routes are untouched by the worker branch.

## 6. SEO guardrails (Priority 8-G)

- The **global homepage keeps** its canonical `https://freeseak.com/`, its
  metadata and its sitemap entry; robots.txt and the sitemap structure are
  unchanged — `/pk` is NOT in the sitemap (`src/app/sitemap.ts` was not
  modified) and carries `robots: { index: false, follow: true }` plus the
  scoped `X-Robots-Tag` header.
- Crawlers get the global homepage (decision rule 3; Google/Bing also
  crawl from non-PK ranges). No cloaking: the Pakistan variant is the same
  content class (same tools, one extra featured card), shown to people,
  never presented to search engines as a different page.
- No duplicate indexable homepage exists, and no redirect traps visitors.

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

- `bun scripts/test-worker-region.ts` — 42 checks over the pure decision
  function (precedence, bots, missing/unknown countries, VPN scenarios).
- `bun scripts/test-worker-edge.ts` — integration: the real worker's
  `fetch` with a mocked ASSETS binding serving `./out`, verifying variant
  bodies, cache headers, host guard, www redirect and untouched tool
  routes. Run after a build.
- Real-browser checks on the built site (documented in the delivery
  report) plus a manual real-device checklist in the delivery report.

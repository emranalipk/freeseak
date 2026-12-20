# FreeSeak V1.16.10 — Handoff

**Release theme: the first six guide briefs (19 Dec 2026) — built, publish-gated, waiting behind a per-guide switch. Content and mechanism only. Nothing deployed from here — the owner reviews and deploys, then publishes one guide per week.**

## 1. What ships

Six finished guide pages at their real URLs, each answering its brief exactly:

| # | Guide (slug) | Status at release | Publish gate |
| --- | --- | --- | --- |
| 1 | /guides/filer-vs-non-filer-registry-saving-punjab | ready | rate table from config + engine-computed 3×3 matrix — **gate already satisfied** (`scripts/v11609-punjab-examples.ts` prints the same matrix, all assertions pass) |
| 2 | /guides/gift-deed-legal-heir-registry-cost-punjab | ready | **owner reads the family-eligibility wording first** (page §"Who counts as a legal heir", marked OWNER GATE in code) |
| 3 | /guides/registry-documents-checklist-punjab | **BLOCKED** | owner's Tehsil document lists collected first — every list item carries "apne Tehsil office se confirm kar len"; do not publish a guessed checklist |
| 4 | /guides/ppsc-fpsc-photo-size-kb-guide | ready, with caveat | **owner re-checks the official PPSC/FPSC pages at publish time** — the build sandbox could not open them (FPSC portal is a JS app; ppsc.gop.pk timed out); the page's source table records exactly what was read, where, and when |
| 5 | /guides/cnic-front-back-one-pdf | ready | steps written against the real images-to-pdf flow (drop → arrows → A4/Letter → Create PDF) — verified against the catalogue; per the brief it may publish before any CNIC door |
| 6 | /guides/mutation-intiqal-charges-punjab | ready | **owner verifies the wirasat (inheritance) wording** — no fee figure is claimed for standalone inheritance mutations (marked OWNER GATE in code) |

Every guide: answer in the first three lines · visible "Last updated" chip · English body with a Roman Urdu summary box · visible FAQ (no FAQPage schema — project rule) · descriptive internal links to the estimator / costs guide / sibling guides · 600–1,000-word target honoured.

## 2. The weekly publishing workflow (the owner's controls)

The new **`src/lib/guides.ts` registry** is the single source. Each guide has `published: false` at release. To publish guide N in its week:

1. Flip its flag: `published: false → true`, and set `publishedOn: "YYYY-MM-DD"` to the publish date.
2. Rebuild + deploy (Cloudflare rebuilds on push).
3. The guide then: joins the sitemap, loses noindex (gains its canonical), appears in the /guides index, and lights up every dormant internal link (the estimator's chips and the costs guide's related-guides section render through `isGuidePathPublished()` — nothing else to edit).
4. Share once in a relevant Pakistani group; note the date in the briefs sheet.
5. Measure in Search Console 28-day windows (impressions + position per guide). A guide reaching position < 20 earns a content refresh, not a rewrite. Never publish two guides targeting the same search.

Publishing order per the briefs: **1 filer → 2 gift → 6 mutation → 5 CNIC PDF → 4 PPSC/FPSC → 3 documents (when Tehsil lists are in)**.

## 3. Number integrity (the hard rules, kept)

- Registry guides compute every rupee figure **at build time** via `calculateRegistry()` — tables cannot drift from the engine, and the build fails if the gift+legal-heir total ever stops being the owner-confirmed **Rs. 4,200** (asserted at a deliberately extreme Rs. 2.5 crore input to prove value-independence) or if FBR ever applied to that deed.
- `punjab-rates.ts` is untouched (hash-verified against v1.16.09 in packaging).
- Guide 1's matrix evidence: `bun scripts/v11609-punjab-examples.ts` — 9 engine cells + self-consistency (grand = 32-A + FBR) + scaling checks, all pass.
- Guide 4 records secondary sources with dates and says plainly what could not be opened from the sandbox; nothing invented, owner gate kept.

## 4. Files changed

New: `src/lib/guides.ts` · six guide `page.tsx` files under `src/app/(site)/guides/` · `HANDOFF-V1.16.10.md`.
Changed: `src/app/(site)/guides/page.tsx` (index reads the registry) · `src/app/sitemap.ts` (guides from the registry, published only) · `src/lib/route-dates.ts` (six new routes, content date 2026-12-19) · `src/components/tools/tool-page.tsx` (guide-link gating) · `src/components/site/static-page.tsx` (`intro` widened to ReactNode so guides can embed links) · `src/lib/tools.ts` (two dormant estimator guide chips) · `src/app/(site)/punjab-registry-costs/page.tsx` (related-guides section, published only) · `scripts/browser-audit.mjs` (six guides in the axe sweep, three in the responsive sweep) · `scripts/v11609-punjab-examples.ts` (Guide 1 matrix evidence) · `scripts/seo-preflight.mjs` (taught the lib/guides publish gate: unpublished guides may noindex; a published guide carrying noindex is a hard failure) · version trio + `CHANGELOG.md` + What's New + `test-studio-help.ts` + `test-studio-contracts.ts`.

## 5. Verification

- `tsc --noEmit` clean; eslint 0 errors (8 pre-existing warnings).
- Full `release-gates.sh` run: **45 gates, 0 failed** — incl. the production build (whose seo-preflight now allows exactly the six unpublished guides' noindex and nothing else), the axe sweep covering all six guide pages (clean), the 320–1440px responsive sweep on the three representative guide layouts (zero overflow cells), PSI smoke, render parity, all bun suites, release-sync.
- No rates/fees changed, no new tools, no analytics changes, nothing deployed.

## 6. Honest limits

- Guide 4's figures rest on the FPSC instruction wording as quoted by dated sources + two dated secondary sources for PPSC; the official pages were not reachable from the build environment. The gate is explicit and the guide itself tells readers to let their job ad override everything.
- Guide 3 ships blocked and says so in its visible updated-line — it must not publish before the owner's Tehsil lists exist.
- Unpublished guides are reachable by direct URL (preview) — noindex + unlinked + unlisted in sitemap, the same pattern the /pk variant uses.

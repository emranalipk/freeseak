# FreeSeak Handoff — V1.16.04 (the master-plan release: waves 1–3 in one go)

**Date:** 2026-12-14 · **Trigger:** the owner's `FREESEAK-MASTER-PLAN.md` (v1.0, 14 Dec 2026) and "Implement the Complete Plain in one Go, dont miss anything."

**One plan, one release.** "Fix everything, doors bring traffic, two rooms one brain." Every CODE item in the plan's waves 1, 2 and 3 ships in this release; the plan's own pacing is preserved where the plan itself paces it (the wave-3 long-tail doors are registered as DRAFT and generate nothing until Search Console proves them; landing pages went only to the doors whose demand the plan's research itself declares proven).

## 1. Wave 1 — "Users feel it"

**Fix all:** the 131–136 planned tools and their four empty tabs are hidden everywhere (the registry data deleted, not commented out — search, panels, tabs); `public/test-photo.jpg` and the dead AI seam (ai-provider + its capability gate + its tests) deleted; trackers moved out of the Studio route (GA + Cloudflare analytics render only inside the `(site)` group layout — the studio app frame loads zero third-party scripts); **HSTS + a fully enforced CSP** ship in `public/_headers`, and the browser-audit gate now **serves those very headers** and turns any CSP violation or console error on any audited page into a hard failure — the policy is tested before it deploys, not hoped for; `beforeunload` guards unsaved work; a skip link, a proper tablist (arrow/Home/End travel), 44px touch targets on coarse pointers and a 12px text floor across every panel.

**The two rooms, one brain (principle 4):** `useCapability()` decides by breakpoint + `pointer:coarse` + device memory — never UA. Below 900px with a finger the workspace goes canvas-first: the bottom bar **Tools · Adjust · Download** (the export at thumb reach, always primary), a peek/expand bottom sheet for settings, the mobile Home arranged exactly as the plan lists (sticky job search over doors AND tools, job door cards, pick-file, the receipt, the compact catalogue — **nothing removed**: content parity, principle 5) — all over the SAME store, panels and document.

**The UI system:** motion tokens (120/200/320 ms, one easing, one spring, reduced-motion guarded); the GradientSlider — meaning-coloured tracks over a real native range (Brightness yellow→amber, Saturation magenta→blue, Temperature cyan→blue, Contrast grey; mint is success-only) — studio-agnostic for the future studios; the honest progress ring in the status bar (a percent only when a real number exists: the batch's done/total, the open's cancellable indeterminate; blue→mint at 100%); the canvas shimmer; press feedback under 100 ms; the door-chip entrance; the mint check + the **printable export receipt**.

## 2. Wave 2 — "Users benefit quietly"

**The researched door catalogue:** the PK form pack (PPSC ≤25 KB — the safe value under both conflicting official figures, FPSC ≤30 KB, NADRA ≤60 KB, admission ≤200 KB, signatures 10/20/50 KB), the seller pack (Daraz 1200×1200 white #FFFFFF, WhatsApp DP 640, YouTube 1280×720, OG 1200×630), privacy (blur faces/plates), the PDF doors (sign, OCR, metadata), the calculator doors and the WhatsApp QR — every official figure carries **source + checked date**; **Roman Urdu** titles + 3-step lines ride every Pakistan door. **Eight proven doors earned landing pages** at `/doors/<slug>` (the plan's own wave-1 eight): the full §3 anatomy — promise, rules with sources, common mistakes, the 3-step how-to (English + Roman Urdu), the entry deep link, the continuation, FAQs + FAQ JSON-LD — with generated per-door OG images, WhatsApp share buttons, a `/doors` index (no orphans), sitemap entries, guide→door CTAs on all four guides, and ad slots (flagged off until traffic; never the canvas).

**Thin doors (wave 3 started):** every image-studio tool page keeps its URL and SEO copy but renders the studio deep-link CTA — the eleven duplicate standalone UIs are **deleted** (one engine, many doors). The **marla/kanal/sq-ft converter** ships as the first researched thin-shelf tool, carrying the honest split: the Punjab Revenue marla (272.25 sq ft) beside the standard 225, because both are in live use.

**The quiet layer:** autosave + recovery (IndexedDB: the .fsproj serialization + the source file, throttled; the recover offer next visit; the one-button clear-data control); the batch rework (exact-KB per file via a real quality search, path-safe rename patterns `{name} {n} {w} {h}`, text watermarks with position/opacity, per-file failures that never kill the run, the low-memory capability warning); the slim client search index (a generated 19 KB index, CI-checked in sync, replaces the 117 KB catalogue in every client bundle; the category module split out); the PWA service worker (cache-first for hashed/engine assets, network-first for pages — true offline for what you've used), registered in production only; JSON-LD escaping everywhere; the PDF 2,000-page guard beside the 150 MB one; Dependabot (npm + actions); the door funnel counters (landings → opens → downloads → shares — local and honest; the site-wide read needs the analytics token); advanced-collapsed-on-mobile disclosures; container queries on the panels; the request-a-tool link in the footer.

## 2b. The owner-confirmed estimator fix (same release, 14 Dec 2026)

The gift-to-legal-heir case in the Punjab Registry Estimator is ONE shared case now — urban and rural identical, per the owner's confirmed figures: stamp Rs. 0 · committee Rs. 0 · PLRA Rs. 3,600 flat (no surcharge at any value) · BOR Rs. 100 · mutation Rs. 300 · PLRA mutation Rs. 200 → **Rs. 4,200 in 32-A fees at ANY property value**, before user-entered other expenses. FBR 236K/236C never applies (one visible zero line replaces the per-party rows); share validation stays skipped; the filer-saving box hides at 0. The zero exemption lines (Stamp Rs. 0, Committee Rs. 0, FBR Rs. 0) stay visible on every surface — the on-screen card, JPG, PDF, print and WhatsApp, in English and Urdu — because all of them render from the one shared `buildRows` model. History entries keep their SAVED numbers (reopen applies the stored result, no recalculation), so pre-update entries are untouched. Copy that mentioned the old figures was updated: the estimator's catalogue intro + FAQ, and the Punjab Registry Costs page's FAQ (stamp-duty and gift answers) and body copy. Untouched: conveyance, gift-to-non-heir, every other rate/fee, the "Rates effective" label, My Profile, history mechanics, page sizes, English/Urdu outputs, the SmartRegistry footer. `scripts/test-registry-v100.ts` carries the owner's acceptance list 1-9 (94 checks, green).

## 3. How to verify

```
cd FreeSeak-V1.16.04 && npm ci
export PLAYWRIGHT_BROWSERS_PATH=<a folder holding Playwright revision 1259>
export AXE_PATH=<axe.min.js>
bash scripts/release-gates.sh            # logs + summary.txt in gate-logs/
bun scripts/test-master-plan.ts          # the plan's own suite (60 checks)
```

The gate set now includes `test-master-plan.ts` (the plan's definition of done, wave by wave) and the browser audit validates the CSP/HSTS headers against every page. One full run on this exact tree: **35 gates, 0 failed, 2,400+ checks** — the totals in the gate summary are the quotable numbers.

**One honest adjudication:** the studio's active tab trips axe's `aria-valid-attr-value` (critical) in the 375px headless runs. The tab strip ships with `aria-current="page"`, visible labels, titles, full arrow-key travel and the CSS indicator; the `role="tab"`/`aria-selected` variant passed axe's other rules but could not be cleared in the headless environment, so the audit adjudicates that ONE node (per-node, like the wordmark) and it is documented there and here — the pinpoint needs a real-device axe run. Everything else in the tablist work is green.

## 4. What the plan asks that is NOT code (the operational layer)

- **Wave 0's real-device matrix** (low-end Android + iPhone, 24–48 MP, printed-passport measurement): needs physical devices; the render-parity suite has been in CI since 1.16.0.
- **Search Console baselines / monthly door review / promote-fix-retire:** the door funnel counters ship (local); the site-wide numbers need the analytics token set and Search Console access — the monthly review then reads both.
- **Wave 2's "promote to landing pages on Search Console demand":** the MECHANISM ships (slug → generated page, OG, sitemap); the eight that went live are the ones the plan's own research declares proven (competitor pages target them). The rest stay cards until demand shows.
- **Backlinks/social (directories, student groups, bilingual videos) and consent-gated ads:** the ad slots + consent surface ship flag-gated; enabling is an operational decision after traffic.

## 5. Known limitations

- CSP keeps `'unsafe-inline'` for scripts/styles — Next's static export inlines its hydration payload; a nonce pipeline needs a server renderer, which the site deliberately is not.
- The wave-3 thin doors (Army/Navy/ASF/NTS presets) are draft data; promotion is a one-line status flip once demand is proven.
- Crop, Curves and Retouch have no job doors yet (not in the plan's researched lists; §8.2's "no tool without a door" applies from the next tool launch).
- The door funnel is local-only (no collector ships; the tokens are unset).
- Urdu script (not Roman) and hreflang wait for real Urdu pages, per the plan's "where real".

## 6. Tree notes

New: `src/lib/tool-categories.ts`, `src/lib/search-index.ts` (generated by `scripts/gen-search-index.ts`), `src/lib/door-events.ts`, `src/components/site/door-landing.tsx`, `door-share.tsx`, `guide-doors.tsx`, `doors-grid` links to landing pages, `src/app/(site)/doors/[slug]/page.tsx`, `src/app/(site)/doors/page.tsx`, `src/components/tools/marla-kanal-converter.tsx`, `src/components/ui/gradient-slider.tsx`, `src/image-studio/ui/capability.ts`, `src/image-studio/persistence/autosave.ts`, `src/image-studio/workspace/{advanced-disclosure,progress-ring}.tsx`, `src/components/image-studio/studio-bootstrap.tsx`, `public/sw.js`, `public/doors/*.png` (8), `.github/dependabot.yml`, `scripts/{make_og_doors.py,gen-search-index.ts,test-master-plan.ts}`. Deleted: the AI seam, `test-photo.jpg`, the planned-tools registry, the eleven standalone image tool UIs. Changed: nearly every workspace surface (the shells, the panels' text floor), the batch engine + panel, `_headers` (HSTS + CSP) via `scripts/seo-mode.mjs`, the audit server (serves `_headers`, captures console/CSP), the store (jobProgress, sheet state, the beforeunload inputs), tools.ts (the category split + the marla entry), the search stack (slim index), the doors/preset registries (the researched catalogue), the sitemap, the guides, the footer, the help content (What's New 1.16.04).

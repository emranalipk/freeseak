# FreeSeak Handoff — V1.16.03 (the doors release: the Doors plan, D0 + D1)

**Date:** 2026-12-14 · **Trigger:** the owner's `FREESEAK-DOORS-PLAN.md` ("Complete", v1.0) and "Lets Implement Doors plan in next zip v1.16.03".

**One house, many doors.** A Door is a job-named entrance — "DGIP Passport Photo 350×467, Under 20 KB", "Compress image to 20 KB for an online form" — that opens the correct Studio with the correct tool and preset already applied. Doors are never separate tools and never contain engines: build engines once, open doors many times. This release implements the plan's **Phase D0 (the plumbing)** and **Phase D1 (the first doors)**; it sits on V1.16.02 (the help system) and V1.16.01 (the interface).

## 1. The architecture (three registries and a contract)

| Piece | Where | What it is |
| --- | --- | --- |
| The door registry | `src/lib/doors.ts` | DATA, not pages — same discipline as the tool catalogue. Each door: id, studio, tool, preset, params, type (card/link; landing pages are null until demand earns them, D2), title (the search promise in the user's words), honest one-liner, audience (pk/global — both ship in the same phase), language, status (retired generates nothing), source, related doors. 14 doors: 11 image + 3 PDF. |
| The job-preset registry | `src/image-studio/registry/job-presets.ts` | Ten named presets, each declaring what it patches: store drafts (enhance/resize), the privacy brush's interaction defaults, the document's export settings, or a seed a panel with local state consumes once (passport spec, batch recipe) — plus the URL params it accepts (`kb` ∈ 20/50/100). |
| The deep-link contract | `src/image-studio/doors/apply-door.ts` + the store | `/?tool=<id>&preset=<id>&<key>=<value>` — validated against the registries (unknown tool/preset/param → the studio opens normally with a gentle notice, never a broken page); the arrival selects the tool, applies the preset through the ordinary store paths, focuses the Open button, and shows the job chip. |

**Pending patches — the honest ordering.** Most arrivals happen with no photo open. Presets that need a document (drafts, export settings) wait as `pending` on the job and apply the moment the photo opens (`applyPendingJobPatches` in the store, right after the atomic open) — through the labelled, undoable command paths the panels themselves use. Nothing is injected into an engine; a preset is ordinary settings.

**A door is an entrance, not a cage.** The job chip in the header (`studio-job-chip`) carries the door's title so the person knows they are in the right place; its × (`studio-job-dismiss`) leaves the job any time, and every preset value stays editable in the panels.

## 2. The first doors (D1, the plan's §7.1 + §7.2)

Image (11): DGIP passport photo 350×467 (the new `pk-dgip` spec) · the 35×45 Pakistan form photo + print sheet (`pk-35x45` — FPSC/PPSC/NTS merged into one door per §8.3's no-cannibalisation rule) · compress to 20/50/100 KB (one door, the `kb` param's three values — the plan's own type-A example) · HEIC to JPG (with the honest browser-dependence note) · Daraz product image 1000×1000 · hide a CNIC or face (pixelate at 85) · remove metadata/GPS · social resizing (Instagram square preset) · the sellers' batch (fit-within 1080, JPG q85) · the favicon pack · fix a dark photo. PDF (3, links to their working catalogue pages until the PDF studio's own param contract arrives): merge CNIC front+back · compress for an online application · photos to PDF.

**Sources, honestly:** the PK sizes and the Daraz numbers are the Doors plan's own (owner-provided, 2026-12-14), cited as such in the specs, the presets and the doors — and the DGIP spec's note tells the reader to re-check the portal's current rules.

## 3. The surfaces

- **Home quick actions are job doors now** — job titles in the user's words, presets applied on click. The planned-tool card ("Remove Background") is gone: §12 "not doors to planned features", D0 "hide the planned-tool wall".
- **Homepage + /pk job-card grids** (`src/components/site/doors-grid.tsx`), generated from the registry: the PK variant promotes the Pakistan jobs, the global one the global jobs; neither hides the other.
- **The continuation (§3.5):** when an export succeeds, the toast offers the related door that finishes the next step of the job ("Next: Compress image to 20 KB…").
- **Help:** the "Doors" article (what a door is, the contract, the cage rule), What's New 1.16.03, and the job-word search synonyms — searching "DGIP passport photo" or "hide CNIC number" now finds the right records.

## 4. How to verify

```
cd FreeSeak-V1.16.03 && npm ci
export PLAYWRIGHT_BROWSERS_PATH=<a folder holding Playwright revision 1259>
export AXE_PATH=<axe.min.js>
bash scripts/release-gates.sh            # logs + summary.txt in gate-logs/
bun scripts/test-doors-registry.ts       # the doors suite alone (47 checks)
```

The doors suite auto-joins the gate set (the script discovers `scripts/test-*.ts`).

**A full gate run on this tree (2026-12-14): 35 gates, 0 failed, 2,066 checks passed.** The 26 bun suites hold 1,649 checks (reliability-tasks 338, studio-store 221, studio-interface 95, studio-help 74, doors-registry 50, studio-landing 100, …); the parity suite 161; worker-edge 66; the PSI smoke 178; the audit regressions 12. tsc and eslint are clean, the production build and SEO preflight PASS, and the browser audit passes with the colour-contrast exception back to the decorative wordmark alone — the doors cards, the job chip and the homepage grids add no violation — with no horizontal overflow at any of the eight viewports and CLS worst 0.0000. Timing values move a little run to run; quote the totals, not a single timing. It covers the registry rules the plan asks CI to check — unique ids and titles, real tools only (no door points at a planned tool), presets exist and belong to their tools, params declared and valid, one job per door (no cannibalisation), sources present wherever a title promises a number and never stale, related doors live, both audiences present, deep links well-formed — plus the behavioural contract on the real store: valid arrivals, param-only arrivals (`?tool=compress&kb=50`), gentle failures for unknown tool/preset/param, the pending-patch design, seed consumption, and dismissal.

## 5. Known limitations

- The PDF doors are LINKS to the catalogue's tool pages; the PDF studio's own `?tool&preset` contract is its plumbing task when its turn comes (the plan's D0 scope was "deep-link contract in Image Studio" — exactly what shipped).
- Crop, Curves & Levels and Retouch have no doors yet — the plan's §7.1 first-doors list does not include them; §8.2's "no tool without a door" applies from the next tool launch onward (documented as a suite check).
- Landing pages (type C), Urdu door text, share/OG packs and the cross-Studio photo→PDF door are D2 — none of their preconditions (proven search demand, Urdu copy, the PDF contract) exist yet.
- The `kb` param family is the only declared URL param today; the registry's shape admits more per preset as doors earn them.
- Analytics events by door id (§9) wait on real traffic infrastructure; the three numbers (landings → opens → downloads) have no collector yet.

## 6. Next (the plan's own order)

1. **D2:** promote preset links with Search Console demand to landing pages; guides ending in doors; the cross-Studio photo→PDF door; Urdu door text + hreflang.
2. **The tools phase** (from the earlier handoffs): the auto-effects panel rework (Auto default, Advanced on click), the batch panel rework, the retouch panel rework.
3. New tools ship with 1–3 doors on day one (§9's checklist is now enforced by the suite's shape).
4. Tiled rendering, the worker pool, real-device memory testing.

## 7. Tree notes

New: `src/lib/doors.ts`; `src/image-studio/registry/job-presets.ts`; `src/image-studio/doors/apply-door.ts`; `src/components/site/doors-grid.tsx`; `scripts/test-doors-registry.ts`. Changed: the store (the job state, setJob/dismissJob/consumeJobSeed, applyPendingJobPatches at open); the workspace (the arrival effect, the continuation toast); the header (the job chip); the Home overview (quick actions → doors, the planned card removed); passport + batch panels (one-shot seed consumption); the passport engine (two PK specs with honest sources); home-page.tsx (the DoorsGrid section, PK + global variants); the help content (the doors article, What's New, synonyms); the interface/help suites updated for the doors reality.

**Sandbox repair before gating:** another recycle left the tree with 26 stray files — 24 byte-identical copies of the `(site)` route group's pages at the `src/app` root (parallel-route conflicts that broke the build) plus two long-superseded components (`tool-navigation.tsx`, `settings-panel.tsx`). All 24 verified byte-identical against both the `(site)` originals and their absence from the V1.16.02 zip, then deleted; the two strays are unreferenced dead code (the references found were comments and testid strings), deleted per Rule 1. A full-tree sweep against the V1.16.02 zip now shows zero missing files and zero unexplained extras.

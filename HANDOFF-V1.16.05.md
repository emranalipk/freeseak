# FreeSeak V1.16.05 — Handoff

**Release theme: the Selection System (Improved Plan v2.0 Phase 1) + the growing help system + two owner-reported V1.16.04 fixes.**

## 1. What this release is

The owner uploaded the Selection System specification (28-tool plan + the Improved Plan v2.0) on 14 Dec 2026. **The decision taken: implement the Improved Plan** — one shared selection engine, honest scope, mobile-visible controls, local processing only. This release ships Phase 1 complete, the help growth contract, the landing-page changes the owner asked for, and both fixes from the owner's V1.16.04 report.

## 2. The Selection System (Phase 1, the Improved Plan)

- **The engine** (`src/image-studio/selection/engine.ts`, pure functions): the grayscale mask (0–255 per pixel, feathered edges included), the four combine modes — Replace `M = new`, Add `max(a,b)`, Subtract `max(0, a−b)`, Intersect `min(a,b)` — and the generators: rectangle, ellipse (1px soft rim), freehand lasso (even-odd scanline fill, Chaikin smoothing before the fill), magic wand (RGB-distance flood / global scan, tolerance on the colour-cube diagonal), and the soft brush (linear falloff stamps, add/remove). Commands: select-all, invert (whole frame), feather (separable box blur, gradient verified in tests), one-step undo (copy-on-write — the previous mask is kept by reference), clear. The honest memory budget: >24 MP refuses BEFORE allocating, with the reason.
- **The store** (`selection/selection-store.ts`): the active selection, mode, tool settings (wand tolerance/contiguous, lasso smoothing, brush size/direction, feather radius), the interactive draft, and the honest notices. The full document-history integration and saved-selection storage are Phase 2 (the plan's own sequencing) — until then the revert is one honest step.
- **The render integration** (`rendering/render-engine.ts`): `RenderRequest.selectionMask` (or the wired provider) blends the three pixel stages — tone, retouch, privacy — by `out = original × (1 − M) + edited × M`. Filters still sample their full neighbourhood (the mask controls the final blend, not the sampling), the mask scales to each render's working resolution smoothly, and the preview cache key carries the selection revision so a selection change re-renders. Preview and export read the SAME provider — parity by construction.
- **Geometry honesty**: a committed crop/transform/resize INVALIDATES the selection loudly (a notice explains why) — a mask pinned to an old frame would silently misalign. The renderer additionally skips the blend when geometry precedes the pixel stages (defensive backstop).
- **The UI**: five tools under the Edit tab's Selection group; the right panel per tool (Auto-first defaults, numeric status, visible mode buttons — Shift/Alt are shortcuts only); the marching-ants overlay on a separate canvas (exact outlines for rectangle/ellipse, the honest bounds box + a faint mask tint for lasso/wand/brush, reduced-motion turns the march off); the pointer in DOCUMENT coordinates through the bitmap's box, so zoom/pan never shift a selection; Esc cancels a draft; the **status chip in the status bar in every tab** ("Selection · W×H · Invert · Clear") so an active selection can never surprise a forgotten operation.
- **The acceptance suite** (`scripts/test-selection.ts`, a new gate): the plan's §8 worked values — the four modes on feathered masks, the feather gradient (monotone, centre 255, boundary dimmed), wand tolerance/contiguity differences, the lasso fill + honest refusals, the brush's soft stamp, invert/all, bounds, hash stability, the 24 MP budget refusal, and the full path (rect → feather → invert → the background targeted).

## 3. The growing help system

`src/image-studio/help/grow.ts`: **every tool in the registry gets a help record** — hand-written ones stay (the five selection tools got full §6.3 records), and any tool WITHOUT one receives a record GROWN from its registry definition (summary = the description's first sentence, honest generated-record labelling, availability-aware). Add a tool; its Help Center entry, search presence and right-panel Help section exist the same day. The Help Center's Tools category now lists all sixteen tools automatically.

## 4. The owner's V1.16.04 fixes

1. **The blank right panel** — the phone peek-sheet's collapsed height (`h-[68px] overflow-hidden`) had no desktop reset, so the desktop panel collapsed to a 68px sliver and the column rendered as a blank box. Fixed: the peek is phone-only; the desktop panel is always the full-height column. Verified in the browser (the overview renders: doc info, open/save/new, quick actions).
2. **The "?" crash** ("This page couldn't load") — the Help Center's recommended-tutorials selector returned a FRESH array on every store read; zustand v5 treats that as a changed snapshot and React 19 trips into an infinite re-render (minified error #185) that crashes the page the moment help opens. Fixed: the preference is selected (a boolean), the array is built in `useMemo`. Reproduced on the shipped build, verified fixed on the release build.

## 5. The homepage changes (owner-directed)

- The "Start with the job, not the tool" section (the door cards) moved to sit directly above the catalogue ("All N tools").
- The four figures (Tools live / 0 Files ever uploaded / 0 Accounts needed / $0 Now and forever) are centre-aligned.

## 6. Release integrity

- Version trio bumped to **1.16.05** (package.json, version.ts, What's New leads with it, contracts pin it).
- The gates gained `test-selection` (37 gates total). The interface, help, master-plan, landing and contracts suites were updated for the new reality (the edit tab carries the selection tools; What's New leads with 1.16.05; the registry is sixteen tools; the contracts expect the catalogue + the studio-native selection set — the selection tools deliberately have NO site catalogue pages, they are workspace capabilities).
- The recycle between sessions duplicated every `(site)` page to `src/app/*` (17 junk dirs, deleted) and resurrected `public/test-photo.jpg`, `core/ai-provider.ts` and the eleven deleted standalone tool UIs — all re-deleted; the W1/W3 master-plan checks prove the deletions hold.

## 7. What is NOT in this release (the plan's own phasing)

- Saved/loadable selections (.fsproj storage) — Phase 2.
- Polygonal lasso, colour range, transparency selection, smooth/expand/contract/border — Phase 2.
- Assisted object selection, magnetic lasso, refine-edge workspace — Phase 3, on demand.
- Full document-history integration of selection commits (currently: one honest revert step + loud invalidation).
- Background plain-colour replace as a selection-scoped engine (the Background tab's engine has not shipped; the three Phase-1 integrations are tone, retouch, privacy — blur/privacy and colour/tone from the plan's list, plus the retouch brush).

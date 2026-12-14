# FreeSeak Handoff — V1.16.01 (the interface release: top tabs, left panel, right panel)

**Date:** 2026-12-13 · **Trigger:** the owner's interface specification (`Interface.docx`, "Interface Design Specification: Top Tabs, Left Panel and Right Panel"), then "complete all tasks in the Interface.docx … give me the final zip completed v1.16.01."

**This release implements the specification's interface: one workspace with five areas (top header, top tabs, left tool panel, central canvas, right settings panel) plus a bottom status bar, and the .fsproj project file. Switching a tab never creates a document, never reloads the photo and never discards an edit.** It sits on V1.16.0 (the reliability release: cancellable opens, jobs, the memory budget, honest Undo/Redo, validation, preview/export parity, the zoom/pan rebuild) and the V1.15.02 shell. The auto-effects, retouch and batch engines are still awaiting their panel rework — the tools phase (section 7).

## 1. The specification, area by area

| Area | What is in place | Code |
| --- | --- | --- |
| Top header | Open, Import (visible, honestly disabled — compositing is not built), New Document (blank canvas: presets, custom size, transparent/white, warns when it would replace unsaved work), Save Project, Save As; the centre shows name, output dimensions, zoom, an "Unsaved changes" project indicator (amber dot) beside the "not exported" indicator (blue dot); Undo, Redo (shared history — a pending slider counts), Before/After, Compare (split), Reset View, Help, Export | `workspace/studio-header.tsx`, `workspace/studio-dialogs.tsx` |
| Top tabs | The specification's ten areas (Home, Edit, Transform, Background, Retouch, Filters, Effects, Layers, Text & Graphics, Enhance) plus **Deliver** — the honest home of Compress, Convert, Favicon, Passport and Batch, which the ten have no group for. Icons + short labels, clear active state, always visible, horizontally scrollable when narrow | `registry/studio-tabs.ts`, `workspace/top-tabs.tsx` |
| Left panel | Header (area name, search, collapse); collapsible tool categories; the real tools from the registry grouped per tab; favourites (star toggles, remembered between sessions); recently used; **search across every tool of every tab** — finding "Brightness" on the Transform tab says it belongs to Edit and navigates there on click; on the Layers tab: the layer list (protected source entry, visibility/lock/rename/duplicate/reorder/delete) plus the document history | `workspace/left-panel.tsx`, `registry/tool-search.ts` |
| Central canvas | The v1.16.0 zoom (one width number, no upright stretch) and Hand-tool pan, plus the specification's view options: composition grid, document-pixel rulers that track the real displayed size, rule-of-thirds guides, transparency checkerboard toggle, full screen, and the **split comparison** — the original on the left of a draggable divider, the current document on the right | `workspace/canvas-area.tsx` |
| Right panel | A tool header (name, description, **Reset** — discards only the selected tool's uncommitted adjustments — and Close), then the tool's own controls (the eleven existing settings components, unchanged); or the **Home overview** (document facts, quick actions, suggestions read from the actual document, getting-started); or the **layer property sheet** (its real contents and the engine-supported operations; opacity/blend/masks named honestly as not supported yet); or the honest explanation for a planned tool | `workspace/right-panel.tsx`, `home-overview.tsx`, `layer-properties.tsx` |
| Status bar | Dimensions, zoom percentage, current tool, processing state, session memory, the "Uploaded to servers: 0 files" receipt | `workspace/status-bar.tsx` |

## 2. The project file (.fsproj) — Save Project, Save As, Open Project

A project file is one self-contained JSON document on the person's device: the source photo's bytes (data URL — reopening needs no upload) plus the complete layer stack and export settings — the non-destructive document in a file. Parsing is total (a damaged file refuses with a sentence); the layers are validated with the same whole-document validator the live commands use, folded into the freshly decoded document inside the ordinary cancellable open path, so every reliability guarantee holds (a layer that does not fit the photo refuses the restore, never half-applies). Saving folds the drafted adjustments the preview shows, exactly as an export does; the header's amber dot then means "everything you see is in a file you hold". Open Project lives on the Home overview.

## 3. Honesty rules the interface keeps

- **Nothing unavailable is presented as available.** The specification's tool groups whose engines are not built (all of Background, Filters, Effects, Text & Graphics, plus the not-yet members of the other tabs) are listed, searchable and clearly marked "planned" — clicking one explains the state and points at the working tools.
- **Import stays visible but disabled**, with its reason in the tooltip and screen-reader text: a document holds one source photo today; compositing arrives later.
- **The layer property sheet says what the engine does not support** (opacity, blend modes, masks, grouping, merge/flatten) instead of drawing dead sliders.
- **The studio's only browser storage is `workspace-prefs.ts`** — layout facts (panels, widths, favourites, recent tools, the last tab). The document, its history and every photo stay in-tab and unrecorded; the document store still persists nothing (asserted by the suites).

## 4. Reliability carried forward (the V1.16.0 axe finding, fixed)

The V1.16.0 audit caught, in one of five runs, the light theme's text painted on the dark theme (contrast 1.11:1) for ~450 ms on a 4×-slow CPU. Root cause: the reduced-motion rule's `transition-duration: 0.01ms` with the default `transition-property: all` *created* transitions on every element, and root elements styled before the theme class landed started a light-to-dark colour transition a starved main thread held at its start value. **Fixed in 1.16.01**: duration and delay are now `0s` — no transition starts at all (probes: 0 of 16 loads with the fix, 8 of 16 without; nothing on the site listens to `transitionend`). The browser audit also hardened: the wordmark exception is adjudicated **per node** (any other contrast node fails the gate), and axe now measures the **settled** page (it waits for animations and transitions to stop, capped).

## 5. How to verify

```
cd FreeSeak-V1.16.01 && npm ci
export PLAYWRIGHT_BROWSERS_PATH=<a folder holding Playwright revision 1259>
export AXE_PATH=<axe.min.js>
bash scripts/release-gates.sh            # logs + summary.txt in gate-logs/
```

The gate set now includes `test-studio-interface.ts` (86 checks over the specification: the tab registry, the search index, the planned-tools honesty, the five areas' sources, the .fsproj parse/adopt behaviour, the storage rule, the reduced-motion fix and the audit hardening) beside the 23 engine/store/platform suites, the parity suite, the production build + SEO preflight, the browser audit and the PSI smoke.

**A full gate run on this tree (2026-12-13): 33 gates, 0 failed, 1,933 checks passed.** The 24 bun suites hold 1,516 checks (reliability-tasks 338, studio-store 221, studio-interface 86, studio-landing 100, …); the parity suite 161; worker-edge 66; the PSI smoke 178; the audit regressions 12. tsc and eslint are clean, the production build and SEO preflight PASS (55 static pages, 50 content pages, 28 tool pages, 50 sitemap URLs), and the browser audit passes with the colour-contrast exception back to the decorative wordmark alone — the reduced-motion fix removed the mid-hydration nodes — with no horizontal overflow at any of the eight viewports and CLS worst 0.0000. Timing values move a little from run to run; quote the totals, not a single timing.

## 6. Known limitations

- One document at a time: New Document replaces the current one (with the warning), because the document model is single-document. Multi-document tabs are a platform change, not an interface one.
- The split comparison draws the original cover-fitted into the preview's box; when a crop changed the framing, the two sides are centred and comparable rather than pixel-aligned.
- Rulers measure the preview's displayed size (they are composition aids, not a measuring tool at sub-pixel zooms).
- The crop overlay hides while the split comparison is on (the divider owns the drag).
- The three old CHANGELOG rows (1.15.01–1.15.02) still contain a literal `|` inside their text, which renders as a table break in some Markdown viewers.

## 7. Not in this release — the tools phase (next)

The interface is the frame; the engines that fill it are the phase the owner named ("tools one by one"):

1. **Auto view for Enhance** — the auto-effects panel rework: Auto on by default, Advanced on click, every auto effect with a 0–100 strength slider, commit on release (the deferred STEP ONE 4.4).
2. **Batch panel** — the batch engine's UI: many files, the recipe, ZIP download, `FreeSeek.com` in every file name, batch-only options.
3. **Retouch panel rework** — brush settings the engine already supports (size, hardness, opacity, feathering, sampling), the serious clone improvements.
4. **Background / Filters / Effects / Text & Graphics engines** — the planned tools the interface already lists and navigates.
5. Tiled rendering (STEP ONE 3.5), the worker pool (2.6), `queued`/`cancelling` job states (2.2), real-device memory testing (3.4).

## 8. Tree notes

- New files: `registry/studio-tabs.ts`, `registry/tool-search.ts`, `document/project-file.ts`, `workspace/{top-tabs,left-panel,right-panel,status-bar,home-overview,layer-properties,studio-dialogs,workspace-prefs}.tsx|ts`.
- Removed: `workspace/settings-panel.tsx` and `workspace/tool-navigation.tsx` (replaced by the left/right panels and the tab strip).
- The eleven settings components in `workspace/tools/` are untouched — the right panel hosts them.
- `selectTool` now also records the recently-used list and moves the active tab with the selection (the search-navigation rule); the store gained `activeTab`, `viewOptions`, `splitPct`, panel widths, `resetView`, `resetWorkspaceLayout`, `resetToolDraft`, the three dialog flags, `saveProjectFile`/`openProjectFile` and the project-dirty markers. `openFile` gained an optional `adopt` hook used only by the project restore.

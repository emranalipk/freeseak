# HANDOFF — FreeSeak V1.16.14 (Master Update V2: Parts 1-3, 22 Dec 2026)

Base: V1.16.13. NOT DEPLOYED — owner review first.

## DONE AND VERIFIED
- **Part 1 (all acceptance passed — 21/21, `part1-final-21612.log` / accept-shots):**
  - Crop really crops: root cause = the shared render engine's cropStage drew
    the image centre at +offset instead of −offset, so every off-centre
    selection cut the MIRRORED region ("it centres instead of cropping").
    Fixed once in `render-plan.ts` (`cropPlacement`) + `render-engine.ts`;
    pixel-exact evidence: top-right quadrant of a marked 2000x1500 photo
    exports as exactly that quadrant (1000x750 blue). Off-centre, 1:1 in a
    corner, rotate+crop, straighten+crop, undo, re-crop all verified. New
    Position X/Y fields; the 300-case crop-straighten suite plus new
    placement-contract tests stay green.
  - Image session: Close (x) / Open-new in the tool bar of every tool; the
    image belongs to the tool that opened it — navigating to another tool
    starts clean unless the labelled hand-off is used; drafts are cleared on
    close and can never resurrect (`openedByToolId` in the store).
  - Batch: filmstrip of all opened images (count, click, Prev/Next, ← / →),
    the stage previews the SELECTED image with the recipe applied (real
    encode → real KB), per-image status, add/remove/clear, ZIP = remaining.
- **Part 2 (all acceptance passed — 15/15):**
  - Enhance: the shared advanced engine surfaced — Shadows/Highlights,
    White-balance eyedropper (5x5 sample, honest refusal of bad samples),
    8-range colour mixer, split toning, vignette + grain (with a new grain
    size), three look presets whose values land VISIBLY in the sliders,
    local touch-up brush (the retouch engine, one brush two surfaces).
  - Retouch: Heal (diffusion + ring texture fill — no AI), Brighten/Darken,
    Saturate, Pixelate (block size slider, baked into export), Red-eye,
    Skin soften. Engine unit tests for each.
  - Enlarge 1.5/2/3/4x: new Lanczos-3 separable resampler in the worker,
    unsharp radius matched to the factor, exact dims (1000x750 → 2000x1500
    verified) and measurably more edge definition than a plain stretch,
    memory guard intact, honest copy ("cannot invent detail").
  - CRITICAL FIX found by the Part 2 evidence: opening a photo WIPED the
    armed brush/redaction mode (idleUi reset the interaction) — brush
    strokes and privacy regions silently never landed. The interaction now
    survives the open; privacy and retouch re-verified with pixel checks
    (region stddev 23.4 → 8.9, outside untouched).
- **Part 3 (implemented):** Undo/Redo in the top bar (history is
  instruction/snapshot-based — cap 100 with an 8 MiB bytes budget, oldest
  dropped; Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y), panel corner Reset/Close removed,
  Download pinned inside the panel, Help in the tool bar, APPLY wording
  everywhere, developer language scrubbed from all panels, Save-as-export-
  setting removed, "Open this image in…" (edits travel via a no-download
  render; Batch excluded; plain navigation still starts clean), Selection in
  the canvas toolbar (rectangle/ellipse/lasso through the shared selection
  engine — marching ants, Esc deselects; the wand stays retired per owner),
  Before/After opens by default (except Batch/Converter), Converter reworked
  (in→out format welcome, many images, fixed quality, per-file status,
  single-image direct download, multi-image ZIP, no quality slider, no
  preview), Favicon true-size 16/32/48 previews + browser-tab mockup +
  labelled enlarged view.

## KNOWN FOLLOW-UP (honest)
- The Part 3 UI moved the probes' targets (Download → panel-download,
  Apply → APPLY). The pre-Part-3 probe evidence for Parts 1-2 stands
  (21/21 and 15/15 saved in the evidence bundle); re-running the two
  probes against the Part 3 UI is the immediate next step — the probe
  files are `scripts/v11614-part1-acceptance.mjs` and
  `scripts/v11614-part2-acceptance.mjs`, updated for the new targets.
- Compress live quality preview (3.5) and the Resize true-relative-size
  Before/After stage (owner amendment 4) are NOT yet implemented; the
  compress panel keeps its live size estimate + the exact-KB search at
  export. Converter rework and favicon true-size previews are done.

## FILES CHANGED (highlights)
rendering/render-plan.ts (+cropPlacement), rendering/render-engine.ts (the
sign fix), document/document-store.ts (session, openedByToolId, WB picker,
renderEditedToBlob, interaction survives open), tools/crop-settings.tsx
(X/Y + APPLY), tools/batch-{session,stage}.tsx (new), tools/batch-settings
(filmstrip), tools/enhance-advanced.tsx (new), tools/enhance-settings.tsx
(surface + APPLY), tools/retouch-engine.ts (saturate/pixelate/redeye),
tools/retouch-settings.tsx (all 11 brushes + APPLY), tools/convert-{session
,settings} (rework), tools/favicon-settings.tsx (true-size previews),
standalone/standalone-host.tsx (Undo/Redo/Help top bar, compare default,
session), right-panel.tsx (pinned Download, corner buttons out,
OpenInOtherTool), open-in-other-tool.tsx (new), canvas-overlay.tsx
(ellipse/lasso + WB pick), canvas-area.tsx (Select pill), compare-toggle
(Compare label), export/export-manager.ts (download flag), public/
enhance-worker.js (Lanczos-3 + radius), public/enhance-auto.js (grain size),
scripts/test-* (new contracts), probes v11614-part1/part2.

# Tool reuse inventory and migration plan (M4-B)

Status: approved scope, delivered 2026-12-10 · Classified at v1.8.0-M3 ·
Regenerated 2026-12-10 against the v1.9.0 tree
Companion documents: `platform-and-studio-boundary.md`, `tool-registration-and-routes.md` (M4-A)

This document classifies every module of the 11 PDF tools and the 6 image
tools as **engine code**, **interface code** or **mixed**, records its
imports, its use of browser-only interfaces and the tests that exist for
it, and gives a migration note per tool. It is the document from which a
later session plans PDF Studio or Image Studio — one at a time and with
its own approval. **M4-B moves no code.**

## 1. Method

The classification is produced from a scan of the source tree. The scan is
a real, rerunnable script that ships with the repository:

    python3 scripts/m4b_inventory.py

It writes `docs/architecture/inventory.json` — the JSON beside this
document — from the current tree. (The v1.8.0-M3 delivery referenced the
script and the JSON but shipped neither; v1.9.0 fixes exactly that. The
numbers below come from the regenerated run, and where a file changed
between M3 and v1.9.0 the updated figures are the ones shown.)

What the scan records: every file under `src/components/tools/` and every
`src/lib/` module, with its true line count, its `"use client"` marker,
its imports (the last path segment of every specifier — static, dynamic
`import()` and side-effect imports; `@/components/ui/*` primitives are
excluded as interface chrome) and its use of browser-only interfaces
(`document`, `window`, canvas 2D, `ImageData`, `Blob`/`File`,
`FileReader`, `Worker`, `URL.createObjectURL`, `localStorage`,
`requestAnimationFrame`, `navigator`, `fetch`). React/Next imports are
recorded per module to check the M4-A dependency rule (no engine module
imports React or Next.js — verified 0 problems on the delivered tree; the
one lib module that imports React, `file-handoff.ts`, is intake/interface
code, not engine). The script also fails loudly if a registry id does not
resolve to a component file.

Classification criteria (from the M4-A boundary):

- **Engine** — does the processing, holds no UI. No React/Next imports;
  browser interfaces it uses are the working surface (canvas, workers),
  not interface chrome.
- **Interface** — React components, dropzones, queues, panels, feedback.
- **Mixed** — a component that carries real processing logic inline that
  an engine module should own.

## 2. The shared engine layer already exists

The PDF family runs on a shared engine that is already UI-free and already
test-importable; the image family shares `image-utils.ts` the same way.
A Studio consumes these modules unchanged.

| Module | Where | Class | Lines | Browser interfaces | Notes |
| --- | --- | --- | --- | --- | --- |
| `pdf-utils.ts` | components/tools | Engine | 248 | Blob/File | save/zip/branding, page-range parsing core (imports image-utils for embeds) |
| `pdf-render.ts` | components/tools | Engine | 138 | document, Blob/File | pdf.js page → canvas, DPI caps |
| `pdf-editor-core.ts` | components/tools | Engine | 980 | document, canvas2d, Blob/File | text/shapes/whiteout burn, rotation-correct (test: `test-rotation-burn.ts`) |
| `pdf-fonts.ts` | components/tools | Engine | 100 | document, fetch | Noto/Jameel embedding for pdf-lib |
| `ocr-engine.ts` | components/tools | Engine | 156 | document | lazy Tesseract + pdf.js — scan-to-text rescue |
| `pdf-shared.tsx` | components/tools | **Interface** | 567 | window, Blob/File | dropzone, queues, page-range UI, file-handoff intake |
| `image-utils.ts` | components/tools | Engine | 643 | document, canvas2d, Blob/File, ImageData, URL.createObjectURL | canvas ops, EXIF, zip download, brandFilename |
| `enhance-image.ts` | lib | Engine | 389 | document, canvas2d, Blob/File, ImageData, Worker, URL.createObjectURL | enhance pipeline, test harness history |
| `public/enhance-worker.js` | public | Engine | — | Worker side | bilateral denoise → levels → clarity → upscale → sharpen |
| `image-drop.tsx` | components/tools | **Interface** | 95 | window, Blob/File | shared dropzone + file-handoff consumer |

The one structural defect the scan confirms: these engine modules live in
`src/components/tools/` even though they are not components. The migration
that matters is **location, not logic**: move engine modules to
`src/lib/engines/` (or equivalent) when Studio work begins, update the
imports, and keep the import-scan test green. No processing code changes.

## 3. Tool-by-tool migration notes

"Reusable unchanged" = the module keeps its behaviour as-is inside a
Studio shell. "Move out" = processing logic that should leave the
component. "Proof" = the sample file or test that shows behaviour is
unchanged after a migration.

### PDF tools (11)

| Tool | Component | Class | Reusable unchanged | Move out | Proof |
| --- | --- | --- | --- | --- | --- |
| Edit PDF | `pdf-editor.tsx` (2171 L) | Interface + engine glue | `pdf-editor-core.ts`, `pdf-render.ts`, `pdf-fonts.ts`, `ocr-engine.ts`, `pdf-shared.tsx` intake | component's selection/annotation state machine stays UI; the burn/save paths already live in `pdf-editor-core.ts` — the component's remaining inline canvas helpers move with it | `scripts/test-rotation-burn.ts` (24 render checks, vector + raster paths at 0/90/180/270°); sample: multi-page PDF with forms, a scanned page, an Urdu-text page |
| Merge PDF | `merge-pdf.tsx` (219 L) | Interface | `pdf-utils.ts` (copyPages/zip), `pdf-shared.tsx` queues | nothing — logic already in engine; per-file page ranges + interleave are engine-side | sample: 3 PDFs of mixed sizes, odd/even interleave, page-range subset |
| Split PDF | `split-pdf.tsx` (206 L) | Interface | `pdf-utils.ts` range parser, `pdf-shared.tsx` | nothing | sample: 12-page PDF, ranges `1-3,7`, extract-to-separate-files |
| Images to PDF | `images-to-pdf.tsx` (371 L) | Interface | `pdf-utils.ts` embed (no recompression), `image-utils.ts` EXIF | the EXIF-bake-on-embed path is engine-side already | sample: HEIC phone photo, mixed JPG/PNG batch, auto page size |
| PDF to Images | `pdf-to-images.tsx` (235 L) | Interface | `pdf-render.ts` DPI ladder, iOS canvas cap | nothing | sample: A4 + large-format page at 1×/2×/3×; rotated page |
| Organize Pages | `organize-pages.tsx` (398 L) | Interface | `pdf-render.ts` thumbnails, `pdf-utils.ts` | nothing | sample: 20-page doc, rotate+delete+reorder+undo |
| Add Page Numbers | `add-page-numbers.tsx` (333 L) | Interface | `pdf-utils.ts` stamping | nothing | sample: 52-page doc start=41 (the "41/52" case), cover skip, rotated pages |
| Watermark PDF | `watermark-pdf.tsx` (421 L) | Interface | `pdf-render.ts` preview, `pdf-fonts.ts` non-Latin fallback | nothing | sample: CJK watermark text, tiled + centred, preview-vs-burn match |
| Extract Text | `extract-pdf-text.tsx` (325 L) | Interface | `pdf-render.ts` text layer, `ocr-engine.ts` rescue | nothing | sample: native text PDF, scanned PDF (OCR path), encrypted PDF (honest rejection) |
| Edit Metadata | `edit-pdf-metadata.tsx` (277 L) | **Mixed** | `pdf-lib` direct use | **XMP scrub logic sits in the component** (catalog+object-graph removal) — extract to `pdf-utils.ts` when touched | sample: PDF with XMP packet — scrub, verify dates reset, producer stamp |
| Compress PDF | `compress-pdf.tsx` (400 L) | **Mixed** | `pdf-render.ts` rasterisation, DPI×quality search is engine-side in `pdf-render`/component split | **target-size search loop has component-side orchestration** — consolidate into the engine when touched | sample: 5 MB scan → 100 KB target (closest-possible honesty note), lossless mode never-worse fallback |

### Image tools (6)

| Tool | Component | Class | Reusable unchanged | Move out | Proof |
| --- | --- | --- | --- | --- | --- |
| Compress Image | `image-compressor.tsx` (742 L) | **Mixed** | `image-utils.ts` canvas/zip | **exact-KB quality search loop lives in the component** — extract to `image-utils.ts` (mirror of Compress PDF's target mode) | sample: photo → 200 KB target, batch zip, same-format passthrough |
| Resize Image | `image-resizer.tsx` (913 L) | **Mixed** | `image-utils.ts` | percentage/exact-size/fit maths + canvas-cap warning sit inline — extract alongside Compress | sample: exact 1080×1080 centre crop, upscale-below-512 honesty path |
| Enhance Image | `enhance-image/enhance-tool.tsx` (768 L) + `compare-slider.tsx` | Interface | `lib/enhance-image.ts` + `public/enhance-worker.js` (the whole pipeline is already a Worker engine), `image-drop.tsx` intake | nothing — this is the best-separated tool; Auto-tune analysis is engine-side | 11-point engine harness history (v0.6.0); sample: blurry photo Auto-tune, 25 MP guard, JPEG matte |
| Convert Image | `convert-image.tsx` (513 L) | Interface | `image-utils.ts` encode, AVIF runtime probe | nothing | sample: PNG→JPG white matte, animated-GIF warning, Safari WebP fallback |
| Crop & Rotate | `crop-image.tsx` (657 L) | **Mixed** | `image-utils.ts` export | crop-box/straighten geometry is inline in the component (the property test re-implements it rather than importing it) — extract so the test imports the real code | `scripts/test-crop-straighten.ts` (300-case property test); sample: ±15° straighten, aspect presets, 16 MP cap |
| Favicon Generator | `favicon-generator.tsx` (547 L) | **Mixed** | `image-utils.ts` resize/zip | **byte-level ICO builder + maskable-icon flattening live in the component** — extract to `lib/` (they are pure functions over canvas exports) | sample: 15-file pack byte-compare (favicon.ico multi-size, maskable, manifest fields) |

### Shared intake / hand-off

`image-drop.tsx` + `pdf-shared.tsx` intake + `lib/file-handoff.ts` (the
homepage file router hands a file to a tool without uploading it) are
Interface by class and are exactly what a Studio reuses as its front door.

## 4. Migration order (when a Studio session begins, not now)

1. **Move, don't rewrite**: relocate the engine modules of §2 to
   `src/lib/engines/…`, update imports, run lint + import scan + the three
   engine tests (`test-rotation-burn`, `test-crop-straighten`,
   `test-registry-v100` stays for the estimator). Zero behaviour change.
2. **Extract the mixed logic** in this order (risk ascending):
   Favicon ICO builder → Edit-Metadata XMP scrub → Crop geometry (turn the
   property test into an import of the real code) → Compress-Image quality
   search → Compress-PDF target orchestration → Resize maths.
3. **Then** build the Studio shell against the global design system
   (M1 tokens/components), mounting the engines behind the boundary
   documented in M4-A. Registration stays catalogue-only (M4-A §routes):
   the Studio keeps the category page's address and canonical.

Every step above is a separate, separately-approved change. Nothing in
this document authorises moving or rewriting code by itself.

## 5. Verified facts this inventory rests on

- Import scan on the delivered tree (regenerable:
  `python3 scripts/m4b_inventory.py`): the foundation imports no tool
  component; no engine module imports React or Next.js — 0 problems.
- The repo carries EIGHT test scripts, in three categories (v1.9.1: the
  v1.9.0 text counted six, and mixed the categories):

  *Engine/functionality tests* — they import the real processing modules
  and prove behaviour, not routing:
    - `test-rotation-burn.ts` — imports the real `pdf-editor-core.ts`
      (24 render checks, vector + raster paths at 0/90/180/270°);
    - `test-crop-straighten.ts` — 300-case property test of the crop/
      straighten geometry;
    - `test-qr-payloads.ts` — QR payload builders, classification,
      contrast and the design-link codec (fragment round-trips, legacy
      `?d=` restore, the strip snippet);
    - `test-qr-animation.ts` — the GIF/APNG encoder round-trips;
    - `test-registry-v100.ts` — imports the real `punjab-registry-engine.ts`;
    - `test-camera-session.ts` — v1.9.1: drives the real camera-startup
      sequence (`src/lib/camera-session.ts`) with mocked media devices and
      a mocked video element (bounded waits, single playback retry, stream
      cleanup, cancellation; 63 checks).

  *Homepage-region decision tests* — routing policy, not engines:
    - `test-worker-region.ts` — the pure `pickHomeVariant()` decision
      (crawler-first precedence, human override/cookie ladder, country
      fallbacks; v1.9.1 order, 49 checks).

  *Worker edge integration tests* — the real worker `fetch` against the
  built output; requires a build first (reads `./out`):
    - `test-worker-edge.ts` — canonical-host redirects, staging noindex
      with no variant bypass, crawler integration, homepage cache
      isolation, failure fallbacks (v1.9.1).
- The 23-route registry maps every tool id to exactly one component
  (`tool-registry.tsx`); the scan resolves all 23 and fails loudly if one
  goes missing.
- No Audio Studio exists in the current source; the master plan's Audio
  scope is a future Studio to be registered through the M4-A model when
  its own approved instructions arrive. No placeholder is created for it
  (decision 4 of M0).

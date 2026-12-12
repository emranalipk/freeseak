# FreeSeak Handoff — V1.15.01 (the combined Studio-platform release)

**Date:** 2026-12-12 · **Directive:** the owner's GO message — "Build V1.15 Studio Shell + V1.16 Enhance upgrade (curves/histogram/levels) + V1.17 Retouch+Select + V1.18 Privacy family (moat!) + V1.19 Social presets+Passport + V1.20 Bulk+Batch. All together as V1.15.01 … Audit the complete build and fix your own found errors or missings before delivering me final zip."

**Shipped as ONE release, exactly as ordered.** The V1.16–V1.20 "waves" are implementation phases, not separate versions — the version trio is **1.15.01** everywhere.

## 1. The Studios-as-entities decision, implemented

- **`/image-tools` is now the Image Studio entity page** at the unchanged address (decision R5 — URLs never change). New layout per the owner's placement rule: **compact crawlable content ABOVE the full-viewport app; nothing crawlable below the tool; nothing hidden.** The block carries the breadcrumb, the keyword H1 ("The Online Photo Editor Without Uploading"), a three-sentence introduction, **eleven capability chips** (real links to each tool's page), the privacy promise and three guide links. The workspace shell stretches to fill the rest of the viewport (`flex-1`); no FAQ wall, no closing sections follow it. Verified in screenshots (light, dark, mobile 375px).
- The `<title>` now leads with the money keyword: "Online Photo Editor Without Uploading — FreeSeak".
- The shared category template is the pure shell again for pdf/calc/prod; the studio branch is deleted from it (Rule 1).
- Standalone tool pages remain the long-tail SEO surfaces — the chips link to them, ToolPage renders the catalogue's intro/how-to/FAQ + WebApplication JSON-LD as before.

## 2. Core completion (the "80% → 100%" directive) — `src/image-studio/core/`

| Service | File | Contract |
| --- | --- | --- |
| **Studio Bridge** | `bridge.tsx` | The typed React seam between the studio surface and the core services; one provider per workspace mount, session storage disposed with it. UI consumes services only through `useStudioCore()`. |
| **Job service** | `jobs.ts` | One progress vocabulary (create/step/setTotal/note/complete/fail/cancel) + subscribers; used by batch; unit-tested lifecycle incl. cancel-after-step and subscriber hygiene. |
| **Settings service** | `settings.ts` | Versioned localStorage preferences (schema v1): default format/quality, close-confirmation, panel behaviour. Corrupt storage → defaults; future schema → defaults; out-of-range → defaults. Nothing about FILES is persisted (Rule 5). |
| **Storage service** | `storage.ts` | Session-scoped blob registry for everything the studio PRODUCES (batch outputs, sheets). 256 MB honest budget with refusal + handler, byte accounting, cleared on document close and unmount. No localStorage/IndexedDB — tab memory only. |
| **Capability service** | `capability.ts` | The single "can this browser do X" map (FaceDetector, OffscreenCanvas, File System Access) with injected-globals detection so tests simulate browsers. |
| **AI seam** | `ai-provider.ts` | **Built and shipped OFF, exactly as the owner ordered** ("make it the way we can include AI for our studios — for future"). Typed `StudioAiProvider` contract (ops declared, processing location declared — cloud providers must say so), `registerAiProvider` **fails loudly while the gate is closed**, `ai.released === false` in the capability map. **No shipped surface imports `getAiProvider()`** — the platform suite pins both halves. Flipping AI on later = the gate line + a registered provider + a surface; zero rework. |

**The audit fix (found during core completion):** v1.14.0 appended draft layers at the END of the layer list — a draft Enhance with no committed Enhance layer evaluated **after** Resize, a rank violation the renderer honoured. `documentWithDrafts` now inserts every draft at its rank position (the same `insertionIndex` semantics the committed commands apply). Pinned by `test-studio-core.ts`.

## 3. The five waves (tools, engines, layers)

Evaluation order is now: **transform(0) → crop(1) → tone(2) → enhance(3) → retouch(4) → privacy(5) → resize(6)** — redaction always evaluates after appearance, so a blurred face can never be sharpened back by a later layer, and the export bakes exactly those pixels.

**V1.16 — Tone (`tone-image`, layer `tone`, rank 2).** `src/lib/tone-engine.ts`: levels LUTs (black/white/gamma/output range), **monotone-cubic curve LUTs** (Fritsch–Carlson tangents — the curve can never invert), master+per-channel composition, live histogram, luma-percentile auto-levels with a degenerate-range guard. Studio Tone panel: live histogram of the current preview, Levels/Curves modes, RGB channel tabs, a shared CurveEditor (click-add, drag-move, double-click-remove). Standalone **Curves & Levels** tool on its own page.

**V1.17 — Retouch + Select (`retouch-image`, layer `retouch`, rank 4).** `src/lib/retouch-engine.ts`: deterministic stroke replay (each stroke reads a pre-stroke snapshot — clone never feeds back, blur never compounds), soft round masks along the path, **blur / sharpen / desaturate / clone**, marquee clipping, normalized coordinates. Studio panel + **canvas brush overlay** (placeholder polyline while dragging; the real engine renders the effect on release) + the **Select-area marquee** (UI-state selection that scopes strokes). Standalone **Retouch Photo** tool.

**V1.18 — Privacy family, the moat (`privacy-guard`, layer `privacy`, rank 5).** `src/lib/privacy-engine.ts` (blur / pixelate / blackout regions — pixel-level redaction) + `src/lib/metadata-inspector.ts` (a real JPEG APP1/EXIF + TIFF IFD parser and PNG chunk reader — GPS presence, camera make/model, dates, software — **running locally on the file's bytes**). Studio panel: live metadata report, on-device FaceDetector face suggestions when the browser offers the API, drag-to-redact with live preview. Standalone **Privacy Guard** page. The export story is architecture, not an option: every FreeSeak export re-encodes from pixels, so EXIF/GPS/thumbnails do not survive — stated in the UI, verified by the parser tests.

**V1.19 — Social presets + Passport.** `engines/social-presets.ts` (17 platform-native presets: Instagram, X, YouTube, Facebook, LinkedIn, Pinterest, WhatsApp) wired into the studio Resize panel through the resize engine's reserved `preset` mode (exact size, centred cover-crop). `engines/passport-engine.ts`: the official spec catalogue (US 2×2 in + 600×600 digital, UK/Schengen/India 35×45, Canada 50×70, Australia, China) at 300 DPI, the **4 × 6 portrait print-sheet layout** (2 mm margins/gaps, cut guides), the centred default crop frame with pan sliders. Studio Passport panel + standalone **Passport Photo Maker** page.

**V1.20 — Bulk + Batch (`batch-image`).** `engines/batch-engine.ts`: recipe validation (format, quality range, enlarge guard), per-file planning (out name, target dims via the shared resize engine, keep-fallback to PNG with honest notes), result rollup. The studio Batch panel: multi-file intake, recipe controls, **real JobService progress with cancel**, per-file result table, session-storage accounting, **one zip download**. Standalone **Batch Image Tools** page.

## 4. Catalogue + SEO (Rule 4, shipped in parallel)

- **Five new catalogue entries** with researched `seoTitle`, `short`, keyword strings, intro, 4-step how-to and 4-question FAQ each → 28 tools total (11 image).
- **Five OG cards** (1200×630, house style — `scripts/make_og_v11501.py` → `public/og/`).
- **Two new guides**: `/guides/online-photo-editor-without-upload` (the Studio's money keyword) and `/guides/remove-photo-metadata-online` (the moat's keyword), both interlinked from the Studio block, guides index, sitemap (50 URLs) and ROUTE_DATES (every new URL dated 2026-12-12).
- Counts synced everywhere: README (28 tools, 50 sitemap URLs), about page, site FAQ (computed from `TOOLS.length`), `docs/architecture/platform-and-studio-boundary.md` + `tool-reuse-inventory.md`.
- The SEO-preflight count guards all pass in both modes.

## 5. Verification battery (exact results)

| Check | Result |
| --- | --- |
| **21 `scripts/test-*.ts` suites** | **ALL PASS** — six new: `test-tone-engine.ts`, `test-retouch-engine.ts`, `test-privacy-engine.ts` (incl. a hand-built EXIF/TIFF byte payload), `test-social-passport.ts`, `test-batch-engine.ts`, `test-studio-core.ts` (services, the AI gate refusing a closed registration, the draft rank-insertion fix) |
| Contracts + landing suites | Updated to pin the **eleven-tool agreements** (catalogue ↔ contracts ↔ workspace registry ↔ settings host, both directions), the rank map 0–6, and the NEW SEO placement (crawlable ABOVE, nothing below) |
| `npm run lint` | **clean** (0 errors, 0 warnings) |
| `npm run build` preview | exit 0 → preflight **PASS (preview)** |
| `SITE_MODE=production npm run build` | exit 0 → preflight **PASS (production)** — 50 URLs, 28 tool pages, every JSON-LD parses, camera=`(self)`, zero noindex on content pages |
| `node scripts/release-sync.mjs` | **7/7 ✓ (release 1.15.01)** |
| `bun scripts/test-worker-edge.ts` | **66 checks PASS** (post-production-build, as CI runs it) |
| `node scripts/color-audit.mjs` | exit 0 |
| `node scripts/contrast-audit.mjs` | **PASS** — 0 failing of 69 M0 pairs + 0 of 18 component pairs |
| `node scripts/browser-audit.mjs` | **exit 0 PASS** — perf (mobile CLS 0.0000), theme matrix + no-flash OK, reduced-motion 0, axe clean except the documented decorative-wordmark exception, responsive sweep **no overflow at 320→1440px across 11 pages** |
| `node scripts/psi-smoke.mjs` | **ALL CHECKS PASSED** (console clean, no failed requests, labels, headings, QR + Age interactives) |
| Visual evidence | `screenshots-v1.15.01/` — Studio intake light / dark / mobile 375px, Privacy Guard tool page |

## 6. Self-found errors and missings — fixed during the audit (as ordered)

1. **Draft rank violation (v1.14.0 latent bug):** drafts appended out of rank order — fixed + suite-pinned (§2).
2. **Unlabelled file input on the Studio page** — caught by `psi-smoke` on `/image-tools`; the shared dropzone's `<input type="file">` now carries `aria-label="Image file picker"`.
3. **Stale category counts** in `platform-and-studio-boundary.md` ("six image tools", across a line break) — caught by the production preflight; now honest (eleven).
4. **Batch engine's format→extension map** was keyed by MIME and silently produced `undefined` extensions — caught by the new engine suite before it ever shipped.
5. **Degenerate auto-levels** on flat images (0-span range would go flat) — guard added, suite-pinned.
6. **Passport print-sheet orientation** — the first layout maths used a landscape 6×4 sheet; corrected to portrait 4×6 with printer-safe 2 mm margins, suite-pinned.
7. **Browser-audit measurement artifact:** the upgraded headless chromium (1259) can schedule the first rAF while the parser is still inside `<head>` — a frame that cannot be presented. The capture now treats pre-parse rAFs as non-paint frames (DOMContentLoaded backstop); a real flash still hard-fails. Documented in the script header.
8. `tsconfig.tsbuildinfo` and build caches are excluded from the delivery zip (build artifacts, not source).

## 7. Honest status classification

- **Implemented and verified:** everything in the battery table; the tone/retouch/privacy engines (bun-tested on pixel buffers with variance probes, crafted EXIF byte payloads and determinism checks); the batch planner; the passport sheet maths; the core services' contracts; the entity-page layout (four screenshots); both-mode SEO gates.
- **Implemented but not independently verified by a human editing session:** the full end-to-end flow (drop photo → tone curve drag → retouch stroke → privacy redaction → export) runs through code paths each unit-verified separately; the interactive brush/region overlays reuse the crop overlay's proven pointer contract, but a human drag-test on a real phone is still worthwhile before public deploy.
- **Intentionally not released (marked, not faked):** **AI** — the seam is built, typed and gated (`ai.released === false`; no surface can reach it). Metadata *preservation* on export remains impossible by architecture (the honest note stands). Face detection is a suggestion only where the browser offers FaceDetector — never a claim.
- **Deferred:** the other five Studios (Design/Document/Spreadsheet/Archive/eBook/Developer) — the entity-page pattern (`studio-page.tsx` + core services) is the template they grow from; document persistence remains out of scope by the privacy design.

## 8. Delivery

- `FreeSeak-V1.15.01.zip` — the complete project minus `node_modules/`, `.next/`, `out/`. Drag-and-drop the folder contents into the GitHub repo (Rule 2). **DELETE list: none** — no source file was removed in this release (the studio branch inside `category-page.tsx` was retired by rewriting that file, not by deletion).
- After upload: GitHub Actions runs lint + build + preflight + the 21 suites; Cloudflare's Workers build re-runs the preflight gate.
- Known-benign notes: `version 1.15.01` is not strict semver (leading zero in the patch) — npm/bun accept it (verified by install + full build in this sandbox) and the version trio checker matches it literally; it is the owner's chosen release name. Revert to `1.15.1` everywhere if a tool ever rejects it.

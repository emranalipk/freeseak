# FreeSeak Handoff — V1.16.0 (the reliability release: the six STEP ONE tasks)

**Date:** 2026-12-13 · **Trigger:** the owner's reliability plan (`STEP ONE.docx`, six tasks: "check it … tell me what we have done already and what we need to do … implement those that are left … and then we will start working on tools one by one"), then "complete the remaining ones … and give me complete zip."

**This release meets the completion conditions of all six STEP ONE tasks and ships the zoom/pan rebuild; one sub-requirement of task 4 (commit on slider release, 4.4) waits for the panels in the tools phase (section 7).** It sits on the V1.15.02 shell (full-screen app frame, SEO article below it) and the V1.15.01 Studio platform. The auto-effects, retouch and batch engines are complete in the tree, but **their Studio panels are not rewired yet** — that is the next phase (section 7). Nothing in 1.16.0 adds a new control to the Enhance, Retouch or Batch panel.

## 1. The six tasks — where each lives

| # | Plan task | What is in place | Code | Tests |
| --- | --- | --- | --- | --- |
| 1 | Asset replacement and cleanup | Every open is a cancellable decode job; the newest open owns the slot; a failed or cancelled open leaves the current document untouched; assets are released under a lease (a render or export keeps its pixels alive until it stops); double release is harmless; object URLs revoked once | `src/image-studio/assets/asset-manager.ts`, `src/lib/cancel.ts`, `src/lib/image-size.ts` | `test-reliability-tasks.ts` (250 replacements hold one photo's pixels), `test-studio-store.ts` (lifecycle 1–9) |
| 2 | Cancellable render jobs | Every job carries a type and a policy (`live-preview`, `thumbnail`, `full-export`, `batch`, `decode`, `untagged`); each cancellation cause names the policies it may stop; a frame paints only while its job runs and the document id, revision, drafts and compare view are unchanged; a cancelled export commits nothing even if its last encode finished | `src/image-studio/core/jobs.ts`, `src/image-studio/document/live-render.ts` | reliability suite (policy table, export survives every implicit cause), store suite (stale-frame guards, export lease through a close) |
| 3 | Memory and pixel budget | A seven-class ledger books every buffer before it is allocated; device-aware limits (384 MiB default, 128 MiB floor, 1024 MiB cap, a session budget on top); refused previews walk the ladder 1400 → 1000 → 700 → 480; the export cap is 16,777,216 pixels (16.7 MP) scaled to the device budget; honest messages in the plan's own words | `src/image-studio/core/memory-budget.ts`, `rendering/render-engine.ts` | reliability suite (ledger, limits, ladder, export cap, messages), store suite (ladder walk, plan's message) |
| 4 | Undo/redo and dirty state | Three separate facts: `dirty` (differs from the opened checkpoint), `unexported` (not in any file yet, tracked with `exportedRevision`), `draftsPending` (shown on screen, not applied); Undo takes un-applied adjustments first, then the applied history; Redo mirrors it; Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y; history holds up to 100 parameter-only snapshots (no pixels) | `document/document-store.ts`, `document/drafts.ts` | store suite (dirty, drafts, undo/redo order, history cap and labels) |
| 5 | Document and layer validation | `validate.ts` returns issues with their path instead of throwing on malformed input; every command result passes a transactional gate (a refused, throwing, non-advancing or foreign result changes nothing); rank order, single-instance, unique ids, finite numbers and crop bounds are enforced at the gate; an unknown layer type or an un-upgradable schema is refused honestly | `document/validate.ts`, `document/commands.ts`, `registry/layer-registry.ts` | reliability suite (validators, gate, migration), store suite (refusals leave the document untouched) |
| 6 | Preview/export consistency | A browser suite drives the real Studio code (decoder, commands, render engine, enhance worker, exporter) in headless Chromium on sixteen image families — 161 checks | `scripts/test-render-parity.mjs`, `scripts/parity/entry.ts` | the parity gate |

**The parity suite found and fixed a real export defect.** The export pass throttled every stage to the final picture's longest edge, so a flip or turn followed by a crop exported smaller than the document said: a 400 × 600 photo turned and cropped to 200 × 300 came out as 100 × 150, and a 1600 × 1200 photo flipped with a square crop came out as 900 × 900 instead of 1200 × 1200. A resize after a turn also upscaled a throttled intermediate. Now every stage works at no less than what the later stages need (`stageNeeds` / `largestExportStage` in `render-engine.ts`), the pixel cap applies to the largest stage, and the export never works below the preview rung.

## 2. Zoom and pan (the owner's zoom-stretch report)

The picture is sized by one number: at a percent zoom its width is set and its height follows the bitmap's own aspect ratio, so nothing can stretch it upright. A Hand tool (toolbar button, or Space held) drags the picture; Ctrl/⌘ + wheel zooms around the cursor and the plain wheel pans a zoomed picture. The zoom ladder is 10 → 25 → 50 → 75 → 100 → 150 → 200 → 300 → 400 %; Ctrl+0 fits, Ctrl+1 is 100 %. The stage no longer steals drags from the crop box or the retouch brushes. A zoomed view asks for a sharper frame: edge 2100 from 150 % and edge 2800 from 300 %.

## 3. Decisions to know

- **The export renders what is on screen** — committed layers plus drafted adjustments. Earlier a visible slider change was missing from the downloaded file. A crop rectangle that was not applied stays an overlay and keeps the document "unexported".
- **Exporting never marks the project saved.** `dirty` and `unexported` are independent facts.
- **The export edge is never below the preview rung** (1400 px), whatever the pass scale.
- **Retouch strokes and privacy regions use 0–1 frame coordinates; crops use document coordinates.** That is the coordinate convention the plan asked to be stated.
- Job statuses are the JobService's own four (`running`, `done`, `failed`, `cancelled`); jobs start immediately, one render per lane. The plan's `queued` and `cancelling` states were not added.
- Brand in every file name: `-freeseak` before the extension (`holiday-edited-freeseak.jpg`); an edited picture also says `-edited` / `-cropped` / `-rotated`.

## 4. Documented preview/export differences

These are the differences the parity suite measures and pins. Everything else is pixel-identical between preview and export at the same working resolution.

| # | Situation | Preview | Export | Pinned by |
| --- | --- | --- | --- | --- |
| 1 | Source beyond the 1400 px rung (H: 1600 × 1000 single-pixel grating) | 1400 × 875 at scale 0.875, softens detail finer than its working resolution (neighbour roughness 59.48) | full size, full contrast (255) | H1–H4 |
| 2 | Enhance step on a big preview (O) | held to the interactive 1.6 MP budget (1265², scale 0.9731) | full 1300 × 1300 | O1–O4 |
| 3 | Output larger than the rung (P: 1500 × 1000) | 1400 × 933 at scale 0.9333 | full 1500 × 1000 | P1–P4 |
| 4 | A transform before a crop (N6) | works at the transform's rung scale (0.875, 1050²) and says so | full size | N6, N7 |
| 5 | JPEG re-encoding | — | lossy: mean difference ≤ 3 levels, 8 × 8 block means ≤ 12 | A10, D8, G6, J5 |
| 6 | ICC in saved JPEGs | — | Chrome writes its own sRGB profile (456 bytes); the source profile is never copied along; PNG is untagged | M3, M5 |
| 7 | Colour management | browser-dependent | same; the suite skips honestly when the browser does not manage colour (it ran here) | M1–M8 |

## 5. How to verify — the gates

```
cd FreeSeak-V1.16.0 && npm ci
export PLAYWRIGHT_BROWSERS_PATH=<a folder holding Playwright revision 1259>
bash scripts/release-gates.sh            # logs + summary.txt in gate-logs/
```

- **Browsers:** Playwright 1.66.0 needs Chromium revision 1259. In this sandbox it lives in `/home/z/my-project/work/pw-browsers` — the parity suite, the browser audit and the PSI smoke cannot run without `PLAYWRIGHT_BROWSERS_PATH` pointing at it (`npx playwright install chromium` installs it elsewhere).
- **axe-core** for the browser audit comes from `AXE_PATH` (default `../axe.min.js`, outside the archive).
- `release-gates.sh` runs, in order: `tsc --noEmit`, `eslint .`, the audit regressions, every `scripts/test-*.ts` except worker-edge, the parity suite, `SITE_MODE=production npm run build`, `test-worker-edge.ts` (reads `out/`, so it must follow the build), `browser-audit.mjs`, `psi-smoke.mjs`, `release-sync.mjs`. It exits 0 only when every gate exits 0.

**A full gate run on this tree (2026-12-13, after the last code change): 32 gates, 0 failed, 1,841 checks passed.** The figures in the table below are that run's. Repeat runs on the same code gave the same 32 / 0 / 1,841; the timing values move a little from run to run, so quote the totals and not a single timing value (the audit report tabulates every run).

| Gate | Result |
| --- | --- |
| `tsc --noEmit` / `eslint .` | clean (exit 0, no output) |
| audit regressions (`node --test`) | 12 / 12 |
| 23 bun suites | 1,424 checks — reliability-tasks 338, studio-store 221, studio-landing 94, auto-engine 93, qr-payloads 84, camera-session 63, image-document 50, worker-region 49, studio-engines 47, registry 41, studio-core 41, retouch 36, history 32, studio-contracts 31, image-pipeline 27, social-passport 26, qr-animation 24, rotation-burn 24, tone-engine 23, privacy 23, crop-straighten 22, batch 21, enhance-geometry 14 |
| `test-render-parity` | 161 passed, 0 failed, 0 skipped |
| production build + SEO preflight | PASS — 55 static pages, 50 content pages, 28 tool pages, 50 sitemap URLs |
| `test-worker-edge` | 66 checks |
| browser audit | PASS — mobile throttled CLS 0.0000, LCP median 3932 ms under Slow-4G + 4 × CPU (lab) and 160 ms at 4 × CPU only; desktop CLS 0.0000, LCP median 208 ms; theme matrix complete; reduced-motion 0 running animations; no overflow at 320–1440 px on 11 pages; axe: the same adjudicated flags as V1.15.02 (color-contrast serious × 1 — the documented decorative-wordmark exception — landmark-one-main × 2, region × 30) |
| PSI smoke | 178 checks, ALL CHECKS PASSED |
| release-sync | 7 / 7 (release 1.16.0) |

## 6. Known limitations

- The passport crop frame works in source-pixel space: it ignores an earlier crop or straighten.
- The favicon generator stretches non-square results.
- The batch panel leaks one decoded bitmap when an encode fails.
- Zoomed-in sharpness is limited by the preview resolution (2100 / 2800 px edges).
- No tiled rendering and no worker pool: very large sources are handled by the budget, the preview ladder and export scaling, not by tiling. Canvas encoding (`toBlob`) cannot be interrupted — its result is discarded instead.
- Colour management depends on the browser.
- Three old CHANGELOG rows (1.4.0, 1.1.0, 1.0.3) contain a literal pipe inside their text and render with extra columns. Untouched.

## 7. Not in this release — the tools phase (next)

The engines are built and tested (`public/enhance-auto.js` — seven effects at 0–100: light, contrast, color, vibrance, dehaze, sharpness, denoise, plus looks; the rewritten retouch engine; the batch engine). The panels are next, one tool at a time:

1. **Enhance panel** — Auto view by default, Advanced on click, one 0–100 slider per auto effect.
2. **Commit on gesture end** in every panel (the plan's 4.4) — today Apply is a separate click; Undo's "drafts first" rule is the interim behaviour until it lands.
3. **Batch panel** — many files, ZIP download, `FreeSeak.com` in every file name, only batch-capable options while batching.
4. **Retouch panel** — reworked around the new engine (soft brush, clone with offset + tone match, heal).
5. **Advanced options** across panels — everything that can be done on-device, with no paid API or service.

## 8. Tree notes

- The folder is still named `FreeSeak-V1.14.0` in the working copy; the tree version is 1.16.0 (`package.json`, `src/lib/version.ts`, the first CHANGELOG row). The release zip's root folder is `FreeSeak-V1.16.0/`.
- `scripts/v1160-auto-debug{2,3,4}.ts` are diagnostics kept on purpose; they are not gates.
- The zip has no `node_modules`, `.next`, `out` or `tsconfig.tsbuildinfo` (a build artefact).

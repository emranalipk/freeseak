# FreeSeak Handoff — V1.15.02 (the Studio shell rebuilt to the reference interface)

**Date:** 2026-12-12 · **Trigger:** the owner's verdict on 1.15.01 — "user interface of the Studio is not a proper studio interface … i sent you html … kindly consider that — and put the SEO article at bottom, out of the vision of user. only tool should cover the full screen."

**This release reads the uploaded reference HTML (`FreeSeak_Image_Studio (2).html`) as the design source of truth and implements it.** Everything from 1.15.01 (core services, the five waves, catalogue/SEO, AI seam off) is unchanged except where the shell rebuild touched it.

## 1. The application frame (the reference, implemented)

- **/image-tools leaves the site chrome** — a route-group restructure moves header/footer/Ctrl+K into the `(site)` group layout; the Studio route lives outside it and is a chrome-free application frame owning the FIRST VIEWPORT EXACTLY (`h-[100dvh]`, its own scroll containment). URLs unchanged; every other page keeps the chrome.
- **App header (58px)** — brand mark with a one-click way out (home), the **document chip** (format badge, editable name, live output dimensions + source dims, unsaved dot), the **"NOTHING UPLOADED" privacy chip**, labelled **Undo / Redo**, **Open photo**, primary **Export**.
- **Grouped tool strip** — pill buttons under mono group labels (Enhance / Retouch / Protect / Frame / Optimize / Produce). Groups are a `group` field IN THE TOOL REGISTRY; the nav hard-codes no ids (a future tool renders itself; the platform suite pins both facts).
- **The dark stage** — the reference's navy surface (radial blue glow + 26px dot grid) with the photo floating in a framed card (deep shadow, white/15 ring, checkerboard under transparency), the **floating bottom toolbar pill** (zoom −/%/+, Fit, Before, render state), **corner panel toggles**, and a **drop-anywhere veil** (drag a photo onto the stage; it opens in this tab only).
- **Intake start-card** — "Your photo studio, *without the upload.*" centred on the same dark stage: eyebrow, serif italic headline, the drop/browse/paste surface, three honest feature rows, format footnote. No second layout — the app frame is constant.
- **Left settings panel (306px)** — serif panel titles with the italic blue accent (reference typography) over the existing registry-driven controls.
- **Right panel (294px)** — Layers/History tabs in the reference pill style, the protected SOURCE row, and the **FreeSeak receipt footer**: "Edits this session", **"Uploaded to servers — 0 files"**, plus **Close this document** (keeps the unsaved-work confirmation flow alive).
- **Phones** — panels become slide-over sheets (start closed); the stage is the screen.
- **Status bar retired** (Rule 1): dimensions live in the doc chip, zoom/render state in the pill.

## 2. The SEO placement, restated per the owner

The SEO article (H1 "The Online Photo Editor Without Uploading", the eleven tools, privacy-by-architecture, four FAQs, guides) sits **BELOW the full-screen app** — real crawlable content in normal page flow, out of the user's vision until they scroll. Nothing hidden, nothing cloaked. The landing suite now pins: app frame = 100dvh, article = below, shell = zero SEO copy, chrome group exclusivity.

## 3. Verification (exact results)

| Check | Result |
| --- | --- |
| lint | clean |
| 20 bun suites (all but worker-edge) | ALL PASS — landing suite rewritten for the app-frame pins |
| release-sync | 7/7 (release 1.15.02) |
| production build + preflight | PASS (50 URLs, 28 tools, camera=(self)) |
| preview build + preflight | PASS |
| test-worker-edge (post-production-build) | 66 checks PASS |
| browser audit | PASS — including axe on the rebuilt stage in BOTH themes (it caught and I fixed a real WCAG failure: the nav group labels at 80% opacity) |
| PSI smoke | ALL CHECKS PASSED |
| visual evidence | `screenshots-v1.15.02/`: intake light, ready state with a real loaded photo (doc chip, stage, panels, receipt), mobile |

## 4. Honest notes

- The ready-state screenshot was produced by loading a real test photo through the header's Open-photo input — the full interactive drag-test on a phone is still recommended before public deploy.
- The reference's Single/Bulk and Auto/Advanced header switch was intentionally not copied verbatim: Bulk lives as the Batch tool and every tool is always in the strip — one consistent experience instead of two modes hiding tools.
- AI remains unreleased (the 1.15.01 gate stands; nothing changed there).

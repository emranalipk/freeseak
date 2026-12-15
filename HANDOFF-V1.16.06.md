# FreeSeak V1.16.06 — Handoff

**Release theme: the Auto Tune & Enhance plan built as a product + the selection fix the owner demanded.**

## 1. The owner's report and what was wrong

The owner found V1.16.05's selection broken: "selection is doing same with every selection tool… magic wand do nothing." **Root cause (mine):** the canvas overlay branched its pointer handlers on the selection store's own `tool` field — and nothing ever set it, so every generator behaved as a Rectangle and the wand/brush branches never fired. The unit suite covered the engine's functions, not the UI wiring; the browser verification only exercised the rectangle. **Fixed:** the overlay now branches on the document store's `selectedToolId` (the field the left panel sets), the dead field is deleted, and all five generators were verified distinct in the browser on a real image: rectangle 43,605 px; ellipse added in Add mode; the lasso freehands; **the magic wand selected exactly the red region (281×181 px bounds matching its true geometry)**; the brush paints; undo reverts. Zero page errors.

## 2. The Auto Tune product (the plan's §3, built)

- **One click:** "Auto Tune — one click" analyses through the shipped smart engine (`public/enhance-auto.js`: percentile levels, grey-world WB with the skin guard and sunset cap, noise/edge/haze estimates) and applies the balanced correction at Intensity 70; an already-good photo gets Intensity 35 and the panel says **"Already balanced"** (§3.4).
- **Master Intensity (0-100):** scales the whole recipe proportionally (§3.2) — implemented as the engine's own `auto.fix`; per-effect sliders detach (marked "custom"); Reset recipe restores.
- **Eight recipes** in `src/lib/auto-recipes.ts` (§3.3): Fix Dark, Smart Sharpen, Night Denoise, Portrait, Document Enhance, Product Pop, Restore Faded, Vivid — data, not magic, each with its honesty line. `scaleRecipe()` is the master-scaling path; `computeImageMetrics()` the local verdict helper.
- The receipt: "Auto Tune applied · Intensity 70 — one reversible layer committed." The panel carries the honesty line: automatic adjustments, not AI; sharpening cannot restore detail that was never captured.
- Verified in the browser: one-click, the slider move re-renders live, the recipe chips apply, 7 per-effect sliders, the 7-tab strip, zero errors.

## 3. The gates (the plan's §6.1) — running in CI

`scripts/test-autotune.ts` (the `test-autotune` gate) loads the SHIPPED engine and golden synthetic images: **determinism** (three runs byte-identical), the dull photo improved within the **clipping budget** (nothing pinned at 255), **Fix Dark** lifts shadows without blown whites, the **skin guard** (the warm cast corrected, skin stays skin), the **halo budget** at sharpen 100 (zero overshoot measured), the **texture trade** (grain −88%, edge contrast kept), **document readability** (text contrast up, strokes separate), the **already-balanced** honesty, recipe completeness. `scripts/test-help-sync.ts` (the `test-help-sync` gate) enforces the growth contract and the F3 sync.

## 4. The doors (the plan's §5.1, wave 1)

Five landings: /doors/enhance-photo (global), /doors/sharpen-blurry-photo, /doors/fix-dark-photo (Roman Urdu), /doors/document-photo-enhance (PK), /doors/daraz-product-photo-enhance (PK). Each opens the Studio with its recipe pre-applied via the job-preset registry, carries the §3 anatomy, the honesty box, FAQs and an OG image on disk. The homepage doors grid and the funnel counters pick them up automatically.

## 5. The fix list (§4)

- **F1** — `ci.yml` verified present. **F3** — done as above. **F8** — done: the empty tabs are deleted (the strip is Home · Edit · Transform · Retouch · Layers · Enhance · Deliver).
- **F2 (real-device matrix), F6 (asset slimming), F9 (axe tablist waiver on a real device), F12 (funnel dashboard review)** need the owner's devices/data — they CANNOT be signed off from this sandbox; they remain open items and the handoff says so honestly. F4/F5/F7/F10/F11 were judged beyond this release's scope without owner input (rates data, consent decisions, Urdu review).

## 6. Deferred by the plan itself

Skin smoothing, selective colour, HDR tone mapping, batch auto-tune — Phase 2, once the single-image gates prove out on real devices.

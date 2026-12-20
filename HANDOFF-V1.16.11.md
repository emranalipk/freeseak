# FreeSeak V1.16.11 — Handoff

**Release theme: the shared calculator — ONE engine, ONE component, three surfaces (the /tools/calculator page, the registry estimator's popup, the desktop pop-out window). Nothing deployed from here — the owner reviews first.**

## 1. What ships

| Surface | What it is | Where |
| --- | --- | --- |
| **Main tool (full)** | /tools/calculator, listed on the homepage catalogue, /tools and the calculators category like every tool (tool count 29 → 30) | full keypad + toggleable scientific row `( ) x² √x 1/x π` + memory (MC MR M− M+ + indicator) + tap-to-reuse history tape (localStorage `freeseak.calc.history.v1`, last 20, on-device only, clear button) + copy + full keyboard support (digits, `+ − * / % ( )`, Enter =, Backspace, Esc/Delete = clear) + live result while typing + **Pop out** button |
| **Registry estimator (simple)** | floating round button bottom-right on the estimator page only (~56px, z-40 below dialogs/toasts, safe-area aware, same corner in RTL, not draggable, no animation) → bottom sheet on mobile (slide-up, drag handle, swipe-down dismiss) / centred ~380px dialog on desktop; close via ✕ / outside tap / swipe / Esc; scroll + form data untouched | SIMPLE set only (+ − × ÷ % . ± C ⌫ =) + **Use-result row**: `→ Land Value` / `→ Construction` / `Copy` — inserts rounded whole rupees, closes the sheet, sonner success toast, never auto-calculates, never clears other fields, disabled unless the result is a positive number. Copy = plain number, no commas. Closing/reopening in one visit keeps the expression. **Nothing** is written to the estimator's localStorage. |
| **Pop-out (compact)** | Document Picture-in-Picture window (`calculator-popout.ts`), launched from the main tool or a pop-out icon in the estimator sheet's header (both feature-detected — no button on Safari/mobile, no window.open fake) | opens 320×480, user-stretchable to any size (layout scales, no dead gaps), **minimise → pill** (~200×64: icon + last result; user drags the window natively; click expands back to the remembered size), our own header (icon + "FreeSeak Calculator" + minimise + close), compact history toggle, copy, keyboard works while focused, styles copied into the PiP document (no unstyled flash), Urdu carries over. Closing returns state to the launching surface. The browser's title bar keeps showing the origin — a security rule, stated honestly in the FAQ. |

## 2. Architecture (the hard rule: never three calculators)

- **One pure engine** — `src/lib/calculator-engine.ts`: no eval/Function; tokeniser + recursive-descent. Documented rules: **precedence** (100 + 50 × 2 = 200); **contextual percent** (200 + 10% = 220, 200 − 10% = 180, 200 × 10% = 20, 50% = 0.5, 5,000,000 × 1% = 50,000 — a bare % term as the whole right side of + / − is a share OF the left operand; inside ×/÷ it is plain /100); division by zero → friendly Error (never NaN/Infinity); 0.1 + 0.2 = 0.3 (12-significant-digit cleanup); brackets auto-close; after `=` a digit starts fresh, an operator continues; en-PK comma grouping, ≤2 decimals (more precision only for small values), trailing zeros trimmed.
- **One component** — `src/components/tools/calculator.tsx` exports `CalculatorCore` (`mode="full" | "simple" | "popout"`) and the page tool `Calculator`. Modes only show/hide feature rows; the maths never leaves the engine.
- **State moves house**: surfaces hold the calculator state and hand it to the pop-out (`initialState`); the pop-out reports changes back and returns the final state on close — one calculator, never a copy.

## 3. Registry safety (untouched, verified)

- No rates/fees/engine/exports/history/profile changes; `punjab-rates.ts` is byte-identical to v1.16.10 (packaging verifies the hash).
- Gift + Legal Heir stays Rs. 4,200 urban/rural — the existing registry suites pass unchanged.
- The popup adds nothing to the estimator's localStorage; the engine's history persistence runs in full mode only.
- The floating button sits z-40 (below the site's z-50 dialogs and sonner toasts) and the estimator root gained bottom padding so it can never cover Calculate/export.

## 4. Files

New: `src/lib/calculator-engine.ts` · `src/components/tools/calculator.tsx` · `src/components/tools/calculator-popout.ts` · `src/components/tools/calculator-registry-popup.tsx` · `src/types/document-pip.d.ts` · `scripts/test-calculator.ts` (74 checks, auto-gated) · `HANDOFF-V1.16.11.md`.
Changed: `src/lib/tools.ts` (catalogue entry + calculators category intro) · `src/components/tools/tool-registry.tsx` · `src/components/site/tool-icon.tsx` (`calculator` key) · `src/components/site/faq.tsx` (the tools-count prose) · `src/lib/punjab-strings.ts` (9 keys EN/UR) · `src/components/tools/punjab-registry-estimator.tsx` (button + sheet + padding) · `src/lib/route-dates.ts` · `scripts/browser-audit.mjs` (+1 axe page ×2 themes, +1 responsive page) · version trio + CHANGELOG + What's New + `test-studio-help.ts` + `test-studio-contracts.ts`.
Auto-derived (no edits needed): sitemap, search index, homepage/category counts (`TOOLS.length`).

## 5. Verification

- `tsc --noEmit` clean; eslint 0 errors (8 pre-existing warnings elsewhere).
- `bun scripts/test-calculator.ts`: **74/74 PASS** — every percentage case from the brief, the registry multiplication, div0, 0.1+0.2, the documented chaining rule, brackets, √/x²/1/x, π, ±, after-`=` rules, memory, history add/reuse/clear/cap-20, formatting, usable-result gating.
- Full `release-gates.sh` (incl. the new suite, axe on /tools/calculator light+dark, responsive sweep, production build, release-sync): **all green** — see the gate summary artifact.
- Browser probe (`scripts/calculator-verify.mjs`, log in the artifacts): **all browser checks pass**. Main tool evaluates 12.5 × 850000 = **10,625,000** by clicks AND by keyboard (precedence: 100 + 50 × 2 = 200); the history tape records it and survives a reload. The estimator's floating button opens the sheet, `→ Land Value` inserts 10625000, closes, toasts, leaves scroll and other fields untouched; the same flow passes in اردو (RTL sheet, LTR display, state kept across reopen); the floating button is absent on other tool pages. **The pop-out was verified against the REAL Document Picture-in-Picture implementation** — headless Chromium 160 ships the API, so the probe drives a genuine always-on-top PiP window: state carries in (8+3 → 11), the site styles render in the PiP document, the title is "FreeSeak (Calculator)", minimise renders the pill, clicking the pill expands with state intact, and closing hands the state back to the page (and to the estimator sheet, with use-result buttons kept). With the API force-removed (Safari/mobile simulation) the pop-out buttons disappear everywhere and everything else keeps working — no console errors anywhere.
- Bundle impact (measured from the production build, `.next/static/chunks`): the calculator surface lazy-loads in its own chunks — **55 KB raw / ~11 KB gzipped** across two chunks (page wrapper + the shared engine); the estimator's lazy chunk is 67 KB raw / 19.5 KB gzipped including the new popup + engine addition (~6 KB gzipped over v1.16.10's estimator-only chunk). **No new npm dependencies** — the engine is hand-written, and the pop-out uses the browser's built-in Document PiP API.

## 6. Honest limits & flagged conflicts

- The prompt's toast reference "same style as Area Calculator" — **no Area Calculator tool exists in this codebase**; toasts follow the site's standard (sonner), matching every other tool.
- The prompt was written against "V1.16.09"; the release base is v1.16.10 (superset — adds the six gated guides). No conflicts with the calculator work.
- Firefox "151+" support is the brief's claim, copied as-is into one FAQ sentence; this sandbox cannot verify Firefox release notes — worth a 30-second check before the release note goes out.
- The pop-out ran against headless Chromium 160's real PiP windows; the only thing headless cannot prove is the OS-level "always-on-top" and window-drag feel, so the recommended 60-second manual check stands: open /tools/calculator → Pop out → stretch → minimise → click pill → close. The bundle-impact figure below comes from the production build's route table.

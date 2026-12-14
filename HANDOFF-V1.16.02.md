# FreeSeak Handoff — V1.16.02 (the help release: the complete Help & Guidance System)

**Date:** 2026-12-14 · **Trigger:** the owner's help specification (`HELP.docx`, "Complete Help & Guidance System — Product Specification"), then "develop the help. make sure it should be designed for All Studios, and will grow with every tool in Image studio and Same as for other Studios which have to come."

**This release implements the specification as a studio-agnostic FRAMEWORK plus the Image Studio's full content: the eight components (welcome, workspace tour, tooltips, contextual tool help, Help Center, tutorials, discovery, troubleshooting) built once so every future tool — and every future Studio (PDF, Audio, Video) — registers content instead of rewriting the system.** It sits on V1.16.01 (the interface release) and V1.16.0 (reliability). The auto-effects, retouch and batch engines are still awaiting their panel rework — the tools phase (section 6).

## 1. The architecture: framework vs content

| Layer | What it is | Where |
| --- | --- | --- |
| Framework | Pure types and functions — the content model (articles, tool-help records, tours, tooltip terms, shortcuts, tips, FAQ, troubleshooting, What's New), registry resolution, category grouping, availability filtering, the stop-word-aware search. No React, no DOM, no studio imports. | `src/lib/help/` (help-types, help-registry, help-search) |
| Framework UI | The studio-agnostic components: the structured block renderer, the tour runner (spotlight + card + pause/resume), the accessible tooltip (delay, focus, touch, Escape, Learn more). | `src/components/help/` |
| Studio content | The Image Studio's bundle: 12 area/getting-started/workspace+export articles, 11 tool-help records, the 8-step workspace tour + 8 tutorials, 45 tooltip terms, 9 shortcuts, 10 tips, 6 FAQs, 10 troubleshooting articles, 3 What's New entries, the synonym layer. | `src/image-studio/help/` (articles, tool-help, tours, support, index) |
| Studio integration | The Help Center drawer, the tool-help section, the welcome, the tour controller (focus + demo mode), the tips, the error-routing. | `src/components/image-studio/workspace/help/` |

**Growing the system (the specification's §11/§14):** a new tool adds ONE ToolHelpRecord + its registry entry — the Help Center's Tool Documentation derives from the records, the right panel's section appears automatically. A new functional area adds ONE area article and flips its records' availability to `"available"` when the engine ships. A new tutorial is one TourRecord. A future Studio writes its own content modules and its own bundle index — the framework, the Help Center, the tooltips, the runner and the search are reused as-is.

## 2. The eight components (the specification's §2)

1. **First-time welcome** — once, ever (persisted); replayable from Help. Three actions (Quick Tour / Start Editing / Explore Available Features) + a skip, and the honest split: what is Available now vs Coming in future updates (§3.3).
2. **Interactive workspace tour** — the §4.2 eight steps (welcome → header → tabs → left panel → canvas → right panel → the Edit tools → finish), spotlighting the REAL elements (measured live from stable data-testids, so responsive layouts just work). Controls: Next/Back/Skip/Finish, step indicator, pause-and-resume (a minimised pill), resumable from the persisted step. Area/tool tours and new-feature tours use the same runner.
3. **Contextual tooltips** — registry terms on the tab strip and every canvas view control: hover delay (preference), keyboard focus, touch toggle, Escape, and "Learn more" into the article. Switchable off entirely (§15).
4. **Contextual tool help** — the right panel's collapsible "Help & explanation" BELOW every tool's controls: what it does, the numbered how-to, every setting explained (technical detail behind a toggle unless the guidance level is Advanced), the common mistakes, tips, related tools (clickable chips) and tutorials. Opening it never resets the tool (§6.4).
5. **Central Help Center** — a drawer over the workspace (the header's Help button, or F1): one search box, the §7.2 ten categories, the article reader (structured blocks + related links), tool documentation derived from the records, the tutorials, the shortcuts (every one really wired), tips, troubleshooting, FAQ, What's New, and the guidance settings. The document stays open behind it (§7.1).
6. **Guided tutorials** — the specification's eight, adapted to the tools that actually ship (the near-monochrome tutorial honestly says full B&W is a planned tool). Guided mode: the user presses the buttons; each step can focus the interface (switch tab, select tool, open panel). Demonstration mode: a generated demo photo through the ordinary open path — asking first when unsaved work would be replaced (§8.5). Every tour is cancellable; nothing happens to the user's image without their action.
7. **Learning and discovery** — tips of the day (one per session, dismissible, switchable off), recommended tutorials on Home and in Help, related tools everywhere, and the beginner/standard/advanced guidance levels (wording depth only — never tool access, §9.3).
8. **Troubleshooting and support** — ten practical articles against the studio's real behaviours, plus error-specific help: the workspace's error toasts offer "Get help" when the cause is known (memory, export cap, open failure, format); an unknown error gets no button and no invented cause (§10.4).

## 3. Honesty rules the system keeps

- Planned areas/tools are documented but always labelled; the search defaults to available content with an explicit "include planned" toggle (§13.3, §11.3).
- Every shortcut the help lists is verified wired in the gate suite (§7.7).
- Tool-help describes only the settings the real panels ship (no feather slider for a brush that has no feather).
- The framework has no network, AI or cloud dependency — basic help is local data and works offline (§16).
- Onboarding and guidance preferences persist through the studio's ONE storage module (workspace-prefs); the document, layers and photos still persist nowhere (§3.4 + the platform rule).

## 4. How to verify

```
cd FreeSeak-V1.16.02 && npm ci
export PLAYWRIGHT_BROWSERS_PATH=<a folder holding Playwright revision 1259>
export AXE_PATH=<axe.min.js>
bash scripts/release-gates.sh            # logs + summary.txt in gate-logs/
bun scripts/test-studio-help.ts          # the help suite alone (74 checks)
```

The gate set now includes `test-studio-help.ts` (74 checks over the framework contracts, the content coverage, the search behaviours, the tour targets — every spotlight target is verified to exist in the real sources — the store lifecycle, the eight components' wiring, and the honesty rules) beside the 24 other suites, the parity suite, the production build + SEO preflight, the browser audit and the PSI smoke.

**A full gate run on this tree (2026-12-14): 34 gates, 0 failed, 2,008 checks passed.** The 25 bun suites hold 1,591 checks (reliability-tasks 338, studio-store 221, studio-interface 87, studio-help 74, studio-landing 100, …); the parity suite 161; worker-edge 66; the PSI smoke 178; the audit regressions 12. tsc and eslint are clean, the production build and SEO preflight PASS, and the browser audit passes with the colour-contrast exception back to the decorative wordmark alone — the new help surfaces (drawer, welcome, tour) add no violation — with no horizontal overflow at any of the eight viewports and CLS worst 0.0000. Timing values move a little run to run; quote the totals, not a single timing.

## 5. Known limitations

- Tooltips ship on the two densest surfaces (the tab strip and the canvas pill); the layer-action buttons keep their native titles. The framework component is ready for any control — more coverage comes with the tools phase.
- Tutorial steps navigate with the user (focus + spotlight) but do not detect completion — Next is always the user's call. Auto-advance needs the panels phase.
- Demonstration mode replaces the current document (single-document studio) — it asks first, exactly like New Document.
- Screenshots/video blocks are modelled (`image` block) but no content uses them yet; localization is structural (plain strings, no HTML) but single-language today.
- The three old CHANGELOG rows (1.15.01–1.15.02) still contain a literal `|` in their text.

## 6. Not in this release — the tools phase (next)

1. **Auto view for Enhance** — the auto-effects panel rework (Auto default, Advanced on click, 0–100 strengths, commit on release — the deferred STEP ONE 4.4).
2. **Batch panel** — the batch engine's UI.
3. **Retouch panel rework** — brush settings the engine already supports.
4. **Background / Filters / Effects / Text & Graphics engines** — the planned tools the interface AND the help system already list, label and cross-link.
5. Tiled rendering, the worker pool, `queued`/`cancelling` job states, real-device memory testing.

## 7. Tree notes

- New: `src/lib/help/{help-types,help-registry,help-search}.ts`; `src/components/help/{help-blocks,help-tooltip,tour-runner}.tsx`; `src/image-studio/help/{articles,tool-help,tours,support,index}.ts`; `src/components/image-studio/workspace/help/{help-center,tool-help,welcome-dialog,tour-controller,tips,error-help}.tsx|ts`; `scripts/test-studio-help.ts`.
- Changed: the store gained the help/onboarding state and actions (helpOpen + article, welcome, tour state, guidance level, preferences); workspace-prefs persists them; the header's Help button opens the Help Center; the right panel mounts the tool-help section; Home gained the Learn section and recommended tutorials; the tab strip and canvas pill carry tooltips; F1 and Esc are wired.
- Removed: the old HelpDialog (superseded by the Help Center — its shortcuts and capability map live in the content now).
- **Restored:** 354 files (configs, public assets, fonts, docs) the sandbox lost between sessions — verified byte-identical against the V1.16.01 zip; the only differences from that zip are the nine intentionally edited source files plus the new help files.

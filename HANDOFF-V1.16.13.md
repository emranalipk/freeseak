# HANDOFF — FreeSeak V1.16.13 (22 Dec 2026) — urgent fix on V1.16.12

## Root cause (reproduced, not guessed)
Six settings panels dereference the document at render, which is `null`
before a photo is open: compress + convert read `exportSettings`
(`compress-settings.tsx:29` — `useStudioDoc((s) => s.document)!` then
`document.exportSettings`), resize + crop read `layers`
(`resize-settings.tsx:43`), passport reads `width` through its crop-frame
`useMemo` (`passport-settings.tsx:52,77`), and batch calls `useStudioCore`
whose `StudioCoreProvider` only the retired workspace shell ever mounted.
The old Studio never hit this because its LEFT PANEL disabled tools until a
photo was open; the standalone pages mount the panel immediately with the
tool pre-selected, so `/tools/compress-image` (and ten siblings) threw
`TypeError: Cannot read properties of null …` into Next's bare
"This page couldn't load" screen. Enhance worked because its panel already
tolerates a null document. Reproduced locally against the production build
in out/ with a Playwright probe (per-tool console stacks captured; see
`repro-shots/repro.json` and the report).

## Fix (shared wiring, no per-tool forks, no Studio restoration)
1. `tool-settings-host.tsx`: ONE intake guard — panels whose contract
   needs a document render the shared "Drop a photo to start" state until
   the document registers, then mount FRESH (no hook-order hazard);
   document-safe panels (enhance, favicon, tone, retouch, privacy) and
   batch mount always, exactly as before.
2. `standalone-host.tsx` mounts the engine's `StudioCoreProvider` (batch's
   bridge — the shell used to carry it) and locks the tool selection at
   FIRST RENDER (no flash of the workspace default).
3. Error boundaries: `tool-error-boundary.tsx` wraps the tool stage (calm
   retry card, console keeps the stack) + site-wide `(site)/error.tsx`
   replaces Next's bare crash screen everywhere.
4. Uniform UI + fit-to-screen (owner requirement): one shared frame for
   all eleven tools — pinned tool bar + Download, dark stage + start card,
   canvas centre, right panel clamped 300–360px with a thin internal
   scrollbar, status bar, mobile Adjust · Download bar. The frame's height
   is MEASURED (innerHeight − the frame's own document offset;
   ResizeObserver + visualViewport + window resize; no fixed resolution),
   so the whole tool fits the first screen on any desktop size; compact
   density below 760px viewport height. Tool pages render the tool FIRST,
   all SEO text below (nothing deleted). Mobile: canvas first, bottom
   sheet, Download at the thumb.

## CI protection (so this class of crash fails before deploy)
- `scripts/test-standalone-tools.ts` (new bun suite, wired into
  release-gates): renders all eleven pages + every panel at intake; the
  registry/catalogue agreement and the intake-guard contract are pinned.
- `browser-audit.mjs` now sweeps ALL eleven tool pages — console errors
  are hard failures there. This is the gate that could not run in the
  environment that produced the crash; with a browser present it now
  covers every tool page.

## Verification (this environment)
- All 34 bun suites pass (incl. the new standalone-tools suite);
  tsc + eslint clean; production build + SEO preflight pass (66 pages).
- Playwright probe against the rebuilt out/: all 11 tool pages load with
  the tool UI, zero console errors; Enhance unchanged; homepage 4 live
  tiles; /image-tools category page intact. Per-tool upload → setting →
  download evidence + screenshots in the release report.

## Files changed
src/components/image-studio/workspace/tool-settings-host.tsx (guard +
  export), workspace/home-overview.tsx (dormant copy scrub),
  workspace/right-panel.tsx (unrelated to this fix — untouched this pass),
  standalone/standalone-host.tsx (uniform fit-to-screen redesign,
  provider, first-render lock), standalone/tool-error-boundary.tsx (new),
  app/(site)/error.tsx (new), app/(site)/tools/[id]/page.tsx via
  components/tools/tool-page.tsx (tool-first ordering for image tools),
  scripts/test-standalone-tools.ts (new), scripts/release-gates.sh (+1
  gate), scripts/browser-audit.mjs (+10 pages in both sweeps),
  version trio + CHANGELOG + What's New + this file.

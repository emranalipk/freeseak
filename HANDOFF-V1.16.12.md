# HANDOFF — FreeSeak V1.16.12 (22 Dec 2026)

Base: V1.16.11 live code. Archive of the retired shell: git branch + tag
`archive/image-studio-v1.16.11` (untouched V1.16.11 state — restore from there
when the standalone Image Studio relaunch happens; the central engine stayed in
the live tree, so the relaunch reuses it plus this archive's shell UI).

## What this release did (owner brief, 22 Dec 2026 — Parts A–F)

1. **Image Studio shell retired, every image tool real (Parts A–C).** The
   workspace shell (studio page, bootstrap, header, top tabs, left panel,
   help center/welcome/tour/tips, dialogs, workspace prefs, lib/studio.ts
   contracts, their suites) is REMOVED from the live tree — preserved on the
   archive branch. The central engine (document store, render engine,
   selection + pixel-edit, tool engines, export manager, HEIC intake,
   drafts/autosave internals, memory budget) is untouched and all its suites
   pass. A new shared single-tool stage (`src/components/image-studio/
   standalone/standalone-host.tsx`) runs each of the eleven image tools on
   its existing /tools/<id> URL; the Enhance page carries the studio-look UI
   as a single tool (canvas centre, right settings, Before/After, zoom,
   export bar; mobile bottom sheet; no rail, no layers). /image-tools is now
   a normal 200 category page (same canonical) whose client mapper forwards
   the old `?tool=&preset=` deep links to `/tools/<id>` one hop with presets
   intact; `doorHref()` points image doors straight at `/tools/<id>?preset=…`.
   Public "Image Studio" wording is scrubbed (grep of shipped copy = 0;
   internal code comments and the archived branch excepted — e.g. the
   internal folder names `src/image-studio/…` stay by design).
   PWA service-worker registration moved to the site layout; the door-funnel
   measurement now records from the standalone pages (same stages, no new
   events). Tool count stays derived: TOOLS.length = 30.
2. **PDF editor: Edit existing text (Part D).** New "Edit existing text"
   tool: click a line on a text-layer page → white-out cover + editable text
   annotation pre-filled with the original words at matched position/size.
   Clear the text to delete (cover stays). Scanned pages → friendly pointer
   to OCR Replace (never auto-run). Honest limit stated in the hint and the
   FAQ: cover-and-replace, original characters remain unless you export with
   Flatten to images. Not true redaction, not claimed anywhere.
3. **International SEO (Part E).** Edit PDF title/intro/FAQ carry "edit
   existing text" (≤60-char title, no AI claims). Images-to-PDF gained a
   REAL target-size mode (chips 300 KB / 500 KB / 1 MB + custom) via a
   quality-step search (same honesty as Compress PDF) + the new
   `jpg-to-pdf-under-300kb` door deep-linking `?target=300`; doorHref now
   carries params for non-image doors too. Compress PDF names its targets
   (100 KB / 500 KB / 800 KB / 1 MB / 10 MB). Compress Image title/keywords
   use the 10/20/50/100 KB language; the settings panel gained exact-KB
   chips. QR tool title/short/FAQ surface free / no expiration / no sign-up /
   static-codes-never-expire / logo supported. Passport Photo Maker gained
   UAE (ICP spec — icp.gov.ae, read 2026-12-22) and Singapore (ICA online
   400 × 514 px — ica.gov.sg, read 2026-12-22) presets with source+date
   notes; Bangladesh / Sri Lanka / Qatar were checked and deliberately NOT
   added (third-party-only sources) — the new guide flags them. Two new
   gated guides joined `lib/guides.ts` at `published:false` (noindex, out of
   the sitemap, dormant internal links): `best-free-pdf-editor-online` and
   `passport-photo-requirements`. Owner flips the flags after the publish
   gates named in the guide files are met. The V1.16.09 PDF-cluster
   cross-links and https canonical work verified intact (build preflight:
   66 pages, canonicals + sitemap + internal links all pass).
4. **Homepage calculator tile (Part F).** "Try one right here" now has FOUR
   live tiles — Word Counter, Percentage, Age, Calculator — same grid, 2 × 2
   on tablets, 4-up on desktop, stacked on mobile. The tile reuses
   CalculatorCore in simple mode (one implementation, no duplicated maths;
   tap-first keypad, no global keyboard listener so page typing is never
   hijacked); the Pop out button reuses calculator-popout.ts, is feature-
   detected (hidden on Safari/mobile) and moves the live state to the
   Document-PiP window. 200 + 10 % = 220 in the tile.
5. **E7 small items.** Calculator pop-out FAQ wording verified — already
   "Chrome/Edge/Firefox desktop" with no version claim (no change needed).
   WhatsApp share copy and Search Console resubmit/indexing requests are
   OWNER manual steps, deliberately not code.

## Owner reminders (manual, not code)

- Search Console: resubmit the sitemap; request indexing for the retitled
  pages (edit-pdf, qr-generator, compress-image, images-to-pdf, /image-tools).
  Measure in 28-day windows; next check 16 Jan 2027. No analytics events were
  added.
- Publish gates: verify each new guide's claims at publish time, then flip
  `published` in lib/guides.ts (one word per guide).
- Passport presets for Bangladesh / Sri Lanka / Qatar: add ONLY from their
  official pages, with source + date in the note (the engine shows where).

## Verification summary (from this build environment)

- tsc clean; eslint clean (0 errors; the same 8 pre-existing warnings).
- 32 bun suites pass (engines, store, doors, gates, master plan, help,
  calculator, registry, privacy, retouch, tone, QR, batch, selection…).
- Production build passes with the SEO preflight (66 pages; canonical
  ownership, sitemap agreement and internal links verified).
- Door verification table: every live door lands on its tool with its preset
  applied (doors-registry suite + the mapper's one-hop contract).
- Browser screenshots: see `download/` (Enhance standalone, /image-tools
  listing, PDF edit-text, homepage 4 tiles).

## Known honest limits (stated in-product, not hidden)

- "Edit existing text" is cover-and-replace — the flatten export is the
  true removal path.
- The Draft-recovery offer (the old bootstrap's autosave UI) retired with
  the shell; the autosave engine module stays for the relaunch.
- Help Center / tours / tips are dormant data (player retired with the
  shell); per-tool help still renders under the settings panels.

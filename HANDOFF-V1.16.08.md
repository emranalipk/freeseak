# FreeSeak V1.16.08 — Handoff

**Release theme: the feature gates — every entrance reads one truth about what is ready.**

## 1. The problem this release closes

The doors do their job too well: they send real people into the Studio, and a door
must never promise a thing the Studio cannot yet deliver. The owner's three
decisions (locked in discussion before this build):

1. a gated option stays **VISIBLE** with a "Coming soon" badge — never hidden;
2. the owner holds a **private preview** on production to test gated tools;
3. "live" is **strict** — only tools audited end-to-end read live.

## 2. The registry (one file, one word per flip)

`src/lib/feature-gates.ts` — `STUDIO_TOOL_GATES` maps every studio tool id to
`live | beta | soon`. Unlisted ids read **soon** (unaudited = closed), non-image
catalogue tools read live. Everything below reads this file and nothing else:
catalogue category cards, the numbered /tools index, the job-door grid, the
Studio entity page's tool list, the sitemap, the client search, the landing
grid, the workspace panels, the tab auto-select and the deep-link arrival.
**Flipping a gate is one word here and the whole site moves together.**

The strict audit of v1.16.08: all seventeen shipped tools (5 selection + 11
catalogue tools) verified end-to-end by the suites and the v1.16.05–07 browser
audits — every gate reads `live` today, so **this release changes no tool's
availability**. It is the switchboard for the next tools: Text, Background
Remover, Watermark and friends arrive with `gate: "soon"`, show Coming soon
everywhere, and go live with a one-word flip after their audit. The suite
refuses a registry entry that is missing for any registered tool.

## 3. What each surface does with a gated tool

- **Catalogue cards / index rows:** badge shown, card not a link; search drops
  the tool from results (the slim index stays catalogue-complete — the filter
  is applied where results are served, so the drift gate still holds).
- **Job doors:** `liveDoors()` never offers a door whose target is gated shut —
  no landing page, no sitemap entry, no guide slot; `gatedDoors()` renders the
  visible "In the workshop" card (it never crowds out an open door).
- **Tool page:** serves the honest workshop notice with `robots: noindex`.
- **Studio workspace:** the tool keeps its left-panel row with its badge; a
  soon row is disabled with a tooltip; a beta row opens with a Beta chip.
- **Deep links:** `?tool=<soon-tool>` is refused with reason `gate` and the
  gentle notice ("still in the workshop — the studio opened with everything
  that's ready today"). `beta` opens (it works, it says so).
- **Tab auto-select:** lands on the first tool the gates OPEN for this visitor.

## 4. The owner's private preview (the key)

- Visiting `/image-tools?open=<KEY>` unlocks every gate for that browser
  (localStorage flag, survives reloads); an **Owner preview** chip appears in
  the status bar; `?open=off` locks it again; a wrong key unlocks nothing.
- **The key itself is not in the bundle** — only its SHA-256
  (`OWNER_KEY_SHA256` in feature-gates.ts). The key for this release is
  **`UhJotC6oHya0DUbmcSn4OgXn`** — PRIVATE: keep this file out of any public
  repository or share; regenerate by replacing the hash (a new `openssl rand
  -base64 24 | tr -d '/+='` value, hashed with `openssl dgst -sha256`).
- The bootstrap resolves the param BEFORE the door arrival reads the gates, so
  an owner's deep link into a gated tool lands open; the address bar is
  cleaned of the param afterwards. This is honest obscurity, stated as such:
  it keeps an unfinished tool out of the public's way; it does not resist a
  determined reverse-engineer. For a hard edge block later, Cloudflare Access
  in front of the gated routes is the upgrade — no code change needed here.

## 5. Verification

- New `test-feature-gates` gate (51 checks): explicit-gate coverage, the gate
  truth table, the hash/key contract, the live/gated door partition, the
  synthetic flip (compress-image → soon in memory: the door closes, the card
  appears, search drops it, the landing grid flips, the deep link refuses,
  the owner unlocks, everything restores) and the source contracts of every
  wired surface.
- All prior suites unchanged and green; the browser audit adds the owner-key
  flow (wrong key rejected, URL cleaned, chip persists, off switch works —
  the key travels via `FREESEAK_OWNER_KEY` and is never committed).
- release-sync pins 1.16.08 across package.json, version.ts, the CHANGELOG
  row, the contracts suite and the Help centre's What's New.

## Known limits (honest)

- A flipped gate needs the release gate run (the drift checks must re-pass) —
  the switchboard is deliberately not a runtime setting.
- The owner key is obscurity, not authentication (see §4).
- Gated tool pages keep their catalogue badge cards but stay out of search —
  coming-soon pages in Google would be thin content; that is the honest trade.

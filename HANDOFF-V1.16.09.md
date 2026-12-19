# FreeSeak V1.16.09 — Handoff

**Release theme: SEO position fixes — https consolidation, the Punjab registry cluster, the PDF cluster. Content, metadata, links and redirects only. Nothing deployed from here — the owner reviews and deploys.**

## 1. Part A — https / canonical consolidation

**Canonical host:** `https://freeseak.com`, unchanged — the single source in `src/lib/site.ts`
(`SITE_URL`), from which metadataBase (layout.tsx), the sitemap, robots.txt's sitemap line, the
OG/twitter URLs and every JSON-LD item URL derive. The audit found **no** absolute `http://`
site URL anywhere in src, public or scripts (the only hits are license headers, test-harness
URL parsers and the QR-scanner's educational copy about unsafe links); canonical tags are
relative paths resolved against the https metadataBase; internal navigation is relative. No
canonical-host change was made or needed.

**The gap was the scheme.** The worker already 301'd `www.freeseak.com` → apex (Step 2,
v1.9.1), but a request arriving as `http://freeseak.com/...` (Cloudflare "Always Use HTTPS"
off or bypassed) was SERVED — which is how Google ended up indexing http copies of the
guides, punjab-registry-costs, organize-pdf-pages, the homepage, disclaimer and convert-image.
`src/worker.ts` Step 2b now closes it: canonical host + `http:` → 301 to the same path+query on
the canonical https origin, one hop, before any homepage variant selection. `http://www…` still
lands on the https apex in one hop because Step 2 builds the redirect from `SITE_URL`.

**Verified** by the new `test-worker-edge` section A2 (bun, runs against the REAL worker with
the built out/): http 301s for `/`, `/guides`, `/punjab-registry-costs`,
`/tools/punjab-registry-estimator`, `/tools/organize-pdf-pages`, `/tools/merge-pdf`; query
preserved; `http://www/punjab-registry-costs` → `https://freeseak.com/punjab-registry-costs`
in one hop; HEAD covered; the https path returns 200 (no loop); the PK-country http homepage
redirects before variant selection. One-hop resolution of the four audited paths is inherent
in the static export (each maps to one .html asset — no redirect chain at the origin) and is
exercised by the same suite.

**Cloudflare dashboard checklist (manual, one-time — the code works without it, the settings
make it belt-and-braces):**
1. freeseak.com zone → SSL/TLS → Edge Certificates → **Always Use HTTPS: ON** (the worker rule
   makes this redundant, but it stops plain-http hits ever reaching the origin).
2. SSL/TLS mode stays **Full (strict)**.
3. Rules → confirm there is no legacy page rule / bulk redirect that could add a second hop.
4. Search Console → the http property: use URL Inspection → Request indexing on the https URLs
   after deploy so Google re-crawls the consolidated versions; the 301s do the rest.
5. (Already done in past releases, verify only): www CNAME flattening to the apex hostname.

## 2. Part B — the Punjab registry cluster

**B1 — /punjab-registry-costs (guide, informational intent).**
- Title: "Punjab Registry Expenses 2026-27: Stamp Duty, PLRA & FBR"; description includes the
  Roman Urdu line ("registry ka total kharcha kitna hoga…"); OG/twitter updated to match.
- Visible "Rates updated: December 2026 · rate set effective Nov 2026" line at the top (the
  rate set was owner-confirmed 14 Dec 2026; the estimator keeps printing its config label).
- The complete fee table: every 32-A charge + FBR 236K/236C, with who pays — every displayed
  rate is READ FROM `SR_RATES` (a rate change updates the page automatically; nothing typed).
- Two worked examples (Rs. 10 lakh → Rs. 65,200; Rs. 50 lakh → Rs. 306,600; urban, non-
  constructed, single buyer+seller, both filers, no user expenses) computed AT BUILD TIME by
  `calculateRegistry()` — the tables ARE engine output and cannot drift. Evidence run:
  `bun scripts/v11609-punjab-examples.ts` (all assertions pass; the 10-lakh expectation was
  corrected to the engine's verified 65,200 — the first hand-typed 133,500 was wrong, which is
  exactly why the rule exists).
- Filer vs non-filer section (236K/236C in plain English, 3 Roman Urdu sentences) with the
  engine-computed non-filer bill (Rs. 1,206,600 on the same plot, gap Rs. 900,000).
- Gift + Legal Heir: fixed Rs. 4,200 (urban AND rural) — asserted at build time against the
  engine (the build FAILS if the total ever stops being 4,200 or FBR ever applies).
- FAQ: six new real questions (registry kharcha kitna / total cost, stamp duty rate, PLRA fee,
  mutation charges, filer saving, gift deed cost) added to the existing five — all visible HTML,
  no FAQPage schema (project rule: none since Google deprecated it).
- "Calculate your exact registry expenses" links: mint callout near the top + the same anchor
  after the examples + the closing section.

**B2 — /tools/punjab-registry-estimator (calculator intent; tool untouched functionally).**
- seoTitle: "Punjab Registry Estimator — Challan & 236K Tax" → **"Punjab Registry Estimator /
  Calculator — 236K & PLRA"**; meta description refreshed with calculator/estimator + filer/
  non-filer + kharcha keywords.
- Intro below the tool gains the rates line + a visible Roman Urdu sentence; howTo unchanged;
  two new tool-flow FAQs (registry kharcha before the office; PLRA fee on your value) — copy
  deliberately different from the guide's.
- Back-link chips: "See the full Punjab registry costs breakdown" (the existing `links` field).

**B3 — internal links into the cluster.** The /pk homepage's "Featured for Pakistan" paragraph
now links the guide ("The full Punjab registry costs breakdown") beside the existing estimator
card; the estimator entry links both; the marla/kanal converter gained two related links
("Estimate registry costs for your plot" / "Punjab registry expenses explained") via the same
`links` pattern. No new linking system.

## 3. Part C — the PDF cluster

- organize/merge/split/watermark/edit PDF pages each carry a visible **"Related PDF tools"**
  section: a new `linksHeading` field on ToolDef + the existing `links` chips, descriptive
  anchors ("Rearrange PDF pages", "Merge PDF files free", "Split a PDF into pages", "Watermark
  a PDF free", "Edit PDF text, sign & OCR"). The auto "Keep going" block now EXCLUDES anything
  the links already cover — no duplicate link blocks (tool-page.tsx).
- organize-pdf-pages content focus: title now "Organize PDF Pages Free — Reorder, No Upload";
  the existing intro/howTo/FAQ already covered reorder/delete/rotate + stays-on-device (kept).
- Title changes, old → new (only where the free/no-upload benefit was missing):
  - organize-pdf-pages: "Organize PDF Pages Online — Reorder & Rotate" → "Organize PDF Pages
    Free — Reorder, No Upload"
  - split-pdf: "Split PDF Pages Online — Extract Some or All" → "Split PDF Pages Free —
    Extract or Separate"
  - watermark-pdf: "Add a Watermark to a PDF Online — Text" → "Watermark a PDF Free Online —
    Text Watermark"
  - edit-pdf and merge-pdf: unchanged (titles already carry free/no-upload).
- Privacy lines: every PDF tool page already renders the global "Processed on your device —
  nothing is uploaded" chip, and each tool's FAQ states the on-device processing — all true for
  these five tools (browser-only engines). No copy was added where it would not be true.
- QR pages: untouched (per instruction).

## 4. Verification summary

- `bun scripts/v11609-punjab-examples.ts` — engine evidence for both worked examples, the
  non-filer comparison and the gift case (PASS).
- Full `release-gates.sh` run: 45 gates (tsc, eslint, all bun suites incl. the extended
  test-worker-edge, render parity, production build, browser audit incl. the two Punjab pages
  added to the axe + 320-1440px responsive sweeps, PSI smoke, release-sync) — all green.
- No rates/fees changed (`punjab-rates.ts` untouched), no new tools/doors/analytics/ads, no
  palette or layout changes, nothing deployed.

## Known limits (honest)

- The worker 301 covers every route the worker serves; if Cloudflare edge rules ever bypass
  the worker (`run_worker_first` is on, so they don't today), "Always Use HTTPS" (dashboard
  step 1) is the second layer.
- Google must re-crawl before the http copies drop out of the results; the redirects are the
  mechanism, Search Console inspection accelerates it.
- The guide's December-2026 "Rates updated" line is a content fact (owner confirmation 14 Dec
  2026); the config's `ratesEffective` label ('Nov 2026') still shows beside it and under every
  estimator result.

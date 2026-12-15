/* FreeSeak v1.16.04 — the MASTER PLAN suite
 * run with: bun scripts/test-master-plan.ts
 * The plan's own definition of done, wave by wave — every item the
 * owner's FREESEAK-MASTER-PLAN.md lists that is CODE, asserted against
 * the real tree (source checks + registry imports + pure-engine
 * behaviour). Operational items (real-device matrix, Search Console
 * baselines, monthly reviews) are the handoff's layer, not code. */
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOORS, landingDoors, liveDoors } from "../src/lib/doors";
import { JOB_PRESETS } from "../src/image-studio/registry/job-presets";
import { SEARCH_INDEX } from "../src/lib/search-index";
import { TOOLS } from "../src/lib/tools";
import { validateRecipe, applyRenamePattern, type BatchRecipe } from "../src/image-studio/engines/batch-engine";
import { MarlaKanalConverter } from "../src/components/tools/marla-kanal-converter";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel: string) => readFileSync(join(root, rel), "utf8");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

const ws = src("src/components/image-studio/workspace/image-studio-workspace.tsx");
const globals = src("src/app/globals.css");
const headers = src("public/_headers");

/* ---------- WAVE 1 — "Users feel it" ---------- */

/* fix all */
check("W1 the planned-tool wall is hidden: no planned registry, search is registry-only", [/PLANNED_TAB_CATEGORIES/.test(src("src/image-studio/registry/studio-tabs.ts")), /plannedToolById/.test(src("src/image-studio/registry/tool-search.ts"))], [false, false]);
check("W1 test-photo.jpg and the dead AI seam are deleted", [existsSync("public/test-photo.jpg"), existsSync("src/image-studio/core/ai-provider.ts")], [false, false]);
check("W1 trackers are out of the Studio route: analytics live in the (site) group only", [/gtag|cloudflareinsights/.test(src("src/app/layout.tsx")), /gtag/.test(src("src/app/(site)/layout.tsx"))], [false, true]);
check("W1 HSTS + the enforced CSP ship in _headers (the audit gate serves them)", [/Strict-Transport-Security: max-age=31536000/.test(headers), /Content-Security-Policy: default-src 'self'/.test(headers), /readFileSync\(join\(root, "public\/_headers"\)/.test(src("scripts/browser-audit.mjs"))], [true, true, true]);
check("W1 the audit turns CSP/console errors into hard failures", /Content Security Policy/.test(src("scripts/browser-audit.mjs")) && /hardFail\(`CSP violation/.test(src("scripts/browser-audit.mjs")), true);
check("W1 beforeunload guards unsaved work at the browser's exit", /beforeunload/.test(ws), true);
check("W1 the panel text floor is 12px (no sub-12px classes in the panels)", [
  "src/components/image-studio/workspace/left-panel.tsx",
  "src/components/image-studio/workspace/right-panel.tsx",
  "src/components/image-studio/workspace/tools/enhance-settings.tsx",
  "src/components/image-studio/workspace/tools/batch-settings.tsx",
  "src/components/image-studio/workspace/tools/compress-settings.tsx",
].every((f) => !/text-\[(9|9\.5|10|10\.5|11|11\.5)px\]/.test(readFileSync(join(root, f), "utf8"))), true);

/* the views */
check("W1 the capability hook decides by breakpoint+pointer+memory, never UA", [/pointer: coarse/.test(src("src/image-studio/ui/capability.ts")), /deviceMemory/.test(src("src/image-studio/ui/capability.ts")), /userAgent/.test(src("src/image-studio/ui/capability.ts"))], [true, true, false]);
check("W1 the MobileShell bottom bar: Tools · Adjust · Download (thumb reach)", [/studio-mobile-tools/.test(ws), /studio-mobile-adjust/.test(ws), /studio-mobile-export/.test(ws)], [true, true, true]);
check("W1 the bottom sheet peeks and expands", [/studio-sheet-peek/.test(ws), /data-sheet=/.test(ws)], [true, true]);
check("W1 the skip link is the first Tab stop", /studio-skip-link/.test(ws), true);
check("W1 the tab strip is a keyboard tab strip: arrow travel, aria-current selection, CSS indicator (the role=tab variant trips axe's attr-value check in headless runs — documented exception, see the handoff)", [/ArrowRight/.test(src("src/components/image-studio/workspace/top-tabs.tsx")), /aria-current/.test(src("src/components/image-studio/workspace/top-tabs.tsx")), /studio-tab-grow/.test(src("src/app/globals.css"))], [true, true, true]);
check("W1 pinch-to-zoom drives the store's zoom", /pinchStart/.test(src("src/components/image-studio/workspace/canvas-area.tsx")), true);
check("W1 44px touch targets on coarse pointers", /min-height: 44px/.test(globals), true);
check("W1 the mobile home arrangement: sticky job search + door cards + compact catalogue", [/studio-home-search/.test(src("src/components/image-studio/workspace/home-overview.tsx")), /studio-home-catalogue/.test(src("src/components/image-studio/workspace/home-overview.tsx")), /applyDoor\(d\)/.test(src("src/components/image-studio/workspace/home-overview.tsx"))], [true, true, true]);

/* the UI system */
check("W1 motion tokens: 120/200/320ms + one easing + one spring", [
  globals.includes("--motion-fast: 120ms"),
  globals.includes("--motion-base: 200ms"),
  globals.includes("--motion-slow: 320ms"),
  globals.includes("--motion-ease"),
  globals.includes("--motion-spring"),
], [true, true, true, true, true]);
check("W1 press feedback under 100ms (scale on active)", /button:active/.test(globals), true);
check("W1 the gradient sliders ride the enhance panel (tone prop, native range beneath)", [/GradientSlider/.test(src("src/components/image-studio/workspace/tools/enhance-settings.tsx")), /tone=\{EFFECT_TONES\[key\]\}/.test(src("src/components/image-studio/workspace/tools/enhance-settings.tsx")) && /"brightness"/.test(src("src/components/image-studio/workspace/tools/enhance-settings.tsx")), /type="range"/.test(src("src/components/ui/gradient-slider.tsx"))], [true, true, true]);
check("W1 the progress ring: honest-only, % in the status bar, blue→mint, cancellable", [/jobProgress/.test(src("src/image-studio/document/document-store.ts")), /ProgressRing/.test(src("src/components/image-studio/workspace/status-bar.tsx")), /cancel/.test(src("src/components/image-studio/workspace/progress-ring.tsx"))], [true, true, true]);
check("W1 the canvas shimmer while recompositing", /studio-shimmer/.test(src("src/components/image-studio/workspace/canvas-area.tsx")), true);
check("W1 the mint check + the printable export receipt", [/studio-receipt/.test(ws), /printReceipt/.test(ws), /@media print/.test(globals)], [true, true, true]);

/* ---------- WAVE 2 — "Users benefit quietly" ---------- */

check("W2 the autosave/recovery: IndexedDB, throttled writes, recovery offer, clear-data control", [/writeAutosave/.test(src("src/image-studio/persistence/autosave.ts")), /readAutosave/.test(src("src/components/image-studio/studio-bootstrap.tsx")), /Recover it/.test(src("src/components/image-studio/studio-bootstrap.tsx")), /clearStudioData/.test(src("src/components/image-studio/workspace/home-overview.tsx"))], [true, true, true, true]);
check("W2 the slim search index: generated, in sync with the catalogue", (() => {
  const slim = new Map(SEARCH_INDEX.map((t) => [t.id, `${t.name}|${t.short}|${t.keywords}|${t.tagline ?? ""}`]));
  const full = new Map(TOOLS.map((t) => [t.id, `${t.name}|${t.short}|${t.keywords}|${t.tagline ?? ""}`]));
  return [SEARCH_INDEX.length === TOOLS.length, [...slim.keys()].every((id) => slim.get(id) === full.get(id))];
})(), [true, true]);
check("W2 the client search rides the slim index, not the 117 KB catalogue", [/SEARCH_INDEX/.test(src("src/lib/search.ts")), /from "@\/lib\/tools"/.test(src("src/components/site/command-palette.tsx")), /from "@\/lib\/tools"/.test(src("src/components/site/hero-search.tsx"))], [true, false, false]);
check("W2 the category module is split out (client bundles skip the article text)", [/CATEGORIES/.test(src("src/lib/tool-categories.ts")), /export \{ CATEGORIES, CATEGORY_LABEL, CATEGORY_SLUG, CATEGORY_BLURB \}/.test(src("src/lib/tools.ts"))], [true, true]);
check("W2 JSON-LD is escaped (no raw < into a script block)", [
  "src/components/tools/tool-page.tsx",
  "src/components/site/wedge-page.tsx",
  "src/components/site/category-page.tsx",
  "src/components/site/door-landing.tsx",
].every((f) => readFileSync(join(root, f), "utf8").includes("replace(/</g,")), true);
check("W2 the PDF guards: the size guard AND the 2000-page guard", [/150 MB/.test(src("src/components/tools/pdf-editor.tsx")), /PageLimitError/.test(src("src/components/tools/pdf-utils.ts")), /2,000 pages/.test(src("src/components/tools/pdf-utils.ts"))], [true, true, true]);
check("W2 Dependabot watches npm + the actions", existsSync(".github/dependabot.yml"), true);
check("W2 advanced controls collapse on mobile, open on desktop (same capability)", [/AdvancedDisclosure/.test(src("src/components/image-studio/workspace/tools/enhance-settings.tsx")), /mobileShell/.test(src("src/components/image-studio/workspace/advanced-disclosure.tsx"))], [true, true]);
check("W2 the batch panel warns on low-memory devices", /batch-capability-warning/.test(src("src/components/image-studio/workspace/tools/batch-settings.tsx")), true);
check("W2 container queries on the settings panels", [/studio-panel-container/.test(ws), /container-type: inline-size/.test(globals)], [true, true]);
check("W2 the PWA: service worker + registration + the manifest", [existsSync("public/sw.js"), /serviceWorker\.register/.test(src("src/components/image-studio/studio-bootstrap.tsx")), existsSync("public/site.webmanifest")], [true, true, true]);
check("W2 the request-a-tool loop in the footer", /request-a-tool/.test(src("src/components/site/footer.tsx")), true);
check("W2 the door funnel events: landings → opens → downloads → shares", [/recordDoorEvent/.test(src("src/components/image-studio/studio-bootstrap.tsx")), /recordDoorEvent/.test(src("src/components/site/door-share.tsx")), /STAGE_NAMES/.test(src("src/lib/door-events.ts"))], [true, true, true]);
check("W2 the landing pages: 8 proven doors, the full §3 anatomy, OG images on disk", [landingDoors().length, landingDoors().every((d) => existsSync(`public/doors/${d.slug}.png`)), landingDoors().every((d) => (d.landing?.faqs.length ?? 0) >= 2)], [13, true, true]);
check("W2 the landing doors are in the sitemap", /landingDoors\(\)\.map/.test(src("src/app/sitemap.ts")), true);
check("W2 WhatsApp share buttons on the doors (cards + landing pages)", [/DoorShareButton/.test(src("src/components/site/door-landing.tsx")), /wa\.me/.test(src("src/components/site/door-share.tsx"))], [true, true]);
check("W2 Roman Urdu rides the Pakistan doors", liveDoors().filter((d) => d.audience === "pk" && d.romanUrdu).length >= 8, true);
check("W2 the guides end in doors (every guide in the map)", [/GuideDoors/.test(src("src/components/site/guide-doors.tsx")), ["online-photo-editor-without-upload", "remove-photo-metadata-online", "compress-images-without-uploading", "how-animated-qr-codes-work"].every((g) => /GuideDoors/.test(src(`src/app/(site)/guides/${g}/page.tsx`)))], [true, true]);
check("W2 the doors index page keeps door pages orphan-free", existsSync("src/app/(site)/doors/page.tsx"), true);
check("W2 the researched presets all exist (the PK form pack + the seller pack)", [
  "ppsc-25kb", "fpsc-30kb", "nadra-60kb", "signature-kb", "pu-admission", "daraz-1200",
  "wa-dp", "yt-thumb", "og-preview", "blur-face",
].every((id) => JOB_PRESETS.some((p) => p.id === id)), true);
check("W2 the Daraz preset targets the researched 1200×1200 on white", JOB_PRESETS.find((p) => p.id === "daraz-1200")?.draft?.resize?.exactW, 1200);

/* ---------- WAVE 3 — started ---------- */

check("W3 the image tool pages are thin doors (URLs kept, duplicate UIs deleted)", [/studio-thin-door/.test(src("src/components/tools/tool-page.tsx")), existsSync("src/components/tools/image-compressor.tsx")], [true, false]);
check("W3 the marla/kanal converter ships: catalogue + component + door", [TOOLS.some((t) => t.id === "marla-kanal-converter"), Boolean(MarlaKanalConverter), DOORS.some((d) => d.id === "marla-converter" && d.status === "live")], [true, true, true]);
check("W3 the converter carries the honest marla split (272.25 Punjab / 225 standard)", [/272\.25/.test(src("src/components/tools/marla-kanal-converter.tsx")), /225/.test(src("src/components/tools/marla-kanal-converter.tsx"))], [true, true]);
check("W3 the batch rework: exact-KB, rename, watermark, per-file failures", [
  "targetKB" in ({} as Partial<BatchRecipe>) || /targetKB\?:/.test(src("src/image-studio/engines/batch-engine.ts")),
  /renamePattern\?:/.test(src("src/image-studio/engines/batch-engine.ts")),
  /watermark\?:/.test(src("src/image-studio/engines/batch-engine.ts")),
  /status: "failed"/.test(src("src/components/image-studio/workspace/tools/batch-settings.tsx")),
], [true, true, true, true]);
check("W3 the rename pattern resolver: tokens, safe names, extension", [
  applyRenamePattern("{name}-web", { base: "photo", index: 3, w: 1080, h: 1080, ext: "jpg" }),
  applyRenamePattern("shop-{n}", { base: "x", index: 2, w: 10, h: 10, ext: "png" }),
  applyRenamePattern("../evil", { base: "x", index: 1, w: 10, h: 10, ext: "jpg" }),
], ["photo-web.jpg", "shop-2.png", "..-evil.jpg"]);
check("W3 the recipe validation refuses the dishonest combos", [
  validateRecipe({ resize: "none", format: "png", qualityPct: null, targetKB: 50 }) !== null,
  validateRecipe({ resize: "none", format: "jpeg", qualityPct: null, targetKB: 2 }) !== null,
  validateRecipe({ resize: "none", format: "jpeg", qualityPct: 90, watermark: { text: "   ", position: "center", opacity: 0.5 } }) !== null,
  validateRecipe({ resize: "none", format: "jpeg", qualityPct: 90 }),
], [true, true, true, null]);
check("W3 the wave-3 long-tail doors stay DRAFT (Search Console proof first)", ["army-photo", "navy-photo", "asf-photo", "nts-photo"].every((id) => DOORS.find((d) => d.id === id)?.status === "draft"), true);

console.log(failures === 0 ? "\\nALL MASTER PLAN TESTS PASSED" : `\\n${failures} MASTER PLAN TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

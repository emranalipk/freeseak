/* FreeSeak v1.16.08 — the feature-gates suite
 * run with: bun scripts/test-feature-gates.ts
 * The owner's three decisions, pinned:
 *   1. a gated option stays VISIBLE (badge), it is not hidden;
 *   2. the owner's ?open= private preview unlocks the workshop tools
 *      for that browser (hash-embedded key, off switch, URL cleanup);
 *   3. "live" is strict — every studio tool carries an EXPLICIT gate,
 *      audited end-to-end before it reads live.
 * Plus the contract the whole system exists for: a door, a catalogue
 * card, a search result, a sitemap entry, a landing grid row and a
 * deep link can never open a tool the gates hold back. The synthetic
 * section flips a real gate to "soon" in memory, proves every entrance
 * closes, and restores it — nothing gated ships. */
import { IMAGE_TOOL_DEFINITIONS } from "../src/image-studio/registry/tool-registry";
import {
  STUDIO_TOOL_GATES,
  studioToolGate,
  siteToolGate,
  gateAllows,
  gateLabel,
  isOwnerKey,
  ownerQueryAction,
  searchWithoutOwnerParam,
  storedFlagUnlocks,
  OWNER_KEY_SHA256,
  OWNER_QUERY_PARAM,
  OWNER_STORAGE_KEY,
  OWNER_OFF_VALUE,
} from "../src/lib/feature-gates";
import { DOORS, liveDoors, gatedDoors, doorGate } from "../src/lib/doors";
import { studioImageTools, studioWorkspaceTool } from "../src/lib/studio";
import { searchAllTools } from "../src/lib/search";
import { useOwnerMode } from "../src/image-studio/ui/owner-mode";
import { applyJobToStudio } from "../src/image-studio/doors/apply-door";
import { readFileSync } from "node:fs";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const src = (rel: string) => readFileSync(rel, "utf8");

/* 1 — the strict rule: explicit gates only */
check("every studio tool carries an EXPLICIT gate (a new tool lands gated, never live-by-default)", IMAGE_TOOL_DEFINITIONS.every((t) => typeof STUDIO_TOOL_GATES[t.id] === "string"), true);
check("gates use the owner's vocabulary, nothing else", Object.values(STUDIO_TOOL_GATES).every((g) => ["live", "beta", "soon"].includes(g)), true);
check("an id outside the map reads SOON (unaudited = closed)", [studioToolGate("selection-rectangle"), studioToolGate("tool-that-never-was")], ["live", "soon"]);
check("non-image catalogue tools read live (their completeness is their pages')", ["edit-pdf", "percentage-calculator", "word-counter", "qr-generator"].every((id) => siteToolGate(id) === "live"), true);
check("the v1.16.08 strict audit: every shipped studio tool is live (nothing hidden today)", IMAGE_TOOL_DEFINITIONS.filter((t) => studioToolGate(t.id) !== "live").map((t) => t.id), []);

/* 2 — the gate logic (pure) */
check("gateAllows: live and beta open for everyone, soon only for the owner's preview", [
  gateAllows("live", false), gateAllows("live", true),
  gateAllows("beta", false), gateAllows("beta", true),
  gateAllows("soon", false), gateAllows("soon", true),
], [true, true, true, true, false, true]);
check("gateLabel: live shows nothing, beta says Beta, soon says Coming soon", [gateLabel("live"), gateLabel("beta"), gateLabel("soon")], [null, "Beta", "Coming soon"]);

/* 3 — the owner's private door (the key itself is NOT in this repo) */
check("the stored key hash is a sha-256 hex digest", /^[0-9a-f]{64}$/.test(OWNER_KEY_SHA256), true);
check("the bundle holds a HASH, not a key: the hash never unlocks as itself", await isOwnerKey(OWNER_KEY_SHA256), false);
check("a wrong key unlocks nothing", await isOwnerKey("not-the-key"), await Promise.resolve(false));
check("empty and non-string candidates fail closed", [await isOwnerKey(""), await isOwnerKey(null), await isOwnerKey(42)], [false, false, false]);
check("the storage flag only accepts the exact unlock value", ["1", "0", "", "true", null].map(storedFlagUnlocks), [true, false, false, false, false]);
check("?open=off is the off switch, other values are key attempts, no param is no business", [
  ownerQueryAction("?tool=compress-image&open=off"),
  ownerQueryAction("?open=some-key"),
  ownerQueryAction("?tool=compress-image"),
  ownerQueryAction(""),
], ["off", "attempt", null, null]);
check("the off value is exactly the documented constant", OWNER_OFF_VALUE, "off");
check("searchWithoutOwnerParam strips the private door and keeps the job", [
  searchWithoutOwnerParam("?tool=compress-image&open=key123"),
  searchWithoutOwnerParam("?open=off"),
  searchWithoutOwnerParam("?tool=compress-image&kb=50"),
], ["?tool=compress-image", "", "?tool=compress-image&kb=50"]);
check("the private-door param is named 'open' and the flag lives in localStorage", [OWNER_QUERY_PARAM, OWNER_STORAGE_KEY], ["open", "freeseak.owner-preview"]);

/* 4 — doors honour the gates */
check("doorGate: image doors answer to their tool's gate, other studios answer 'live'", [doorGate({ studio: "image", tool: "enhance-image" } as never), doorGate({ studio: "pdf", tool: "merge-pdf" } as never)], ["live", "live"]);
check("every LIVE door opens: no live door points at a soon tool (the system's core rule)", liveDoors().every((d) => doorGate(d) !== "soon"), true);
check("the live/gated partition is exact for every live-status door", DOORS.filter((d) => d.status === "live").every((d) => liveDoors().includes(d) !== gatedDoors().includes(d)), true);
check("the v1.16.08 audit pinned: zero doors are gated shut today", gatedDoors().map((d) => d.id), []);
check("draft doors never leak into either list", DOORS.filter((d) => d.status !== "live").every((d) => !liveDoors().includes(d) && !gatedDoors().includes(d)), true);

/* 5 — the landing grid joins the gate */
check("studioImageTools carries the gate on every joined record", studioImageTools().every((t) => t.gate === siteToolGate(t.id)), true);
check("the studio's eleven landing records are all live today", studioImageTools().filter((t) => t.gate !== "live").map((t) => t.id), []);
check("the default workspace tool is gate-open", gateAllows(studioWorkspaceTool().gate, false), true);

/* 6 — search never routes to a workshop notice (synthetic flip) */
const probe = searchAllTools("compress image").results.map((t) => t.id);
check("search finds the compress tool while it is live", probe.includes("compress-image"), true);
{
  const keep = STUDIO_TOOL_GATES["compress-image"];
  STUDIO_TOOL_GATES["compress-image"] = "soon";
  const strict = searchAllTools("compress image").results.map((t) => t.id);
  const loose = searchAllTools("compress").results.map((t) => t.id);
  check("a soon tool drops out of strict results", strict.includes("compress-image"), false);
  check("a soon tool drops out of loose results too", loose.includes("compress-image"), false);
  check("search still finds the OTHER live tools (resize untouched by the flip)", searchAllTools("resize image").results.map((t) => t.id).includes("resize-image"), true);
  const doors = liveDoors().filter((d) => d.tool === "compress-image").map((d) => d.id);
  check("the door of a soon tool closes (compress-to-kb stops being offered)", doors.includes("compress-to-kb"), false);
  const gated = gatedDoors().map((d) => d.id);
  check("the closed door becomes a VISIBLE gated card (decision 1: badge, not hidden)", gated.includes("compress-to-kb"), true);
  const landing = studioImageTools().find((t) => t.id === "compress-image");
  check("the landing grid flips to Coming soon with the same one word", landing?.gate, "soon");
  check("siteToolGate reads the flip everywhere (tool page, sitemap filter, index rows)", siteToolGate("compress-image"), "soon");
  /* the deep-link refusal on the REAL store */
  useOwnerMode.getState().lock();
  const refused = applyJobToStudio({ doorId: "query:test", title: "t", toolId: "compress-image", presetId: "kb-20", params: {} });
  check("a soon tool refuses the deep link with reason 'gate'", refused, { ok: false, reason: "gate" });
  useOwnerMode.getState().unlock();
  const opened = applyJobToStudio({ doorId: "query:test", title: "t", toolId: "compress-image", presetId: "kb-20", params: {} });
  check("the owner's unlocked preview opens the same deep link", opened, { ok: true });
  useOwnerMode.getState().lock();
  STUDIO_TOOL_GATES["compress-image"] = keep;
  check("the synthetic flip restores cleanly", studioToolGate("compress-image"), "live");
}

/* 7 — the UI surfaces read the gates (source contracts) */
check("the left panel lists gated tools WITH the badge and refuses soon", [/data-gate=\{gate\}/.test(src("src/components/image-studio/workspace/left-panel.tsx")), /studio-tool-row-gate/.test(src("src/components/image-studio/workspace/left-panel.tsx")), /disabled=\{!open\}/.test(src("src/components/image-studio/workspace/left-panel.tsx"))], [true, true, true]);
check("the tab auto-select lands on the first tool the gates OPEN", /gateAllows\(studioToolGate\(t\.id\), ownerUnlocked\(\)\)/.test(src("src/components/image-studio/workspace/top-tabs.tsx")), true);
check("the home overview badges quick actions and the mobile catalogue", [/studioToolGate\(door\.tool\)/.test(src("src/components/image-studio/workspace/home-overview.tsx")), /gateAllows\(gate, ownerOk\)/.test(src("src/components/image-studio/workspace/home-overview.tsx"))], [true, true]);
check("the status bar carries the owner-preview chip", /studio-status-owner/.test(src("src/components/image-studio/workspace/status-bar.tsx")), true);
check("the bootstrap resolves ?open= before the arrival reads the gates", [/ownerQueryAction/.test(src("src/components/image-studio/studio-bootstrap.tsx")), /isOwnerKey/.test(src("src/components/image-studio/studio-bootstrap.tsx")), /searchWithoutOwnerParam/.test(src("src/components/image-studio/studio-bootstrap.tsx"))], [true, true, true]);
check("the arrival waits for the owner resolution, then reports a gate refusal gently", [/ownerResolved/.test(src("src/components/image-studio/workspace/image-studio-workspace.tsx")), /still in the workshop/.test(src("src/components/image-studio/workspace/image-studio-workspace.tsx"))], [true, true]);
check("the deep-link contract strips the private param from door params", /OWNER_QUERY_PARAM/.test(src("src/lib/doors.ts")), true);
check("the doors grid renders closed doors as visible Coming-soon cards", [/gatedDoorsForAudience/.test(src("src/components/site/doors-grid.tsx")), /In the workshop/.test(src("src/components/site/doors-grid.tsx"))], [true, true]);
check("the studio entity page badges gated landing records without linking them", [/GateBadge gate=\{t\.gate\}/.test(src("src/components/image-studio/studio-page.tsx")), /t\.gate === "soon"/.test(src("src/components/image-studio/studio-page.tsx"))], [true, true]);
check("the tool page of a soon tool serves the workshop notice with noindex", [/siteToolGate\(id\) === "soon"/.test(src("src/app/(site)/tools/[id]/page.tsx")), /robots: \{ index: false, follow: true \}/.test(src("src/app/(site)/tools/[id]/page.tsx")), /tool-page-gated/.test(src("src/app/(site)/tools/[id]/page.tsx"))], [true, true, true]);
check("the sitemap keeps gated tools out (noindex pages never enter it)", /siteToolGate\(t\.id\) !== "soon"/.test(src("src/app/sitemap.ts")), true);
check("the catalogue's category page and the numbered index badge gated tools", [/siteToolGate/.test(src("src/components/site/category-page.tsx")), /siteToolGate/.test(src("src/components/site/tool-index.tsx"))], [true, true]);
check("the client search filters soon tools at serve time (the index stays catalogue-complete)", [/siteToolGate/.test(src("src/lib/search.ts")), !/siteToolGate/.test(src("scripts/gen-search-index.ts"))], [true, true]);
check("the doors/landing split honours the gates through liveDoors alone (drafts + gated generate nothing)", /doorGate\(d\) !== "soon"/.test(src("src/lib/doors.ts")), true);
check("the gate module is pure (no React, no browser interfaces — the dependency rule)", !/"use client"|from "react"|from "zustand"/.test(src("src/lib/feature-gates.ts")), true);

/* 8 — the badge component exists once and is shared */
check("one GateBadge component serves every server-side grid", [
  /GateBadge/.test(src("src/components/site/doors-grid.tsx")),
  /GateBadge/.test(src("src/components/site/category-page.tsx")),
  /GateBadge/.test(src("src/components/site/tool-index.tsx")),
  /GateBadge/.test(src("src/components/image-studio/studio-page.tsx")),
], [true, true, true, true]);

console.log(failures === 0 ? "\nALL FEATURE GATES TESTS PASSED" : `\n${failures} FEATURE GATES TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

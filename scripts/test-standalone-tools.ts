/* FreeSeak v1.16.12b — the standalone-tools regression suite
 * run with: bun scripts/test-standalone-tools.ts
 *
 * Pins the crash class the owner hit on 22 Dec 2026: six settings panels
 * (compress, convert, resize, crop, passport + batch's provider) assumed
 * the old workspace's "panels only mount after a photo is open" rule, so
 * the standalone pages — which mount the panel immediately — threw
 * "Cannot read properties of null" inside Next's bare error screen.
 *
 * Two layers of CI protection:
 *   1. THIS suite (bun, server-render): the shared host renders for every
 *      image tool, the intake guard mounts, every panel is registered,
 *      and ToolSettingsHost renders each panel's REAL component under the
 *      StudioCoreProvider at the store's initial state — the exact tree
 *      a browser mounts at intake. A panel that dereferences a null
 *      document fails HERE.
 *   2. The browser-audit gate sweeps ALL eleven tool pages with console
 *      errors as HARD FAILURES (added in v1.16.12b) — the gate that was
 *      impossible to run in the crash's build environment now covers
 *      every tool page in a real browser.
 *
 * NOTE on zustand v5 SSR: server snapshots always return the store's
 * INITIAL state (selectedToolId "home"), so the full host's right panel
 * renders HomeOverview here — that is why the panel contract is proven
 * by rendering ToolSettingsHost directly (toolId is a prop there), not
 * through the store.
 */
import { renderToString } from "react-dom/server";
import { createElement } from "react";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

const { IMAGE_TOOL_IDS, IMAGE_TOOL_DEFINITIONS } = await import(
  "../src/image-studio/registry/tool-registry"
);
const { StandaloneImageToolHost } = await import(
  "../src/components/image-studio/standalone/standalone-host"
);
const { ToolSettingsHost, SETTINGS_COMPONENTS } = await import(
  "../src/components/image-studio/workspace/tool-settings-host"
);
const { StudioCoreProvider } = await import("../src/image-studio/core/bridge");

/* 1 — the catalogue and the registry agree (eleven tools, all registered) */
const catalogueImageTools = IMAGE_TOOL_DEFINITIONS
  .map((t) => t.id)
  .filter((id) => !id.startsWith("selection-"));
check("the registry hosts exactly the catalogue's eleven image tools", catalogueImageTools, IMAGE_TOOL_IDS);
check("every image tool has a registered settings panel", catalogueImageTools.filter((id) => !SETTINGS_COMPONENTS[id]), []);

/* 2 — every standalone page renders at intake without throwing (the frame,
      the uniform start card, the pinned Download) */
const renderErrors: { id: string; error: string }[] = [];
const markup: Record<string, string> = {};
for (const id of catalogueImageTools) {
  try {
    markup[id] = renderToString(createElement(StandaloneImageToolHost, { toolId: id }));
  } catch (err) {
    renderErrors.push({ id, error: err instanceof Error ? err.message : String(err) });
  }
}
check("all eleven tool pages render at intake without throwing", renderErrors, []);
check("every page renders the uniform tool frame", catalogueImageTools.filter((id) => !markup[id]?.includes(`data-tool="${id}"`)), []);
check("every page renders the intake start card", catalogueImageTools.filter((id) => !markup[id]?.includes("standalone-start-state")), []);
check("every page renders the pinned Download button (the tool bar's mobile export; the panel copy mounts with the tool)", catalogueImageTools.filter((id) => !markup[id]?.includes("standalone-mobile-export")), []);
/* branding is grepped from the BUILT output in the release report — SSR
   renders the dormant HomeOverview block, which no browser ever shows */

/* 3 — the panel contract: each tool's REAL settings component renders
      under the StudioCoreProvider at the store's initial state — the tree
      the browser mounts the moment the page loads. The six document-
      needing panels show the shared intake state (the fix); a new panel
      that dereferences a null document throws HERE, in CI. */
const panelErrors: { id: string; error: string }[] = [];
const panelMarkup: Record<string, string> = {};
for (const id of catalogueImageTools) {
  try {
    panelMarkup[id] = renderToString(
      createElement(
        StudioCoreProvider,
        null,
        createElement(ToolSettingsHost, { toolId: id }),
      ),
    );
  } catch (err) {
    panelErrors.push({ id, error: err instanceof Error ? err.message : String(err) });
  }
}
check("every settings host renders under the core provider (batch included)", panelErrors, []);
check(
  "document-needing panels show the shared intake state before a photo opens",
  ["compress-image", "resize-image", "convert-image", "crop-image", "passport-photo"].filter(
    (id) => !panelMarkup[id]?.includes("studio-panel-intake"),
  ),
  [],
);
check("batch mounts its own multi-file panel without a document", panelMarkup["batch-image"]?.includes("studio-panel-batch") ?? false, true);
check("enhance mounts its panel at intake (it is document-safe)", panelMarkup["enhance-image"]?.includes("studio-panel-enhance") ?? false, true);

console.log(failures === 0 ? "\nALL STANDALONE TOOL TESTS PASSED" : `\n${failures} STANDALONE TOOL TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

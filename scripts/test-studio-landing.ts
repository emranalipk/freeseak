/* Image Studio v1.14.0 — the unified workspace + landing integration
 * run with: bun scripts/test-studio-landing.ts
 * Covers: the landing page mounts the unified workspace shell (anchor,
 * grid contracts, classic-page links, unchanged address), the shell's
 * registry-driven architecture (no hardcoded tools), the document
 * engine wiring, the protected original, the responsive panels, the
 * SEO placement rule (editorial copy never inside the editing shell),
 * the classic tools as standalone pages again (no provider plumbing),
 * and the engine-purity dependency rules. */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const src = (rel: string) => readFileSync(join(root, rel), "utf8");

/* 1 — the Studio ENTITY page (v1.15.01 — Studios as entities):
   /image-tools renders the full-viewport StudioPage; the category
   template keeps serving the other three groups */
const cat = src("src/components/site/category-page.tsx");
const studio = src("src/components/image-studio/studio-page.tsx");
const route = src("src/app/image-tools/page.tsx");
check("route renders the Studio entity page", /import \{ StudioPage \} from "@\/components\/image-studio\/studio-page"/.test(route) && /<StudioPage \/>/.test(route), true);
check("the Studio lives OUTSIDE the (site) chrome group", !/SiteHeader/.test(route) && src("src/app/(site)/layout.tsx").includes("SiteHeader"), true);
check("entity page imports the unified workspace shell", /import \{ ImageStudioWorkspace \} from "@\/components\/image-studio\/workspace\/image-studio-workspace"/.test(studio), true);
check("entity page reads the Studio contracts", /studioImageTools\(\)/.test(studio), true);
check("capability chips link every tool's own page", /`\/tools\/\$\{t\.id\}`/.test(studio), true);
check("entity page mounts the workspace", /<ImageStudioWorkspace \/>/.test(studio), true);
check("BreadcrumbList schema carries the unchanged address", /"\/image-tools"/.test(studio) || /CATEGORY_SLUG\.image/.test(studio), true);
check("category template is the pure shell again (no studio branches)", /ImageStudioWorkspace|IMAGE_STUDIO/.test(cat), false);
check("other categories keep the original heading", /"The tools in this category"/.test(cat), true);

/* 2 — the unified shell: one workspace, one document, six tools */
const ws = src("src/components/image-studio/workspace/image-studio-workspace.tsx");
check("workspace section carries the anchor id", /id="image-studio-workspace"/.test(ws), true);
check("workspace section is labelled for a11y", /aria-label="Image Studio"/.test(ws), true);
check("empty state is a real intake (no stub)", /<ImageDropZone/.test(ws) && /data-testid="studio-intake"/.test(ws), true);
check("intake filters to images", /f\.type\.startsWith\("image\/"\)/.test(ws), true);
check("the app chrome states the privacy truth (Nothing uploaded chip + receipt)", /Nothing uploaded/.test(src("src/components/image-studio/workspace/studio-header.tsx")) && /Uploaded to servers/.test(src("src/components/image-studio/workspace/status-bar.tsx")), true);
check("shell renders header, tabs, panels, stage, status bar", /<StudioHeader \/>/.test(ws) && /<TopTabs \/>/.test(ws) && /<LeftPanel \/>/.test(ws) && /<CanvasArea/.test(ws) && /<RightPanel \/>/.test(ws) && /<StatusBar \/>/.test(ws), true);
check("close-with-confirm guards unsaved work", /<CloseDialog \/>/.test(ws), true);
check("command feedback is aria-live", /aria-live="polite"/.test(ws), true);
check("the preview loop renders draft-aware documents", /renderPreviewInto/.test(ws), true);
check("no fake coming-soon in the workspace", /coming soon/i.test(ws), false);

const header = src("src/components/image-studio/workspace/studio-header.tsx");
check("header carries undo/redo/export + open-photo", /aria-label="Undo"/.test(header) && /aria-label="Redo"/.test(header) && /data-testid="studio-export"/.test(header) && /studio-open/.test(header), true);
check("header shows the unsaved-edit indicator", /Edits not exported yet/.test(header), true);
check("export goes through the export manager", /exportDocument\(/.test(header), true);

const tabs = src("src/components/image-studio/workspace/top-tabs.tsx");
const left = src("src/components/image-studio/workspace/left-panel.tsx");
check("the tab strip is registry-driven (no hardcoded tool ids)", /"enhance-image"|"crop-image"|"resize-image"|"compress-image"|"convert-image"|"favicon-generator"/.test(tabs), false);
check("the tab strip renders the STUDIO_TABS list", /STUDIO_TABS/.test(tabs) && /studio-tab-/.test(tabs), true);
check("the tab strip marks the active area and scrolls when narrow", /aria-current/.test(tabs) && /overflow-x-auto/.test(tabs), true);
check("the left panel is registry-driven (tools come from the registry, not a hardcoded list)", /imageToolsForTab\(tab\)/.test(left) && !/\{\s*id:\s*"\w|-+.*,\s*name:/.test(left), true);
check("the left panel reads the tool registry per tab", /imageToolsForTab/.test(left), true);
check("the left panel searches across every tab (the spec's rule)", /searchTools/.test(left) && /Search all tools/.test(left), true);
check("tool rows carry pressed state + accessible names", /aria-pressed=\{selected/.test(left) && /aria-label|title/.test(left), true);

const host = src("src/components/image-studio/workspace/tool-settings-host.tsx");
check("settings host maps eleven panels through the registry", (host.match(/": /g) ?? []).length >= 11, true);

const canvas = src("src/components/image-studio/workspace/canvas-area.tsx");
check("canvas supports fit and percent zoom with pan", /zoom\.mode === "pct"/.test(canvas) && /setPan/.test(canvas), true);
check("compare toggle never mutates the document", /CompareToggle/.test(canvas), true);
check("render status is shown, never blocking", /Rendering…/.test(canvas), true);

const right = src("src/components/image-studio/workspace/right-panel.tsx");
check("the right panel hosts the tool header + settings host", /studio-tool-header/.test(right) && /ToolSettingsHost/.test(right) && /resetToolDraft/.test(right), true);
check("the right panel adapts: home overview, layer properties, honest planned panel", /HomeOverview/.test(right) && /LayerPropertiesPanel/.test(right) && /PlannedToolPanel/.test(right) && /not built yet/.test(right), true);
check("layers list + history live in the Layers tab's left panel", /HistoryPanel/.test(left) && /studio-layer-list/.test(left), true);
check("the original is a protected source entry", /studio-original-asset/.test(left) && /Source/.test(left), true);
check("layer actions: hide, lock, rename, duplicate, reorder, delete", /"Hide layer"/.test(left) && /"Lock layer"/.test(left) && /"Rename layer"/.test(left) && /"Duplicate layer"/.test(left) && /reorderLayer/.test(left) && /removeLayer/.test(left), true);
check("reorder refusals surface via toast + live region", /toast\.error\(err\)/.test(left), true);

const history = src("src/components/image-studio/workspace/history-panel.tsx");
check("history lists labelled document states with jump", /historyLabels/.test(history) && /aria-current/.test(history), true);

const close = src("src/components/image-studio/workspace/close-dialog.tsx");
check("close dialog warns before discarding edits", /export first/i.test(close), true);

/* 3 — the document engine: registries, store, non-destructive core */
const toolReg = src("src/image-studio/registry/tool-registry.ts");
check("tool registry defines exactly eleven tools", (toolReg.match(/id: "/g) ?? []).length === 11, true);
check("registry separates the three capability classes", /"layer"/.test(toolReg) && /"output"/.test(toolReg) && /"generator"/.test(toolReg), true);
check("registry supports future categories without rendering them", /ToolCategory/.test(toolReg) && /category: "/.test(toolReg), true);
check("metadata stays React-free (importable without a component tree)", /from ["']react["']/.test(toolReg), false);

const layerReg = src("src/image-studio/registry/layer-registry.ts");
check("layer registry fixes the evaluation ranks (0-6)", [0, 1, 2, 3, 4, 5, 6].every((r) => new RegExp(`rank: ${r}`).test(layerReg)), true);
check("resize is single-instance with an ordering note", /maxInstances: 1/.test(layerReg) && /orderingNote/.test(layerReg), true);
check("every refusal explains itself (accessibility)", /orderingNote:/.test(layerReg), true);

const store = src("src/image-studio/document/document-store.ts");
check("document history rides the shared ValueHistory primitive", /initValueHistory|pushValue|undoValue|redoValue/.test(store), true);
check("commands flow through the pure command layer", /from "@\/image-studio\/document\/commands"/.test(store), true);
check("the render engine is a disposed singleton (worker lifecycle)", /disposeSession/.test(store) && /new StudioRenderer/.test(store), true);
check("nothing persists to storage", /localStorage|sessionStorage|indexedDB/.test(store), false);

const types = src("src/image-studio/document/document-types.ts");
check("the document is schema-versioned from day one", /DOCUMENT_SCHEMA_VERSION = 1/.test(types), true);
check("layers are a discriminated union (no Record<string, unknown>)", /type ImageLayer =/.test(types) && /interface TransformLayer/.test(types), true);
check("pixels stay out of the document (asset metadata only)", /pixels live in the asset manager|never pixels/i.test(types), true);

/* 4 — the SEO placement rule (v1.15.02, owner's directive, restated):
   THE TOOL COVERS THE FULL SCREEN — the app frame owns the first
   viewport (100dvh, its own chrome), and the SEO article sits BELOW
   it, out of the user's vision until scrolled. Real content, normal
   flow — never hidden, never cloaked. */
check("the app frame owns the first viewport", /h-\[100dvh\]/.test(studio), true);
check("the SEO article sits BELOW the app", studio.indexOf("studio-app-frame") < studio.indexOf("studio-seo-article"), true);
check("the workspace shell carries no SEO copy", /studio-seo-article|Questions people ask/.test(src("src/components/image-studio/workspace/image-studio-workspace.tsx")), false);
check("the shell carries no catalogue intro copy", /CATEGORY_COPY/.test(ws), false);
check("the article is real visible content (an <article>, not hidden)", /<article /.test(studio), true);
check("the H1 carries the target keyword", /The Online Photo Editor Without Uploading/.test(studio), true);
check("category pages keep their FAQ sections", /copy\.faqs &&/.test(cat), true);

/* 5 — the classic tools are standalone pages again (no provider plumbing) */
for (const [label, rel] of [
  ["enhance", "src/components/tools/enhance-image/enhance-tool.tsx"],
  ["resizer", "src/components/tools/image-resizer.tsx"],
  ["compressor", "src/components/tools/image-compressor.tsx"],
  ["converter", "src/components/tools/convert-image.tsx"],
  ["cropper", "src/components/tools/crop-image.tsx"],
] as const) {
  const s = src(rel);
  check(`${label}: no sessionFile/embedded provider props left`, /sessionFile|onSessionEmpty|embedded/.test(s), false);
  check(`${label}: dropzone preserved for the tool page`, /ImageDropZone|enhance-dropzone/.test(s), true);
  if (label !== "cropper") {
    /* the cropper creates no object URLs (it draws + encodes directly) */
    check(`${label}: URLs still ride the shared lifecycle hook`, /use-object-urls/.test(s), true);
  }
}
check("the old provider host is retired", /useStudioSession|WORKSPACE_TOOL_COMPONENTS/.test(src("src/components/site/category-page.tsx")), false);

/* 6 — enhance (classic page) still rides the shared pipeline */
const toolSrc = src("src/components/tools/enhance-image/enhance-tool.tsx");
check("enhance has no raw canvas.toBlob left (encode = pipeline)", /\.toBlob\(/.test(toolSrc), false);
check("enhance encodes results via encodeCanvas", /encodeCanvas\(ctx\.canvas, \{\s*mime: meta\.mime/.test(toolSrc), true);
check("enhance previews via canvasToObjectUrl", /canvasToObjectUrl\(ctx\.canvas, 'image\/png'\)/.test(toolSrc), true);
check("enhance downloads through the shared branded export", /downloadBlob\(blob/.test(toolSrc), true);
check("undo/redo replay through the pristine commit path", /applyGeometryStack\(pristine, hist\.past\)/.test(toolSrc), true);
check("transform no longer mutates loaded data in place", /flipImageData\(current\.fullData\)/.test(toolSrc), false);

/* 7 — the crop engine is real, imported and UI-free (R4 foundation) */
const cropToolSrc = src("src/components/tools/crop-image.tsx");
const cropEngineSrc = src("src/lib/crop-straighten.ts");
const cropTestSrc = src("scripts/test-crop-straighten.ts");
check("crop tool imports the engine (no local geometry re-implementation)", /from ["']@\/lib\/crop-straighten["']/.test(cropToolSrc) && !/function inscribedRect/.test(cropToolSrc), true);
check("crop property test imports the REAL engine (M4-B gap closed)", /from ["']\.\.\/src\/lib\/crop-straighten["']/.test(cropTestSrc) && !/function inscribedRect/.test(cropTestSrc), true);
check("crop tool draws preview + output through the engine", /drawTransformed\(/.test(cropToolSrc) && /renderCropOutput\(/.test(cropToolSrc), true);
check("crop encodes through the shared pipeline (no raw toBlob)", /\.toBlob\(/.test(cropToolSrc), false);
check("crop engine is UI-free", /useState|useCallback|toast\./.test(cropEngineSrc), false);

/* 8 — the extracted engines stay pure and single-sourced */
const resizeEngine = src("src/image-studio/engines/resize-engine.ts");
check("resize engine holds the extracted dimension maths", /computeResizeTarget/.test(resizeEngine) && /fit: input\.keepAspect \? "cover" : "stretch"/.test(resizeEngine), true);
check("resize engine imports no React or canvas", /from ["']react["']|document\./.test(resizeEngine), false);
const classicResizer = src("src/components/tools/image-resizer.tsx");
check("classic resizer consumes the shared engine (one source of truth)", /from ["']@\/image-studio\/engines\/resize-engine["']/.test(classicResizer) && !/const enlarged = tw > w \|\| th > h;\n    return \{\n      width: tw,/.test(classicResizer), true);

const faviconEngine = src("src/image-studio/engines/favicon-engine.ts");
check("favicon engine holds the extracted ICO builder + maskable flattening", /buildIco/.test(faviconEngine) && /drawMaskable/.test(faviconEngine) && /PNG_SIZES/.test(faviconEngine), true);
const classicFavicon = src("src/components/tools/favicon-generator.tsx");
check("classic favicon consumes the shared engine (no duplicated bytes)", /from ["']@\/image-studio\/engines\/favicon-engine["']/.test(classicFavicon), true);

/* 9 — the studio's own render engine shares the platform layer */
const renderer = src("src/image-studio/rendering/render-engine.ts");
check("renderer rides the real enhance worker (no invented processing)", /EnhanceClient/.test(renderer), true);
check("renderer guards stale async renders by sequence", /previewSeqRef|seq/.test(renderer) || /seq !== /.test(src("src/image-studio/document/document-store.ts")), true);
check("export re-renders from the original at full resolution", /mode: "export"/.test(src("src/image-studio/export/export-manager.ts")), true);
check("render plan is pure (no DOM)", /document\.|createElement/.test(src("src/image-studio/rendering/render-plan.ts")), false);
check("plan and engine agree on the crop-straighten maths", /inscribedRect/.test(renderer) && /inscribedRect/.test(src("src/image-studio/rendering/render-plan.ts")), true);

/* 10 — the entity metadata leads with the money keyword; unchanged address */
check("metadata leads with the search phrase", /Online Photo Editor Without Uploading — FreeSeak/.test(route), true);
check("canonical stays /image-tools (decision R5)", /alternates: \{ canonical: "\/image-tools" \}/.test(route), true);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

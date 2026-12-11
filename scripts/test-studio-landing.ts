/* Image Studio R1 Phases 2+3 — landing growth + workspace integration
 * run with: bun scripts/test-studio-landing.ts
 * Covers: the landing page grows the Studio surface (grid contracts,
 * workspace mount, standalone-page link, R5 address), the workspace
 * hosts the existing tool component (reuse, not replacement), the
 * session store roundtrip, the embedded-tool contract (sessionFile in,
 * onSessionEmpty back), and the M4-A dependency rule for the new files. */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { useStudioSession } from "../src/lib/studio-session";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const src = (rel: string) => readFileSync(join(root, rel), "utf8");

/* 1 — the landing page grows the Studio surface (image only) */
const cat = src("src/components/site/category-page.tsx");
check("landing imports the Studio workspace", /import \{ StudioWorkspace \} from "@\/components\/studio\/studio-workspace"/.test(cat), true);
check("landing imports the Studio contracts", /import \{ IMAGE_STUDIO, studioImageTools \} from "@\/lib\/studio"/.test(cat), true);
check("studio flag keys off the image group only", /const isStudio = category === IMAGE_STUDIO\.id;/.test(cat), true);
check("grid renders the joined studio tools for image", /isStudio\s*\?\s*studioTools\.map/.test(cat), true);
check("studio tool card anchors to the workspace", /"#image-studio-workspace"/.test(cat), true);
check("standalone tools keep their /tools/ links", /`\/tools\/\$\{t\.id\}`/.test(cat), true);
check("workspace badge names the workspace", /Opens in the workspace below/.test(cat), true);
check("workspace mounts on the landing page", /\{isStudio && \(\s*<>\s*<StudioWorkspace \/\>/m.test(cat), true);
check("standalone links generated from the workspace contracts", /filter\(\(t\) => t\.status === "studio"\)/.test(cat) && /also open on their own pages/.test(cat), true);
check("other categories keep the original heading", /"The tools in this category"/.test(cat), true);

/* 2 — the workspace: a generic provider host over the registry */
const ws = src("src/components/studio/studio-workspace.tsx");
const reg = src("src/components/studio/workspace-registry.tsx");
check("workspace section carries the anchor id", /id="image-studio-workspace"/.test(ws), true);
check("workspace section is labelled for a11y", /aria-label="Image Studio workspace"/.test(ws), true);
check("empty state is a real intake (no stub)", /<ImageDropZone onFiles=\{onFiles\} \/>/.test(ws), true);
check("intake filters to images", /f\.type\.startsWith\("image\/"\)/.test(ws), true);
check("the host renders from the workspace registry", /import \{ WORKSPACE_TOOL_COMPONENTS \} from "\.\/workspace-registry"/.test(ws) && /<Host\s+sessionFile=\{file\}/.test(ws), true);
check("registry loads tool bodies lazily (registry pattern)", /nextDynamic\(load, \{ loading: \(\) => null, ssr: false \}\)/.test(reg), true);
check("registry maps the flagship to the existing component", /"enhance-image": workspaceTool\(\(\) =>\s*import\("@\/components\/tools\/enhance-image\/enhance-tool"\)/.test(reg), true);
check("no tool-specific branching in the host (no hardcoded ids)", /"enhance-image"/.test(ws), false);
check("switcher is built from the contracts, not literals", /studioWorkspaceTools\(\)/.test(ws) && /role="group"/.test(ws) && /aria-label="Workspace tools"/.test(ws), true);
check("switcher appears only with two or more workspace tools", /tools\.length >= 2 &&/.test(ws), true);
check("active tool line comes from the contract copy", /data-testid="studio-active-line"/.test(ws) && /\{active\.studioLine\}/.test(ws), true);
check("tool receives the session file", /sessionFile=\{file\}/.test(ws), true);
check("workspace listens for the session end", /onSessionEmpty=\{clearFile\}/.test(ws), true);
check("workspace runs the tool embedded", /embedded/.test(ws), true);
check("change-image control returns to the intake", /onClick=\{clearFile\}/.test(ws), true);
check("privacy line states the local truth", /Nothing is uploaded/.test(ws), true);
check("no fake coming-soon in the workspace", /coming soon/i.test(ws), false);
check("registry agreement is a render-time build error (fail loud)", /has no component in the workspace registry/.test(ws), true);

/* 3 — the session store roundtrip (real store, not a mock) */
const store = useStudioSession;
const file = new File([new Uint8Array([1, 2, 3])], "studio-test.png", { type: "image/png" });
store.getState().setFile(file);
check("setFile holds the session photo", store.getState().file === file, true);
store.getState().clearFile();
check("clearFile drops the session photo", store.getState().file, null);

/* 4 — the embedded tool contract */
const toolSrc = src("src/components/tools/enhance-image/enhance-tool.tsx");
check("tool accepts the workspace props", /interface EnhanceToolProps \{\s*sessionFile\?: File \| null;\s*onSessionEmpty\?: \(\) => void;\s*embedded\?: boolean;\s*\}/.test(toolSrc), true);
check("tool loads the session photo once (strict-mode safe)", /sessionFileRef\.current === sessionFile/.test(toolSrc), true);
check("removing the photo ends the session", /sessionFileRef\.current = null;\s*\n\s*onSessionEmpty\?\.\(\);/.test(toolSrc), true);
check("failed decode returns the workspace to its intake", /if \(embedded\) onSessionEmpty\?\.\(\);/.test(toolSrc), true);
check("embedded mode swaps the dropzone for a loading card", /enhance-embedded-loading/.test(toolSrc), true);
check("standalone dropzone preserved for the tool page", /enhance-dropzone/.test(toolSrc), true);

/* 5 — dependency rule: the workspace is interface code, no engine imports here */
check("workspace imports no engine module", /lib\/enhance-image|enhance-worker/.test(ws), false);
check("studio-session imports no react", /from\s+["']react["']/.test(src("src/lib/studio-session.ts")), false);

/* 6 — the landing metadata names the Studio, the address is unchanged */
const page = src("src/app/image-tools/page.tsx");
check("metadata names the Image Studio", /The Image Studio: 6 free image tools/.test(page), true);
check("canonical stays /image-tools (decision R5)", /alternates: \{ canonical: "\/image-tools" \}/.test(page), true);

/* 7 — Phase 4: geometry history + zoom wired in the tool */
check("undo/redo buttons in the toolbar", /aria-label="Undo last rotation or flip"/.test(toolSrc) && /aria-label="Redo rotation or flip"/.test(toolSrc), true);
check("undo/redo replay through the pristine commit path", /applyGeometryStack\(pristine, hist\.past\)/.test(toolSrc), true);
check("keyboard undo (Ctrl+Z) with redo variants", /key === 'z'/ .test(toolSrc) && /key === 'y'/.test(toolSrc), true);
check("a fresh load resets the geometry history", /a fresh load resets the geometry history/.test(toolSrc), true);
check("removing the image clears history and zoom", /geo\.reset\(\)/.test(toolSrc) && /setZoomMode\('fit'\)/.test(toolSrc), true);
check("compare slider receives the zoom mode", /zoom=\{zoomMode\}/.test(toolSrc), true);
check("Fit / 1:1 zoom controls exist", /aria-label="Fit image to the viewer"/.test(toolSrc) && /aria-label="View image at 100 percent"/.test(toolSrc), true);
const sliderSrc = src("src/components/tools/enhance-image/compare-slider.tsx");
check("slider supports fit and 100% zoom", /zoom = 'fit'/.test(sliderSrc) && /max-h-\[70vh\] overflow-auto/.test(sliderSrc), true);
check("slider anchors pointer math to the content box", /contentRef/.test(sliderSrc), true);
check("transform no longer mutates loaded data in place", /flipImageData\(current\.fullData\)/.test(toolSrc), false);

/* 8b — R3: the enhance encode stage rides the shared pipeline */
check("enhance has no raw canvas.toBlob left (encode = pipeline)", /\.toBlob\(/.test(toolSrc), false);
check("enhance encodes results via encodeCanvas", /encodeCanvas\(ctx\.canvas, \{\s*mime: meta\.mime/.test(toolSrc), true);
check("enhance previews via canvasToObjectUrl", /canvasToObjectUrl\(ctx\.canvas, 'image\/png'\)/.test(toolSrc), true);
check("enhance downloads through the shared branded export", /downloadBlob\(blob/.test(toolSrc), true);

/* 8c — R3: the preview URL lifecycle is the shared hook */
for (const [label, rel] of [
  ["enhance", "src/components/tools/enhance-image/enhance-tool.tsx"],
  ["resizer", "src/components/tools/image-resizer.tsx"],
  ["compressor", "src/components/tools/image-compressor.tsx"],
  ["converter", "src/components/tools/convert-image.tsx"],
] as const) {
  const s = src(rel);
  check(`${label}: URLs live in the shared lifecycle hook`, /use-object-urls/.test(s), true);
  check(`${label}: no raw URL.createObjectURL left in the component`, /URL\.createObjectURL\(/.test(s), false);
}
check("converter: the hand-rolled previewsRef sweep is gone", /previewsRef\.current/.test(src("src/components/tools/convert-image.tsx")), false);

/* 8 — R2 providers + the R4 crop provider satisfy the contract */
for (const [label, rel, propsName] of [
  ["resizer", "src/components/tools/image-resizer.tsx", "ImageResizerProps"],
  ["compressor", "src/components/tools/image-compressor.tsx", "ImageCompressorProps"],
  ["converter", "src/components/tools/convert-image.tsx", "ImageConverterProps"],
  ["cropper", "src/components/tools/crop-image.tsx", "ImageCropperProps"],
] as const) {
  const s = src(rel);
  check(`${label}: accepts the workspace props`, new RegExp(`interface ${propsName} \\{[\\s\\S]*?sessionFile\\?: File \\| null;[\\s\\S]*?onSessionEmpty\\?: \\(\\) => void;[\\s\\S]*?embedded\\?: boolean;`).test(s), true);
  check(`${label}: session photo joins the queue once (strict-mode safe)`, /sessionFileRef\.current === sessionFile/.test(s) && /addFiles?\(\[sessionFile\]\)/.test(s), true);
  check(`${label}: an emptied queue ends the session`, /hadItemsRef\.current\) onSessionEmpty\?\.\(\)/.test(s) || /embedded\) onSessionEmpty\?\.\(\)/.test(s), true);
  check(`${label}: embedded mode swaps the hero dropzone`, /studio-embedded-loading/.test(s), true);
  check(`${label}: standalone dropzone preserved for the tool page`, /ImageDropZone onFiles=\{addFiles?\} compact/.test(s), true);
}
check("converter: undecodable session photo returns to the intake", /else if \(embedded\) onSessionEmpty\?\.\(\);/.test(src("src/components/tools/convert-image.tsx")), true);
check("cropper: undecodable session photo returns to the intake", /if \(embedded\) onSessionEmpty\?\.\(\);/.test(src("src/components/tools/crop-image.tsx")), true);
check("cropper: Start over returns the session to the workspace intake", /if \(embedded\) onSessionEmpty\?\.\(\);/.test(src("src/components/tools/crop-image.tsx")), true);

/* 9 — R4: the crop engine is real, imported and UI-free */
const cropToolSrc = src("src/components/tools/crop-image.tsx");
const cropEngineSrc = src("src/lib/crop-straighten.ts");
const cropTestSrc = src("scripts/test-crop-straighten.ts");
check("crop tool imports the engine (no local geometry re-implementation)", /from ["']@\/lib\/crop-straighten["']/.test(cropToolSrc) && !/function inscribedRect/.test(cropToolSrc), true);
check("crop property test imports the REAL engine (M4-B gap closed)", /from ["']\.\.\/src\/lib\/crop-straighten["']/.test(cropTestSrc) && !/function inscribedRect/.test(cropTestSrc), true);
check("crop tool draws preview + output through the engine", /drawTransformed\(/.test(cropToolSrc) && /renderCropOutput\(/.test(cropToolSrc), true);
check("crop encodes through the shared pipeline (no raw toBlob)", /\.toBlob\(/.test(cropToolSrc), false);
check("crop names outputs through the shared helper", /outputFilename\(/.test(cropToolSrc) && !/extForMime\(/.test(cropToolSrc), true);
check("crop engine is UI-free", /useState|useCallback|toast\./.test(cropEngineSrc), false);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

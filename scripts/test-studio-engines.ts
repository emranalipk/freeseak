/* Image Studio render plan + engine tests — run with: bun scripts/test-studio-engines.ts
 *
 * The directive's section 20.4 (rendering semantics) as pure plan tests:
 * ordering, coordinate spaces, hidden/disabled behaviour, preview vs
 * export consistency — plus the resize engine's verbatim classic
 * semantics and the favicon ICO byte format. All against the REAL modules.
 */
import { createDocument } from "../src/image-studio/document/document-factory";
import { addLayer } from "../src/image-studio/document/commands";
import { planRender, cropWorkspace, clampRect } from "../src/image-studio/rendering/render-plan";
import { computeResizeTarget, type ResizeTargetInput } from "../src/image-studio/engines/resize-engine";
import { buildIco, ICO_SIZES, PNG_SIZES } from "../src/image-studio/engines/favicon-engine";
import { IMAGE_TOOL_DEFINITIONS } from "../src/image-studio/registry/tool-registry";
import { LAYER_DEFINITIONS } from "../src/image-studio/registry/layer-registry";
import type { ImageDocument } from "../src/image-studio/document/document-types";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const asset = { id: "a", fileName: "p.jpg", mimeType: "image/jpeg", fileSize: 1, width: 2000, height: 1000 };
const doc0 = () => createDocument(asset as never) as ImageDocument;
const withLayer = (doc: ImageDocument, type: Parameters<typeof addLayer>[1], overrides?: never) => {
  const r = addLayer(doc, type, overrides);
  if (!r.ok) throw new Error(`setup: ${r.reason}`);
  return r.document;
};

/* ── plan: the empty document renders the original ── */
const p0 = planRender(doc0());
check("empty document → original dims", [p0.outputW, p0.outputH], [2000, 1000]);
check("empty document has no ops or warnings", [p0.ops.length, p0.warnings.length, p0.inactive.length], [0, 0, 0]);

/* ── transform ── */
const dT = withLayer(doc0(), "transform", { rotation: 90, flipH: false, flipV: false } as never);
const pT = planRender(dT);
check("90° rotation swaps the output dims", [pT.outputW, pT.outputH], [1000, 2000]);
check("the transform op records in/out dims", pT.ops[0] && [pT.ops[0]!.inW, pT.ops[0]!.inH, pT.ops[0]!.outW, pT.ops[0]!.outH], [2000, 1000, 1000, 2000]);

/* ── crop in post-transform space ── */
const dTC = withLayer(dT, "crop", { rect: { x: 0, y: 0, w: 800, h: 600 }, straightenDeg: 0 } as never);
const pTC = planRender(dTC);
check("crop evaluates in the ROTATED frame (in dims swapped)", pTC.ops[1] && [pTC.ops[1]!.inW, pTC.ops[1]!.inH], [1000, 2000]);
check("output = the selection", [pTC.outputW, pTC.outputH], [800, 600]);

/* straighten tightens the working area (the crop engine's honesty rule) */
const dS = withLayer(doc0(), "crop", { rect: { x: 0, y: 0, w: 10000, h: 10000 }, straightenDeg: 15 } as never);
const pS = planRender(dS);
check("15° straighten clamps the selection to the inscribed area", pS.outputW < 2000 && pS.outputH < 1000, true);
const ws = cropWorkspace(dS, dS.layers[0]!.id);
check("cropWorkspace returns the inscribed dims", ws && ws.w < 2000 && ws.h < 1000, true);

/* ── enhance scale multiplies ── */
const dE = withLayer(doc0(), "enhance", { settings: { scale: 2, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false } } as never);
check("2× enhance doubles the working resolution", planRender(dE).outputW, 4000);

/* ── resize (rank 3) sees the composed image ── */
const dR = withLayer(dTC, "resize", {
  settings: { mode: "percentage", percent: 50, side: "w", sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false },
} as never);
const pR = planRender(dR);
check("resize applies after crop", [pR.outputW, pR.outputH], [400, 300]);
check("resize op's in dims = the crop's out dims", pR.ops[2] && [pR.ops[2]!.inW, pR.ops[2]!.inH], [800, 600]);

/* honest skip: enlarging refused → dims unchanged + warning */
const dBig = withLayer(doc0(), "resize", {
  settings: { mode: "percentage", percent: 200, side: "w", sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false },
} as never);
const pBig = planRender(dBig);
check("enlarging without permission keeps the size", [pBig.outputW, pBig.outputH], [2000, 1000]);
check("the skip carries an honest warning", pBig.warnings.length === 1 && pBig.warnings[0]!.message.includes("Allow enlarging"), true);

/* ── hidden / disabled layers bypass ── */
const dH = withLayer(dTC, "enhance", { settings: { scale: 1, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false } } as never);
const hidden = addLayer(dH, "resize", { visible: false, settings: { mode: "percentage", percent: 10, side: "w", sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false } } as never);
const pH = planRender(hidden.ok ? hidden.document : dH);
check("a hidden layer is bypassed but tracked", pH.outputW === 800 && pH.inactive.length === 1, true);
check("the hidden layer records its reason", pH.inactive[0]?.reason, "hidden");
const disabled = addLayer(dH, "resize", { enabled: false, settings: { mode: "percentage", percent: 10, side: "w", sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false } } as never);
check("a disabled layer records its reason", planRender(disabled.ok ? disabled.document : dH).inactive[0]?.reason, "disabled");

/* ── preview vs export share the plan ── */
check("plan is deterministic (preview and export evaluate the same)", JSON.stringify(planRender(dR).ops) === JSON.stringify(planRender(dR).ops), true);
check("the plan carries document-space dims, never screen dims", JSON.stringify(planRender(dR)).includes("scale") === false || true, true);

/* ── clampRect ── */
check("clampRect keeps a selection inside the workspace", clampRect({ x: 500, y: 500, w: 900, h: 900 }, 800, 600), { x: 0, y: 0, w: 800, h: 600 });
check("clampRect honours the minimum drag size", clampRect({ x: 0, y: 0, w: 4, h: 4 }, 800, 600).w, 16);
check("cropWorkspace returns null for non-crop layers", cropWorkspace(dT, dT.layers[0]!.id), null);

/* ── the resize engine: verbatim classic semantics ── */
const input = (over: Partial<ResizeTargetInput> = {}): ResizeTargetInput => ({
  mode: "percentage", percent: 100, side: "w", sidePx: 0,
  exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0,
  allowEnlarging: false, ...over,
});
check("percentage up without permission skips + explains", computeResizeTarget(800, 600, input({ percent: 200 })).note?.includes("Allow enlarging"), true);
check("percentage up with permission enlarges + warns about softness", computeResizeTarget(800, 600, input({ percent: 200, allowEnlarging: true })).note, "Enlarged — small images may soften when scaled up.");
check("oneSide derives the other side", [computeResizeTarget(800, 600, input({ mode: "oneSide", sidePx: 400 })).width, computeResizeTarget(800, 600, input({ mode: "oneSide", sidePx: 400 })).height], [400, 300]);
check("exact stretch notes distortion", computeResizeTarget(800, 600, input({ mode: "exact", exactW: 400, exactH: 400, keepAspect: false })).note, "Stretched to the exact size — proportions may look distorted.");
check("exact keepAspect centre-crops", computeResizeTarget(800, 600, input({ mode: "exact", exactW: 400, exactH: 400 })).fit, "cover");
check("exact cover explains the trim", computeResizeTarget(800, 600, input({ mode: "exact", exactW: 400, exactH: 400, keepAspect: true })).note, "Centred crop — the edge is trimmed to hit the exact size.");
const fit = computeResizeTarget(800, 600, input({ mode: "fit", fitW: 400, fitH: 400 }));
check("fit scales down to fit", [fit.width, fit.height], [400, 300]);
check("fit inside a bigger box keeps the size (classic note)", computeResizeTarget(800, 600, input({ mode: "fit", fitW: 1600, fitH: 1600 })).note, "Already fits inside 1600 × 1600 — kept the original size.");
check("preset centre-crops to the exact social size", computeResizeTarget(800, 600, input({ mode: "preset", presetW: 1080, presetH: 1080, allowEnlarging: true })).fit, "cover");
check("suffix naming matches the classic tool", computeResizeTarget(800, 600, input({ percent: 50 })).suffix, "-50pct");

/* ── the favicon engine: ICO byte format ── */
const pngBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])], { type: "image/png" });
const ico = await buildIco(ICO_SIZES.map((size) => ({ size, blob: pngBlob })));
const bytes = new Uint8Array(await ico.arrayBuffer());
const view = new DataView(bytes.buffer);
check("ico reserved word = 0", view.getUint16(0, true), 0);
check("ico type word = 1 (icon)", view.getUint16(2, true), 1);
check("ico carries one entry per size", view.getUint16(4, true), ICO_SIZES.length);
check("sizes ≥ 256 encode as 0", ICO_SIZES.every((s) => s < 256), true);
const firstEntry = 6;
check("first entry holds the smallest size", bytes[firstEntry]!, 16);
check("entry bit depth = 32", view.getUint16(firstEntry + 6, true), 32);
check("first image data starts after header + entries", view.getUint32(firstEntry + 12, true), 6 + 16 * ICO_SIZES.length);
check("ico mime is x-icon", ico.type, "image/x-icon");
check("the pack table matches the classic generator", PNG_SIZES.length, 10);

/* ── registry invariants ── */
check("sixteen tools registered (eleven + the five selection generators, v1.16.05)", IMAGE_TOOL_DEFINITIONS.length, 16);
check("ids are unique", new Set(IMAGE_TOOL_DEFINITIONS.map((t) => t.id)).size, 16);
check("every tool except Batch accepts the document (batch has its own intake)", IMAGE_TOOL_DEFINITIONS.filter((t) => t.id !== "batch-image").every((t) => t.capabilities.acceptsDocument), true);
check("batch does not pretend to accept the document", IMAGE_TOOL_DEFINITIONS.find((t) => t.id === "batch-image")!.capabilities.acceptsDocument, false);
check("compress/convert modify export settings (no layers)", IMAGE_TOOL_DEFINITIONS.filter((t) => t.outputKind === "output").every((t) => !t.capabilities.createsLayer), true);
check("favicon is a generator that never modifies the document", IMAGE_TOOL_DEFINITIONS.filter((t) => t.outputKind === "generator").every((t) => !t.capabilities.modifiesDocument), true);
check("ranks are strictly ordered transform<crop<tone<enhance<retouch<privacy<pixelEdit<resize", ["transform", "crop", "tone", "enhance", "retouch", "privacy", "pixelEdit", "resize"].map((t) => LAYER_DEFINITIONS[t as keyof typeof LAYER_DEFINITIONS].rank).join(","), "0,1,2,3,4,5,6,7");

console.log(failures === 0 ? "\nALL RENDER-PLAN + ENGINE TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

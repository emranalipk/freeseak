/* v1.16.0 — the document store under the reliability plan
 * run with: bun scripts/test-studio-store.ts
 *
 * The store's own flows, with the renderer and the export replaced by
 * doubles (bun's mock.module, registered BEFORE the store is imported):
 * the plan's nine asset-lifecycle tests (task 1) at the level where they
 * are realised, the cancellation policies and commit guards of the
 * preview and the export (task 2), the memory ladder (task 3), dirty
 * state, drafts and undo/redo (task 4) and the transactional command
 * gate (task 5). The engines themselves are covered without doubles in
 * scripts/test-reliability-tasks.ts.
 */
import { mock } from "bun:test";
import { readFileSync } from "node:fs";
import { createAbortError, throwIfAborted } from "../src/lib/cancel";
import { MemoryBudgetError, TOO_LARGE_EDITING_MESSAGE } from "../src/image-studio/core/memory-budget";
import type { AssetDecoder } from "../src/image-studio/assets/asset-manager";
import type { ImageDocument } from "../src/image-studio/document/document-types";
import type { PrivacyRegion } from "../src/lib/privacy-engine";
import type { RetouchStroke } from "../src/lib/retouch-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* ================================================================== */
/* the doubles                                                        */
/* ================================================================== */

/** a gate: a double "waits" until the test opens it */
function hold(): { promise: Promise<void>; open: () => void } {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => void (open = resolve));
  return { promise, open };
}

/** wait for the gate — or reject the moment the job's signal fires */
async function waitFor(gate: Promise<void>, signal: AbortSignal | undefined): Promise<void> {
  if (signal?.aborted) throw createAbortError();
  await Promise.race([
    gate,
    new Promise<never>((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(createAbortError()), { once: true });
    }),
  ]);
}

/* ---- the renderer double ---- */
interface RenderCall {
  mode: string;
  maxEdge: number | null;
  docId: string;
  revision: number;
  /** layers of the document handed to the render, and how many are drafts */
  layers: number;
  drafts: number;
  cacheKey: string | null;
  compare: boolean | null;
}
const renderCalls: RenderCall[] = [];
const rendererLog: string[] = [];
let outputsReleased = 0;
const renderBehaviour = {
  gate: null as Promise<void> | null,
  /** a render that finishes even after its signal fired (a runner that missed the stop) */
  ignoreSignal: false,
  failWith: null as unknown,
  /** preview edges this double refuses for memory */
  failEdges: [] as number[],
  out: { w: 40, h: 30 },
};

mock.module("../src/image-studio/rendering/render-engine", () => {
  class StudioRenderer {
    constructor() {
      rendererLog.push("create");
    }
    dropCache() {
      rendererLog.push("drop-cache");
    }
    dispose() {
      rendererLog.push("dispose");
    }
    disposeForced() {
      rendererLog.push("dispose-forced");
    }
    async render(
      req: { doc: ImageDocument; mode: string; compare?: boolean; cacheKey?: string },
      options: { signal?: AbortSignal; maxEdge?: number } = {},
    ) {
      const edge = options.maxEdge ?? 1400;
      renderCalls.push({
        mode: req.mode,
        maxEdge: options.maxEdge ?? null,
        docId: req.doc.id,
        revision: req.doc.revision,
        layers: req.doc.layers.length,
        drafts: req.doc.layers.filter((l) => l.id.startsWith("draft-")).length,
        cacheKey: req.cacheKey ?? null,
        compare: req.compare ?? null,
      });
      if (renderBehaviour.gate) {
        if (renderBehaviour.ignoreSignal) await renderBehaviour.gate;
        else await waitFor(renderBehaviour.gate, options.signal);
      }
      if (!renderBehaviour.ignoreSignal) throwIfAborted(options.signal);
      if (renderBehaviour.failWith !== null) {
        const err = renderBehaviour.failWith;
        renderBehaviour.failWith = null;
        throw err;
      }
      if (renderBehaviour.failEdges.includes(edge)) {
        throw new MemoryBudgetError("working", TOO_LARGE_EDITING_MESSAGE, 0, 0);
      }
      const { w, h } = renderBehaviour.out;
      return {
        canvas: { width: w, height: h },
        seq: 1,
        outputW: w,
        outputH: h,
        passScale: 1,
        warnings: [],
        release() {
          outputsReleased += 1;
        },
      };
    }
  }
  return { StudioRenderer, PREVIEW_EDGE_LADDER: [1400, 1000, 700, 480], PREVIEW_EDGE: 1400 };
});

/* ---- the export double ---- */
interface ExportCall {
  docId: string;
  revision: number;
  /** the layers of the document the file was built from */
  layers: number;
  drafts: number;
  name: string;
}
const exportCalls: ExportCall[] = [];
const exportBehaviour = { gate: null as Promise<void> | null, ignoreSignal: false, failWith: null as unknown, bytes: 2048 };

mock.module("../src/image-studio/export/export-manager", () => ({
  exportDocument: async (
    doc: ImageDocument,
    _renderer: unknown,
    _source: unknown,
    options: { signal?: AbortSignal } = {},
  ) => {
    exportCalls.push({
      docId: doc.id,
      revision: doc.revision,
      layers: doc.layers.length,
      drafts: doc.layers.filter((l) => l.id.startsWith("draft-")).length,
      name: doc.name,
    });
    if (exportBehaviour.gate) {
      if (exportBehaviour.ignoreSignal) await exportBehaviour.gate;
      else await waitFor(exportBehaviour.gate, options.signal);
    }
    if (!exportBehaviour.ignoreSignal) throwIfAborted(options.signal);
    if (exportBehaviour.failWith !== null) {
      const err = exportBehaviour.failWith;
      exportBehaviour.failWith = null;
      throw err;
    }
    return { blob: new Blob(["x"]), fileName: `${doc.name}-free.jpg`, bytes: exportBehaviour.bytes, hitTarget: true, notes: [] };
  },
  exportFailureMessage: (err: unknown) => (err instanceof Error && err.name !== "AbortError" ? `export failure: ${err.message}` : null),
}));

/* ---- the decoder double (a fake browser) ---- */
const decodeCalls: string[] = [];
const decodeBehaviour = { gate: null as Promise<void> | null, failWith: null as unknown, width: 400, height: 300 };
const decoder: AssetDecoder = async (file, signal) => {
  decodeCalls.push(file.name);
  if (decodeBehaviour.gate) await waitFor(decodeBehaviour.gate, signal);
  if (decodeBehaviour.failWith !== null) throw decodeBehaviour.failWith;
  return { img: { width: decodeBehaviour.width, height: decodeBehaviour.height, name: file.name } as never, width: decodeBehaviour.width, height: decodeBehaviour.height };
};

/* ================================================================== */
/* the real modules — imported only AFTER the doubles are registered  */
/* ================================================================== */

const { useStudioDoc, endStudioSession, suspendStudioSession, previewCacheKey, previewEdgeForZoom, pendingKinds } = await import(
  "../src/image-studio/document/document-store"
);
const { bindStudioAssetDecoder, studioAssets } = await import("../src/image-studio/assets/asset-manager");
const { addLayer, removeLayer, renameDocument, renameLayer, setLayerState, } = await import(
  "../src/image-studio/document/commands"
);
const { estimateDocumentBytes, studioMemory } = await import("../src/image-studio/core/memory-budget");
const { studioJobs } = await import("../src/image-studio/core/jobs");
const { DEFAULT_TONE_SETTINGS } = await import("../src/lib/tone-engine");

bindStudioAssetDecoder(decoder);

/* ================================================================== */
/* helpers                                                            */
/* ================================================================== */

const jobs = studioJobs();
const S = () => useStudioDoc.getState();
const photo = (name: string): File => new File([new Uint8Array(8)], name, { type: "image/png" });
const open = async (name = "a.png"): Promise<void> => {
  await S().openFile(photo(name));
};
const PIXELS = 400 * 300 * 4;

type FakeCanvas = HTMLCanvasElement & { draws: [number, number][] };
function fakeCanvas(): FakeCanvas {
  const draws: [number, number][] = [];
  return {
    draws,
    width: 0,
    height: 0,
    getContext: () => ({ drawImage: (source: { width: number; height: number }) => void draws.push([source.width, source.height]) }),
  } as unknown as FakeCanvas;
}

/** a clean session: every double back to its default, the store back to intake */
function reset(): void {
  renderBehaviour.gate = null;
  renderBehaviour.ignoreSignal = false;
  renderBehaviour.failWith = null;
  renderBehaviour.failEdges = [];
  renderBehaviour.out = { w: 40, h: 30 };
  exportBehaviour.gate = null;
  exportBehaviour.ignoreSignal = false;
  exportBehaviour.failWith = null;
  exportBehaviour.bytes = 2048;
  decodeBehaviour.gate = null;
  decodeBehaviour.failWith = null;
  decodeBehaviour.width = 400;
  decodeBehaviour.height = 300;
  endStudioSession();
  renderCalls.length = 0;
  exportCalls.length = 0;
  decodeCalls.length = 0;
  rendererLog.length = 0;
  outputsReleased = 0;
}

const toneDraft = (inBlack: number) => ({ ...DEFAULT_TONE_SETTINGS, levels: { ...DEFAULT_TONE_SETTINGS.levels, inBlack } });
const enhanceDraft = (sharpen: number) => ({ scale: 1 as const, denoise: 0, sharpen, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false });
const stroke = (x: number): RetouchStroke => ({ mode: "blur", size: 0.05, strength: 60, points: [{ x, y: 0.5 }] });
const region = (x: number): PrivacyRegion => ({ kind: "blur", x, y: 0.2, w: 0.2, h: 0.2, strength: 60 });
const dirtyFacts = () => {
  const s = S();
  return { dirty: s.dirty, unexported: s.unexported, draftsPending: s.draftsPending };
};
const NO_HISTORY = { past: 0, future: 0 };
const typeOf = (j: { type: string }) => j.type;
const decodeJobs = () => jobs.list().filter((j) => j.type === "decode").map((j) => `${j.status}${j.error ? `:${j.error}` : ""}`);
const previewJobs = () => jobs.list().filter((j) => j.type === "preview").map((j) => `${j.status}${j.error ? `:${j.error}` : ""}`);
const exportJobs = () => jobs.list().filter((j) => j.type === "export").map((j) => `${j.policy} ${j.status}${j.error ? `:${j.error}` : ""}`);
const CORRUPT = "That photo couldn't be opened. The file may be corrupted or in an unsupported format.";

/* ================================================================== */
/* 1 — TASK 1 at store level: the plan's nine lifecycle tests         */
/* ================================================================== */

/* 1 — open A, then B */
reset();
await open("a.png");
const assetA = S().asset!;
await open("b.png");
check("1  B is the document", [S().document?.asset.fileName, S().document?.name, S().status], ["b.png", "b", "ready"]);
check("1  A's pixels were released", [assetA.released, assetA.img, studioAssets().live().length], [true, null, 1]);
check("1  only B's bytes are booked", studioMemory().used("source"), PIXELS);
check("1  the old preview cache was dropped for the new photo", rendererLog.includes("drop-cache"), true);
check("1  B starts clean", dirtyFacts(), { dirty: false, unexported: false, draftsPending: false });

/* 2 — A, then a corrupted B keeps A */
reset();
await open("a.png");
const pixelsA = S().asset!;
S().runCommand((d) => renameDocument(d, "renamed a"), "Rename document");
const docA = S().document!;
decodeBehaviour.failWith = new Error("decode-failed");
await open("bad.png");
check("2  the very same document object is still open", S().document === docA, true);
check("2  its pixels were not touched", [S().asset === pixelsA, pixelsA.released, studioAssets().live().length], [true, false, 1]);
check("2  the studio is back to ready, not stuck loading", [S().status, S().opening], ["ready", false]);
check("2  the history, the dirty facts and the name survive", [S().historyDepth, dirtyFacts(), S().document?.name], [{ past: 1, future: 0 }, { dirty: true, unexported: true, draftsPending: false }, "renamed a"]);
check("2  the failure is told once, as an error", [S().notice?.kind, S().notice?.text], ["error", CORRUPT]);
check("2  the decode job is failed with the same sentence", decodeJobs(), [`failed:${CORRUPT}`]);
check("2  no pixel leaked for the bad file", [studioMemory().used("source"), studioAssets().live().length], [PIXELS, 1]);
check("2  the same photo can be retried", await (async () => {
  decodeBehaviour.failWith = null;
  await open("c.png");
  return [S().document?.asset.fileName, studioAssets().live().length];
})(), ["c.png", 1]);

/* a photo too large for the tab: the plan's memory sentence, A kept */
reset();
await open("a.png");
const kept = S().document;
const tooBig = new MemoryBudgetError("source", "This photo is 12000 × 9000 (108 MP) — too big for this tab.", 432_000_000, 384 * 1024 * 1024);
decodeBehaviour.failWith = tooBig;
await open("huge.png");
check("2  a too-large photo is refused with its own memory sentence", [S().notice?.kind, S().notice?.text], ["error", tooBig.message]);
check("2  the current document is kept through a memory refusal", [S().document === kept, S().status, studioAssets().live().length], [true, "ready", 1]);

/* 3 — A, B, C in rapid succession: only C */
reset();
{
  const gate = hold();
  decodeBehaviour.gate = gate.promise;
  const first = S().openFile(photo("a.png"));
  check("3  the intake shows loading while the first decodes", [S().status, S().opening], ["loading", true]);
  const second = S().openFile(photo("b.png"));
  check("3  the older decode is stopped the moment a newer open arrives", [decodeJobs(), S().status, S().opening], [["cancelled:Cancelled — document-replaced", "running"], "loading", true]);
  const third = S().openFile(photo("c.png"));
  check("3  every open started its decode", decodeCalls, ["a.png", "b.png", "c.png"]);
  check("3  the second is stopped the same way (the first was already pruned)", decodeJobs(), ["cancelled:Cancelled — document-replaced", "running"]);
  gate.open();
  decodeBehaviour.gate = null;
  await Promise.all([first, second, third]);
  check("3  only C is the document", [S().document?.asset.fileName, S().status, S().opening], ["c.png", "ready", false]);
  check("3  A and B were decoded but never registered", [studioAssets().live().length, studioMemory().used("source")], [1, PIXELS]);
  check("3  a superseded open leaves no error notice", [S().notice, S().renderError], [null, null]);
}

/* 4 — cancelling the open of B keeps A */
reset();
await open("a.png");
const keptDoc = S().document;
const keptPixels = S().asset;
{
  const gate = hold();
  decodeBehaviour.gate = gate.promise;
  const pending = S().openFile(photo("b.png"));
  S().cancelOpen();
  check("4  the open stops at once", [S().opening, S().status], [false, "ready"]);
  check("4  the decode job is cancelled by the person's request (the finished one was pruned)", decodeJobs(), ["cancelled:Cancelled — user-request"]);
  gate.open();
  decodeBehaviour.gate = null;
  await pending;
  check("4  A is still the document, untouched", [S().document === keptDoc, S().asset === keptPixels], [true, true]);
  check("4  nothing of B was registered", [studioAssets().live().length, studioMemory().used("source")], [1, PIXELS]);
  check("4  a cancelled open leaves no error behind", [S().notice, S().status], [null, "ready"]);
}
reset();
{
  const gate = hold();
  decodeBehaviour.gate = gate.promise;
  const pending = S().openFile(photo("x.png"));
  S().cancelOpen();
  gate.open();
  decodeBehaviour.gate = null;
  await pending;
  check("4  with no document, a cancelled open returns to the intake", [S().status, S().document, S().opening, studioAssets().live().length], ["intake", null, false, 0]);
}

/* 5 — close releases everything */
reset();
await open("a.png");
S().runCommand((d) => addLayer(d, "enhance", { settings: enhanceDraft(10) }), "Add Enhance layer");
const closingPixels = S().asset!;
S().requestClose();
check("5  unexported work asks before closing", [S().closePrompt, S().document?.asset.fileName], [true, "a.png"]);
S().cancelClose();
check("5  keep editing leaves everything alone", [S().closePrompt, S().document?.asset.fileName], [false, "a.png"]);
S().confirmClose();
check("5  the document is gone", [S().status, S().document, S().asset], ["intake", null, null]);
check("5  its pixels were released", [closingPixels.released, closingPixels.img, studioAssets().live().length], [true, null, 0]);
check("5  every byte went back to the budget", studioMemory().total(), 0);
check("5  the history and the dirty facts are reset", [S().historyDepth, S().historyLabels, dirtyFacts(), S().checkpointRevision, S().exportedRevision, S().exportedDraftRev], [NO_HISTORY, ["Document opened"], { dirty: false, unexported: false, draftsPending: false }, null, null, null]);
check("5  the UI state is back to idle", [S().drafts, S().zoom, S().compare, S().rendering, S().exporting, S().selectedLayerId, S().closePrompt], [{}, { mode: "fit" }, false, false, false, null, false]);
check("5  the renderer was disposed", rendererLog.includes("dispose"), true);
reset();
await open("a.png");
S().requestClose();
check("5  a document with nothing unexported closes without a question", [S().closePrompt, S().document], [false, null]);
S().requestClose();
check("5  closing with nothing open is harmless", [S().closePrompt, S().status], [false, "intake"]);
reset();
{
  const gate = hold();
  decodeBehaviour.gate = gate.promise;
  const pending = S().openFile(photo("y.png"));
  S().requestClose();
  check("5  requestClose with nothing open stops the open in flight", [S().opening, S().status], [false, "intake"]);
  gate.open();
  decodeBehaviour.gate = null;
  await pending;
  check("5  and registers nothing", studioAssets().live().length, 0);
}

/* 6 — closing while a render is running is safe */
reset();
await open("a.png");
const leasedPixels = S().asset!;
{
  const gate = hold();
  renderBehaviour.gate = gate.promise;
  const canvas = fakeCanvas();
  const pending = S().renderPreviewInto(canvas);
  check("6  a preview is in flight on a leased asset", [S().rendering, leasedPixels.refs, renderCalls.length], [true, 2, 1]);
  let threw = false;
  S().requestClose();
  S().confirmClose();
  check("6  the document is closed while its render still runs", [S().document, S().rendering], [null, false]);
  check("6  the render's lease keeps the pixels alive until it stops", [leasedPixels.released, leasedPixels.refs, studioAssets().live().length], [false, 1, 1]);
  gate.open();
  renderBehaviour.gate = null;
  try {
    await pending;
  } catch {
    threw = true;
  }
  check("6  the stopped render ends without an exception", threw, false);
  check("6  nothing was painted", [canvas.width, canvas.height, canvas.draws.length], [0, 0, 0]);
  check("6  no error and no notice are left on the stage", [S().renderError, S().notice, S().rendering], [null, null, false]);
  check("6  the lease went back and the pixels are gone", [leasedPixels.released, leasedPixels.img, studioAssets().live().length, studioMemory().total()], [true, null, 0, 0]);
  check("6  the preview job is cancelled as document-closed", previewJobs().filter((j) => j !== "running"), ["cancelled:Cancelled — document-closed"]);
}

/* 7 — replacing repeatedly never grows */
reset();
for (let i = 0; i < 60; i += 1) await open(`p${i}.png`);
check("7  60 replacements leave one live asset", studioAssets().live().length, 1);
check("7  one photo's bytes are booked", studioMemory().used("source"), PIXELS);
check("7  history holds only the current document", studioMemory().used("history"), estimateDocumentBytes(S().document!));
check("7  the job list does not grow with finished decodes", jobs.list().length <= 1, true);
check("7  the last photo is the document", S().document?.asset.fileName, "p59.png");

/* 8 — a decode failure leaves no orphan */
reset();
decodeBehaviour.failWith = new Error("decode-failed");
await open("bad.png");
check("8  a failed first open returns to the intake", [S().status, S().opening, S().document], ["intake", false, null]);
check("8  the failure is shown", [S().notice?.kind, S().notice?.text], ["error", CORRUPT]);
check("8  nothing is live — no asset, no bytes", [studioAssets().live().length, studioMemory().total(), jobs.running().length], [0, 0, 0]);

/* 9 — disposing twice throws nothing */
reset();
await open("a.png");
let disposedTwice = false;
try {
  S().closeDocument();
  S().closeDocument();
  endStudioSession();
  endStudioSession();
  disposedTwice = true;
} catch {
  disposedTwice = false;
}
check("9  closing and disposing twice throws nothing", disposedTwice, true);
check("9  everything is released", [S().document, studioAssets().live().length, studioMemory().total(), jobs.list().length, S().exporting, S().rendering], [null, 0, 0, 0, false, false]);

/* ================================================================== */
/* 2 — TASK 2: policies and commit guards                            */
/* ================================================================== */

/* the plain preview round-trip */
reset();
await open("a.png");
{
  const canvas = fakeCanvas();
  const before = S().previewSeq;
  await S().renderPreviewInto(canvas);
  check("a preview paints the rendered frame", [canvas.width, canvas.height, canvas.draws], [40, 30, [[40, 30]]]);
  check("a finished preview leaves the stage idle and clean", [S().rendering, S().renderError, S().previewSeq > before, outputsReleased], [false, null, true, 1]);
  check("the finished preview is pruned; only the finished decode job stays listed", jobs.list().map((j) => `${typeOf(j)} ${j.status}`), ["decode done"]);
  check("the preview was asked for at the default edge with the cache key", renderCalls.map((c) => [c.mode, c.maxEdge, c.docId === S().document!.id, c.cacheKey === `${S().document!.id}:1:0:0:0`]), [["preview", null, true, true]]);
}

/* a live preview is cancelled by the next change; only the newest frame paints */
reset();
await open("a.png");
{
  const gate = hold();
  renderBehaviour.gate = gate.promise;
  const first = fakeCanvas();
  const p1 = S().renderPreviewInto(first);
  S().setDrafts({ tone: toneDraft(10) }); /* the slider moved */
  const second = fakeCanvas();
  const p2 = S().renderPreviewInto(second);
  check("the older preview job is stopped as superseded by the newer one", previewJobs(), ["cancelled:Cancelled — preview-superseded", "running"]);
  gate.open();
  renderBehaviour.gate = null;
  await Promise.all([p1, p2]);
  check("only the newest frame was painted", [first.width, first.draws.length, second.width, second.draws.length], [0, 0, 40, 1]);
  check("the stage is idle, with no error", [S().rendering, S().renderError, S().notice], [false, null, null]);
  check("the newer preview was rendered WITH the drafted adjustment", renderCalls.map((c) => [c.revision, c.drafts]), [[1, 0], [1, 1]]);
  check("finished previews are pruned from the job list", previewJobs(), []);
}

/* a zoomed view asks for a sharper frame, and the cache key carries the edge */
reset();
await open("a.png");
{
  const canvas = fakeCanvas();
  await S().renderPreviewInto(canvas, { maxEdge: 2100 });
  check("a zoomed preview passes its edge to the renderer", renderCalls.map((c) => [c.maxEdge, c.cacheKey]), [[2100, `${S().document!.id}:1:0:0:2100`]]);
}

/* the commit guard: a frame for a state that no longer exists is dropped */
async function stalePreview(label: string, change: () => void, expected: string): Promise<void> {
  reset();
  await open("a.png");
  const gate = hold();
  renderBehaviour.gate = gate.promise;
  renderBehaviour.ignoreSignal = true; /* the runner finished despite the stop */
  const canvas = fakeCanvas();
  const pending = S().renderPreviewInto(canvas);
  change();
  gate.open();
  renderBehaviour.gate = null;
  await pending;
  check(`${label}: the stale frame is not painted`, [canvas.width, canvas.draws.length], [0, 0]);
  check(`${label}: the job ends cancelled, the stage idle and clean`, [previewJobs().filter((j) => j !== "running"), S().rendering, S().renderError], [[expected], false, null]);
}
await stalePreview("a replaced document", () => void open("b.png"), "cancelled:Cancelled — document-replaced");
await stalePreview("a committed change", () => void S().runCommand((d) => renameDocument(d, "new"), "Rename"), "cancelled:Cancelled — preview-superseded");
await stalePreview("a drafted change", () => S().setDrafts({ tone: toneDraft(4) }), "cancelled:Cancelled — preview-superseded");
await stalePreview("a compare toggle", () => S().setCompare(true), "cancelled:Cancelled — preview-superseded");

/* the crop rectangle is overlay-only: the pending frame is still wanted */
reset();
await open("a.png");
{
  const gate = hold();
  renderBehaviour.gate = gate.promise;
  renderBehaviour.ignoreSignal = true;
  const canvas = fakeCanvas();
  const pending = S().renderPreviewInto(canvas);
  S().setCropDraftRect({ x: 10, y: 10, w: 200, h: 150 });
  gate.open();
  renderBehaviour.gate = null;
  await pending;
  check("a crop rectangle drawn during a render does not invalidate the frame", [canvas.width, canvas.draws.length], [40, 1]);
}

/* an older render that resolves AFTER a newer one finished paints nothing */
reset();
await open("a.png");
{
  const slow = hold();
  renderBehaviour.gate = slow.promise;
  renderBehaviour.ignoreSignal = true;
  const older = fakeCanvas();
  const p1 = S().renderPreviewInto(older);
  S().setDrafts({ tone: toneDraft(3) });
  renderBehaviour.gate = null;
  const newer = fakeCanvas();
  await S().renderPreviewInto(newer);
  slow.open();
  await p1;
  check("the late older frame paints nothing over the newer one", [older.width, older.draws.length, newer.width], [0, 0, 40]);
  check("the newest preview's sequence is kept", S().rendering, false);
}

/* memory: the preview walks the ladder down instead of failing */
reset();
await open("a.png");
{
  renderBehaviour.failEdges = [1400, 1000];
  const canvas = fakeCanvas();
  await S().renderPreviewInto(canvas);
  check("a memory refusal walks the ladder down", renderCalls.map((c) => c.maxEdge), [null, 1000, 700]);
  check("the smaller frame is painted and no error is shown", [canvas.width, S().renderError, S().notice, S().rendering], [40, null, null, false]);
  reset();
  await open("a.png");
  renderBehaviour.failEdges = [2100, 1400, 1000];
  const zoomed = fakeCanvas();
  await S().renderPreviewInto(zoomed, { maxEdge: 2100 });
  check("a zoomed preview refused for memory drops to the standard-preview rungs", renderCalls.map((c) => c.maxEdge), [2100, 1000, 700]);
  check("it paints", zoomed.width, 40);
}
reset();
await open("a.png");
{
  renderBehaviour.failEdges = [1400, 1000, 700, 480];
  const canvas = fakeCanvas();
  await S().renderPreviewInto(canvas);
  check("when no rung fits, the failure is the plan's message", [canvas.width, S().renderError, S().notice?.kind, S().notice?.text, S().rendering], [0, TOO_LARGE_EDITING_MESSAGE, "error", TOO_LARGE_EDITING_MESSAGE, false]);
  check("the failed preview job is off the books", previewJobs(), []);
}
reset();
await open("a.png");
{
  renderBehaviour.failWith = new Error("canvas-unsupported");
  const canvas = fakeCanvas();
  await S().renderPreviewInto(canvas);
  check("a blocked canvas is told plainly", [S().renderError, S().notice?.kind], ["Your browser blocked the canvas — try a smaller image.", "error"]);
  reset();
  await open("a.png");
  renderBehaviour.failWith = new Error("worker died");
  const second = fakeCanvas();
  await S().renderPreviewInto(second);
  check("an unknown render failure has an honest fallback", [second.width, S().renderError, S().rendering], [0, "The preview couldn't be rendered. Adjust the layers or reload.", false]);
}
reset();
await open("a.png");
{
  const canvas = fakeCanvas();
  await S().renderPreviewInto(canvas);
  check("with nothing open a preview request does nothing", await (async () => {
    S().closeDocument();
    const c = fakeCanvas();
    const before = renderCalls.length;
    await S().renderPreviewInto(c);
    await S().renderPreviewInto(null);
    return [c.width, renderCalls.length - before, S().rendering];
  })(), [0, 0, false]);
}

/* the export: a full-export job that only the person stops */
reset();
await open("a.png");
S().runCommand((d) => addLayer(d, "enhance", { settings: enhanceDraft(10) }), "Add Enhance layer");
{
  const gate = hold();
  exportBehaviour.gate = gate.promise;
  const pending = S().exportDocument();
  const job = jobs.list().find((j) => j.type === "export");
  check("the export runs as a full-export job on the document and its revision", job && [job.type, job.policy, job.status, job.documentId === S().document!.id, job.documentRevision], ["export", "full-export", "running", true, 2]);
  check("the export takes a lease on the pixels", S().asset!.refs, 2);
  check("the header shows the export in progress", S().exporting, true);
  /* the plan's sentence: "a user changing a slider should not accidentally cancel an export" */
  S().setDrafts({ tone: toneDraft(5) });
  const previewGate = hold();
  renderBehaviour.gate = previewGate.promise;
  const previewCanvas = fakeCanvas();
  const preview = S().renderPreviewInto(previewCanvas);
  S().setDrafts({ tone: toneDraft(9) }); /* the slider again — supersedes the preview */
  const secondCanvas = fakeCanvas();
  const secondPreview = S().renderPreviewInto(secondCanvas);
  check("a slider moving never cancels the export", [jobs.list().find((j) => j.type === "export")?.status, job?.signal.aborted ?? null, S().exporting], ["running", false, true]);
  S().closeDocument();
  check("closing the document does not cancel the export either", [jobs.list().find((j) => j.type === "export")?.status, S().asset], ["running", null]);
  check("the export's lease keeps the pixels alive through the close", [S().asset === null && studioAssets().live().length, studioMemory().used("source")], [1, PIXELS]);
  previewGate.open();
  renderBehaviour.gate = null;
  gate.open();
  exportBehaviour.gate = null;
  const [, , exportResult] = await Promise.all([preview, secondPreview, pending]);
  check("the export finished with a result", [exportResult?.fileName, exportResult?.bytes], ["a-free.jpg", 2048]);
  check("the export encoded the COMMITTED layers (the export started before the slider moved)", exportCalls.map((c) => [c.layers, c.drafts, c.revision]), [[1, 0, 2]]);
  check("the job is done with an honest note", exportJobs(), ["full-export done"]);
  check("the closed document's export leaves no pixels behind", [studioAssets().live().length, studioMemory().total()], [0, 0]);
  check("no export is recorded against a closed document", [S().exportedRevision, S().exportedDraftRev, S().exporting], [null, null, false]);
  check("the download is still reported", [S().notice?.kind, S().notice?.text], ["success", "a-free.jpg · 2 KB."]);
}

/* a fresh export records its revision; exporting never marks the project saved */
reset();
await open("a.png");
{
  S().runCommand((d) => addLayer(d, "enhance", { settings: enhanceDraft(10) }), "Add Enhance layer");
  const result = await S().exportDocument();
  check("the export returns its result", result?.fileName, "a-free.jpg");
  check("the exported revision is recorded", [S().exportedRevision, S().exportedDraftRev], [2, 0]);
  check("exporting does not mark the editable project saved", [S().dirty, S().checkpointRevision], [true, 1]);
  check("with everything in a file, the document is no longer 'unexported'", S().unexported, false);
  S().requestClose();
  check("an exported document closes without a question", [S().closePrompt, S().document], [false, null]);
}

/* what the person sees is what the file holds */
reset();
await open("a.png");
{
  S().setDrafts({ tone: toneDraft(12) });
  const result = await S().exportDocument();
  check("an export carries the drafted adjustment the preview shows", [result?.fileName, exportCalls.map((c) => [c.layers, c.drafts])], ["a-free.jpg", [[1, 1]]]);
  check("drafts shown on screen are 'exported' once they are in the file", dirtyFacts(), { dirty: false, unexported: false, draftsPending: true });
  S().setDrafts({ tone: toneDraft(30) });
  check("moving the slider after the export makes the view unexported again", S().unexported, true);
}
reset();
await open("a.png");
{
  S().setCropDraftRect({ x: 10, y: 10, w: 200, h: 150 });
  check("a crop rectangle not applied yet is unexported work", [dirtyFacts(), studioMemory().used("source") > 0], [{ dirty: false, unexported: true, draftsPending: true }, true]);
  await S().exportDocument();
  check("an export does not bake the overlay-only crop rectangle", exportCalls.map((c) => c.layers), [0]);
  check("so the pending crop stays unexported", [S().unexported, S().draftsPending], [true, true]);
  S().setCropDraftRect({ x: 0, y: 0, w: 400, h: 300 });
  check("a selection covering the whole area crops nothing", S().draftsPending, false);
}

/* cancel: the person's export stops, downloads nothing, explains nothing */
reset();
await open("a.png");
{
  const gate = hold();
  exportBehaviour.gate = gate.promise;
  const pending = S().exportDocument();
  S().cancelExport();
  check("cancelExport stops the job at once", [exportJobs(), S().exporting], [["full-export cancelled:Cancelled — user-request"], false]);
  gate.open();
  exportBehaviour.gate = null;
  const result = await pending;
  check("a cancelled export delivers nothing and explains nothing", [result, S().notice, S().exportedRevision, studioAssets().live().length, studioMemory().used("source")], [null, null, null, 1, PIXELS]);
  check("the export can be retried", await (async () => {
    const again = await S().exportDocument();
    return again?.fileName;
  })(), "a-free.jpg");
}
reset();
await open("a.png");
{
  /* the encoder finished anyway (canvas.toBlob() offers no stop) */
  const gate = hold();
  exportBehaviour.gate = gate.promise;
  exportBehaviour.ignoreSignal = true;
  const pending = S().exportDocument();
  S().cancelExport();
  gate.open();
  exportBehaviour.gate = null;
  exportBehaviour.ignoreSignal = false;
  const result = await pending;
  check("an export whose last encode finished after the cancel still commits nothing", [result, S().notice, S().exportedRevision, S().exporting], [null, null, null, false]);
  check("its lease is returned", [studioAssets().live().length, S().asset!.refs], [1, 1]);
}

/* a cancelled export settling late never switches off a newer export's flag */
reset();
await open("a.png");
{
  const firstGate = hold();
  exportBehaviour.gate = firstGate.promise;
  exportBehaviour.ignoreSignal = true;
  const first = S().exportDocument();
  S().cancelExport();
  exportBehaviour.ignoreSignal = false;
  const secondGate = hold();
  exportBehaviour.gate = secondGate.promise;
  const second = S().exportDocument();
  firstGate.open();
  await first;
  check("the older export settled: the newer one is still shown as running", [S().exporting, jobs.running().filter((j) => j.type === "export").length], [true, 1]);
  secondGate.open();
  exportBehaviour.gate = null;
  const result = await second;
  check("the newer export completes normally", [result?.fileName, S().exporting, S().exportedRevision], ["a-free.jpg", false, 1]);
}

/* failures */
reset();
await open("a.png");
{
  exportBehaviour.failWith = new Error("encode-failed");
  const result = await S().exportDocument();
  check("a failed export returns null and explains itself", [result, S().notice?.kind, S().notice?.text, S().exporting], [null, "error", "export failure: encode-failed", false]);
  check("the failed export job is kept as failed", exportJobs(), ["full-export failed:export failure: encode-failed"]);
  check("nothing was recorded as exported", [S().exportedRevision, studioAssets().live().length, studioMemory().used("source")], [null, 1, PIXELS]);
  const again = await S().exportDocument();
  check("a retry works and prunes the old failure", [again?.fileName, exportJobs(), S().notice?.kind], ["a-free.jpg", ["full-export done"], "success"]);
}

/* only the person's request starts a full export */
reset();
await open("a.png");
{
  await S().renderPreviewInto(fakeCanvas());
  S().setDrafts({ tone: toneDraft(4) });
  await S().renderPreviewInto(fakeCanvas());
  S().runCommand((d) => addLayer(d, "enhance", { settings: enhanceDraft(3) }), "Add Enhance layer");
  S().closeDocument();
  endStudioSession();
  check("no preview, slider, command or close ever starts an export", [exportCalls.length, jobs.list().filter((j) => j.type === "export").length], [0, 0]);
}

/* leaving the studio (navigating within the site) suspends, it does not destroy */
reset();
await open("a.png");
{
  const doc = S().document;
  const renderGate = hold();
  renderBehaviour.gate = renderGate.promise;
  const pendingPreview = S().renderPreviewInto(fakeCanvas());
  const decodeGate = hold();
  decodeBehaviour.gate = decodeGate.promise;
  const pendingOpen = S().openFile(photo("b.png"));
  suspendStudioSession();
  check("suspending stops the preview and the open in flight", [S().rendering, S().opening, jobs.running().length], [false, false, 0]);
  check("the document itself is kept", [S().document === doc, studioAssets().live().length, dirtyFacts()], [true, 1, { dirty: false, unexported: false, draftsPending: false }]);
  renderGate.open();
  renderBehaviour.gate = null;
  decodeGate.open();
  decodeBehaviour.gate = null;
  await Promise.all([pendingPreview, pendingOpen]);
  check("the stopped work registers nothing", [S().document === doc, studioAssets().live().length, S().notice], [true, 1, null]);
  const canvas = fakeCanvas();
  await S().renderPreviewInto(canvas);
  check("coming straight back renders again", canvas.width, 40);
}

/* ================================================================== */
/* 3 — TASK 4: dirty state, drafts, undo and redo                     */
/* ================================================================== */

const canUndo = () => Boolean(S().document && (S().historyDepth.past > 0 || S().draftsPending));
const canRedo = () => Boolean(S().document && (S().historyDepth.future > 0 || S().draftRedo));

/* the plan's own example: open, edit, undo → not dirty */
reset();
await open("a.png");
check("4  a freshly opened photo is clean", [dirtyFacts(), S().checkpointRevision, canUndo(), canRedo()], [{ dirty: false, unexported: false, draftsPending: false }, 1, false, false]);
S().runCommand((d) => addLayer(d, "enhance", { settings: { ...enhanceDraft(0), brightness: 20 } }), "Add Enhance layer");
check("4  an edit makes the document dirty", [dirtyFacts(), S().document?.layers.length, canUndo()], [{ dirty: true, unexported: true, draftsPending: false }, 1, true]);
S().undo();
check("4  undoing back to the opened state clears the dirty indicator", [dirtyFacts(), S().document?.layers.length, S().historyDepth], [{ dirty: false, unexported: false, draftsPending: false }, 0, { past: 0, future: 1 }]);
check("4  a different edit after the undo discards the redo branch", await (async () => {
  S().runCommand((d) => addLayer(d, "tone", { settings: toneDraft(5) }), "Add Tone layer");
  return [S().historyDepth, canRedo(), dirtyFacts().dirty];
})(), [{ past: 1, future: 0 }, false, true]);
check("4  the checkpoint never moved", [S().checkpointRevision, S().document?.revision], [1, 2]);

/* a draft is not a commit */
reset();
await open("a.png");
S().setDrafts({ tone: toneDraft(12) });
check("4  a drafted adjustment leaves the revision alone", [S().document?.revision, dirtyFacts()], [1, { dirty: false, unexported: true, draftsPending: true }]);
S().undo();
check("4  undo discards the draft and Redo can bring it back", [dirtyFacts(), S().draftRedo, canRedo()], [{ dirty: false, unexported: false, draftsPending: false }, true, true]);
S().redo();
check("4  redo restores the draft", [dirtyFacts(), S().draftRedo], [{ dirty: false, unexported: true, draftsPending: true }, false]);
S().undo();
S().setDrafts({ tone: toneDraft(40) });
check("4  a new draft edit after undo drops the redo of the old one", [S().draftRedo, S().drafts.tone?.levels.inBlack], [false, 40]);
S().clearDrafts();
check("4  clearDrafts discards everything drafted", [dirtyFacts(), S().drafts], [{ dirty: false, unexported: false, draftsPending: false }, {}]);

/* a draft that equals the committed layer is not a change */
reset();
await open("a.png");
{
  S().setDrafts({ tone: toneDraft(12) });
  S().applyToneDraft();
  check("Apply commits ONE history entry", [S().document?.layers[0]?.type, S().historyDepth, S().historyLabels, (S().document!.layers[0] as { settings: { levels: { inBlack: number } } }).settings.levels.inBlack], ["tone", { past: 1, future: 0 }, ["Document opened", "Add Tone layer"], 12]);
  check("the applied draft is no longer pending", dirtyFacts(), { dirty: true, unexported: true, draftsPending: false });
  S().setDrafts({ tone: toneDraft(12) });
  check("4  a draft equal to the committed layer is not a pending change", dirtyFacts(), { dirty: true, unexported: true, draftsPending: false });
  S().setDrafts({ tone: toneDraft(20) });
  check("a different draft is", S().draftsPending, true);
}

/* Undo and Redo are live from the very first change — before any Apply */
reset();
await open("a.png");
{
  S().setDrafts({ enhance: enhanceDraft(15) });
  check("4  the first slider move already enables Undo (nothing committed yet)", [canUndo(), S().historyDepth], [true, NO_HISTORY]);
  S().undo();
  check("Undo reverts it", [S().drafts.enhance, canUndo(), canRedo()], [undefined, false, true]);
  S().redo();
  check("Redo brings it back", [S().drafts.enhance?.sharpen, canUndo()], [15, true]);
  /* strokes are undoable one at a time */
  S().clearDrafts();
  S().appendRetouchStroke(stroke(0.3));
  S().appendRetouchStroke(stroke(0.6));
  check("two drafted strokes", [S().drafts.retouchStrokes?.length, S().draftsPending], [2, true]);
  S().undo();
  check("Undo removes the last stroke only", [S().drafts.retouchStrokes?.length, S().drafts.retouchStrokes?.[0]?.points[0]?.x], [1, 0.3]);
  S().redo();
  check("Redo puts the stroke back", S().drafts.retouchStrokes?.length, 2);
  S().undoRetouchStroke();
  check("the panel's own stroke undo also clears the redo", [S().drafts.retouchStrokes?.length, S().draftRedo], [1, false]);
  S().applyRetouchDraft();
  check("Apply commits the strokes", [S().document?.layers[0]?.type, (S().document!.layers[0] as { strokes: RetouchStroke[] }).strokes.length, S().drafts.retouchStrokes, S().draftsPending], ["retouch", 1, [], false]);
  /* privacy regions */
  S().addPrivacyRegion(region(0.1));
  S().addPrivacyRegion(region(0.5));
  S().removePrivacyRegion(0);
  check("a removed pending region is gone", S().drafts.privacyRegions?.map((r) => r.x), [0.5]);
  S().applyPrivacyDraft();
  check("Apply commits the region", [S().document?.layers.map((l) => l.type), S().draftsPending], [["retouch", "privacy"], false]);
}

/* Undo reverts the ACTIVE tool's draft first, then history */
reset();
await open("a.png");
{
  S().runCommand((d) => addLayer(d, "enhance", { settings: enhanceDraft(10) }), "Add Enhance layer");
  S().selectTool("enhance-image");
  S().setDrafts({ enhance: enhanceDraft(30), tone: toneDraft(8) });
  check("two drafted tools, Enhance active", S().draftsPending, true);
  S().undo();
  check("Undo reverts the active tool's draft first", [S().drafts.enhance, S().drafts.tone?.levels.inBlack, S().historyDepth.past], [undefined, 8, 1]);
  S().undo();
  check("with its own draft gone, Undo reverts the other pending one before touching history", [S().drafts.tone, S().historyDepth.past, S().document?.layers.length], [undefined, 1, 1]);
  S().undo();
  check("only then the document history", [S().historyDepth, S().document?.layers.length, dirtyFacts().dirty], [{ past: 0, future: 1 }, 0, false]);
  S().redo();
  S().redo();
  S().redo();
  check("Redo walks the same way back: the applied change, then the drafts in reverse order", [S().historyDepth.past, S().drafts.enhance?.sharpen, S().drafts.tone?.levels.inBlack, S().draftRedo], [1, 30, 8, false]);
}

/* the most recently changed tool goes first when the active tool holds no draft */
reset();
await open("a.png");
{
  S().setDrafts({ tone: toneDraft(8) });
  S().setDrafts({ enhance: enhanceDraft(20) });
  S().runCommand((d) => renameDocument(d, "n"), "Rename");
  S().selectTool("crop-image");
  S().undo();
  check("with the active tool holding no draft, the most recently changed tool is reverted first", [S().drafts.enhance, S().drafts.tone?.levels.inBlack, S().historyDepth.past], [undefined, 8, 1]);
  S().undo();
  check("then the older pending draft — before the applied change", [S().drafts.tone, S().historyDepth.past], [undefined, 1]);
  S().undo();
  S().redo();
  S().redo();
  S().redo();
  check("three redos bring everything back in reverse order", [S().historyDepth, S().drafts.enhance?.sharpen, S().drafts.tone?.levels.inBlack, S().draftRedo], [{ past: 1, future: 0 }, 20, 8, false]);
}

reset();
await open("a.png");
{
  /* only the edited tool loses its redo */
  S().setDrafts({ tone: toneDraft(8), enhance: enhanceDraft(20) });
  S().selectTool("enhance-image");
  S().undo();
  S().undo();
  check("both drafted adjustments reverted", [S().draftsPending, S().draftRedo], [false, true]);
  S().setDrafts({ enhance: enhanceDraft(50) });
  check("editing a tool's draft drops only that tool's redo — the other's stays", [S().draftRedo, S().drafts.enhance?.sharpen], [true, 50]);
  S().redo();
  check("Redo brings back the untouched tool's adjustment", [S().drafts.tone?.levels.inBlack, S().draftRedo], [8, false]);
}

reset();
await open("a.png");
{
  /* the History panel steps the applied history alone; a pending draft stays */
  S().runCommand((d) => renameDocument(d, "one"), "Rename to one");
  S().setDrafts({ tone: toneDraft(8) });
  S().historyStep("undo");
  check("a panel step takes back the applied change and leaves the pending draft", [S().document?.name, S().drafts.tone?.levels.inBlack, S().historyDepth], ["a", 8, { past: 0, future: 1 }]);
  S().undo();
  check("the header's Undo then still reaches the pending draft", [S().drafts.tone, S().historyDepth], [undefined, { past: 0, future: 1 }]);
  S().historyStep("redo");
  S().redo();
  check("the history and the draft both come back", [S().document?.name, S().drafts.tone?.levels.inBlack, S().historyDepth, S().draftRedo], ["one", 8, { past: 1, future: 0 }, false]);
}

reset();
await open("a.png");
{
  /* a new applied change ends every redo, like any redo branch */
  S().setDrafts({ tone: toneDraft(8) });
  S().undo();
  S().runCommand((d) => renameDocument(d, "n"), "Rename");
  check("a new applied change closes the redo branch — the reverted draft never sneaks back", [S().draftRedo, S().historyDepth.future, S().drafts.tone], [false, 0, undefined]);
  S().redo();
  check("nothing to redo", [S().historyDepth, S().drafts.tone], [{ past: 1, future: 0 }, undefined]);
}

/* the History panel steps the document history alone */
reset();
await open("a.png");
{
  for (const [label, name] of [["Rename to one", "one"], ["Rename to two", "two"], ["Rename to three", "three"]] as const) {
    S().runCommand((d) => renameDocument(d, name), label);
  }
  check("labels align with the snapshot chain", [S().historyDepth, S().historyLabels], [{ past: 3, future: 0 }, ["Document opened", "Rename to one", "Rename to two", "Rename to three"]]);
  S().historyStep("undo");
  S().historyStep("undo");
  check("a jump back names the state it lands on", [S().document?.name, S().historyDepth, S().historyLabels], ["one", { past: 1, future: 2 }, ["Document opened", "Rename to one", "Rename to two", "Rename to three"]]);
  S().historyStep("redo");
  check("a jump forward", [S().document?.name, S().historyDepth], ["two", { past: 2, future: 1 }]);
  S().historyStep("redo");
  S().historyStep("redo");
  check("the panel cannot step past the end", [S().document?.name, S().historyDepth], ["three", { past: 3, future: 0 }]);
  check("undoing to the opened state is clean again", await (async () => {
    S().historyStep("undo");
    S().historyStep("undo");
    S().historyStep("undo");
    return [S().document?.name, dirtyFacts().dirty];
  })(), ["a", false]);
}

/* the history cap: 100 snapshots, and the labels stay aligned after it binds */
reset();
await open("a.png");
{
  for (let i = 1; i <= 105; i += 1) S().runCommand((d) => renameDocument(d, `c${i}`), `c${i}`);
  check("the history holds at most 100 past snapshots", [S().historyDepth.past, S().historyLabels.length], [100, 101]);
  check("when the oldest states are dropped, their labels go with them", [S().historyLabels[0], S().historyLabels[1], S().historyLabels[100]], ["c5", "c6", "c105"]);
  S().historyStep("undo");
  check("the jump lands on the state its label names", [S().document?.name, S().historyLabels[99], S().historyLabels[100]], ["c104", "c104", "c105"]);
  const oneDocument = estimateDocumentBytes(S().document!);
  check("history stays memory-conscious: 101 snapshots of parameters only", [studioMemory().used("history"), studioMemory().used("source")], [101 * oneDocument, PIXELS]);
}

/* a removed layer takes its tool's working copy with it */
reset();
await open("a.png");
{
  const added = S().runCommand((d) => addLayer(d, "tone", { settings: toneDraft(6) }), "Add Tone layer");
  check("a tone layer was committed", added, true);
  const id = S().document!.layers[0]!.id;
  S().selectLayer(id);
  S().setDrafts({ tone: toneDraft(9) });
  check("the tone tool holds a working copy", S().drafts.tone?.levels.inBlack, 9);
  S().runCommand((d) => removeLayer(d, id), "Delete Tone layer");
  check("deleting the last tone layer drops the working copy and the selection", [S().drafts.tone, S().selectedLayerId, S().draftsPending], [undefined, null, false]);
}

/* ================================================================== */
/* 4 — TASK 5 at store level: the transactional command gate           */
/* ================================================================== */

reset();
await open("a.png");
{
  S().runCommand((d) => addLayer(d, "tone", { settings: toneDraft(6) }), "Add Tone layer");
  const committed = S().document!;
  check("a refused command returns false and explains", [S().runCommand(() => ({ ok: false, reason: "Nope." }), "Refused"), S().lastCommandError], [false, "Nope."]);
  check("a command that throws changes nothing", [S().runCommand(() => {
    throw new Error("bug");
  }, "Broken"), S().lastCommandError, S().document === committed], [false, "That change couldn't be applied — nothing was modified.", true]);
  check("a result that swaps the document is refused by the gate", [S().runCommand(() => ({ ok: true, document: { ...committed, id: "other", revision: 3 } }), "Swap"), S().lastCommandError], [false, "Refused: a change can't swap the document for another one. Nothing was modified."]);
  check("a result that does not advance the revision is refused", [S().runCommand(() => ({ ok: true, document: { ...committed, name: "x" } }), "Stuck"), S().lastCommandError], [false, "Refused: the change didn't advance the document's revision. Nothing was modified."]);
  check("a malformed result (a NaN inside) is refused", [S().runCommand(() => ({ ok: true, document: { ...committed, revision: 3, layers: [{ ...committed.layers[0]!, settings: { levels: null } as unknown as never }] } }), "Holed"), S().lastCommandError], [false, "Refused: Tone mode must be levels or curves. Nothing was modified."]);
  check("a crop that reaches outside the image is refused (the plan's own example)", [S().runCommand((d) => addLayer(d, "crop", { rect: { x: 300, y: 200, w: 500, h: 400 }, straightenDeg: 0 }), "Add Crop layer"), S().lastCommandError], [false, "Refused: The crop selection reaches outside the image area it crops (400 × 300 after straightening). Nothing was modified."]);
  check("every refusal left the document, history and revision untouched", [S().document === committed, S().historyDepth, S().lastCommandError === null], [true, { past: 1, future: 0 }, false]);
  check("an accepted command clears the last refusal", [S().runCommand((d) => renameDocument(d, "fine"), "Rename"), S().lastCommandError], [true, null]);
  const renamed = S().document!;
  check("an honest no-change is accepted and adds no history entry", [S().runCommand((d) => renameDocument(d, "fine"), "Rename again"), S().document === renamed, S().historyDepth.past], [true, true, 2]);
  const locked = S().runCommand((d) => setLayerState(d, d.layers[0]!.id, { locked: true }), "Lock layer");
  check("a locked layer refuses edits", [locked, S().runCommand((d) => renameLayer(d, S().document!.layers[0]!.id, "new"), "Rename layer"), S().lastCommandError], [true, false, "“Tone” is locked — unlock it to rename it."]);
}

/* Apply fits the crop into the area it really cuts */
reset();
await open("a.png");
{
  S().setCropDraftRect({ x: -50, y: -50, w: 5000, h: 5000 });
  S().applyCropDraft();
  const crop = S().document!.layers[0] as { rect: { x: number; y: number; w: number; h: number } };
  check("an oversized crop selection is stored honestly inside the image", crop.rect, { x: 0, y: 0, w: 400, h: 300 });
  check("the applied crop leaves nothing pending", [S().cropDraftRect, S().draftsPending, S().historyLabels], [null, false, ["Document opened", "Add Crop layer"]]);
}
reset();
await open("a.png");
{
  S().setDrafts({ enhance: enhanceDraft(22) });
  S().applyEnhanceDraft();
  check("Apply Enhance commits the drafted settings", [S().document?.layers[0]?.type, (S().document!.layers[0] as { settings: { sharpen: number } }).settings.sharpen, S().drafts.enhance], ["enhance", 22, undefined]);
  S().setDrafts({ enhance: enhanceDraft(31) });
  S().applyEnhanceDraft();
  check("a second Apply updates the same layer", [S().document?.layers.length, S().historyLabels, S().historyDepth.past], [1, ["Document opened", "Add Enhance layer", "Update Enhance layer"], 2]);
}

/* ================================================================== */
/* 5 — exported helpers and the UI's undo rule                        */
/* ================================================================== */

reset();
await open("a.png");
{
  const first = previewCacheKey(S());
  const doc = S().document!;
  await open("b.png");
  const second = previewCacheKey(S());
  check("two freshly opened, unedited photos never share one cache key", first !== second, true);
  check("the key names the document, its revision, the drafts and the view", second, `${S().document!.id}:1:0:0`);
  check("a key is stable while nothing changes", previewCacheKey(S()), second);
  S().setDrafts({ tone: toneDraft(1) });
  check("a draft change moves the key", previewCacheKey(S()) !== second, true);
  S().setCompare(true);
  check("the compare view moves the key", previewCacheKey(S()).endsWith(":1"), true);
  check("doc: the key function reads only the fields it is handed", previewCacheKey({ document: doc, draftRev: 7, compare: false }), `${doc.id}:${doc.revision}:7:0`);
  check("no document still has a key", previewCacheKey({ document: null, draftRev: 0, compare: false }), "none:0:0:0");

  check("zoom edge: fitted view uses the default", previewEdgeForZoom({ mode: "fit" }), undefined);
  check("zoom edge: 100 %", previewEdgeForZoom({ mode: "pct", pct: 100 }), undefined);
  check("zoom edge: 149 %", previewEdgeForZoom({ mode: "pct", pct: 149 }), undefined);
  check("zoom edge: 150 % asks for a sharper frame", previewEdgeForZoom({ mode: "pct", pct: 150 }), 2100);
  check("zoom edge: 299 %", previewEdgeForZoom({ mode: "pct", pct: 299 }), 2100);
  check("zoom edge: 300 % asks for the close-up frame", previewEdgeForZoom({ mode: "pct", pct: 300 }), 2800);
  check("zoom edge: 800 %", previewEdgeForZoom({ mode: "pct", pct: 800 }), 2800);
}

/* pending kinds: which tools hold a real change */
reset();
await open("a.png");
{
  const doc = S().document!;
  check("nothing drafted", pendingKinds({}, doc, null), []);
  check("a drafted tone", pendingKinds({ tone: toneDraft(5) }, doc, null), ["tone"]);
  check("a drafted enhance and a stroke", pendingKinds({ enhance: enhanceDraft(9), retouchStrokes: [stroke(0.2)] }, doc, null), ["retouch", "enhance"]);
  const committed = addLayer(doc, "tone", { settings: toneDraft(5) });
  const withTone = committed.ok ? committed.document : doc;
  check("a draft equal to the committed layer is not pending", pendingKinds({ tone: toneDraft(5) }, withTone, null), []);
  check("a rect smaller than the area is a pending crop", pendingKinds({}, doc, { x: 10, y: 10, w: 200, h: 150 }), ["crop"]);
  check("a rect covering the whole area is not", pendingKinds({}, doc, { x: 0, y: 0, w: 400, h: 300 }), []);
  check("a drafted straighten is pending", pendingKinds({ cropStraighten: 4 }, doc, null), ["crop"]);
  check("a straighten of 0 on an upright photo is nothing", pendingKinds({ cropStraighten: 0 }, doc, null), []);
  check("a draft for a tool that is not committed is pending", pendingKinds({ resize: { mode: "percentage", percent: 50 } } as never, doc, null), ["resize"]);
}

/* the header's Undo/Redo buttons follow the same rule (read from its source) */
{
  const header = readFileSync(new URL("../src/components/image-studio/workspace/studio-header.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/image-studio/workspace/history-panel.tsx", import.meta.url), "utf8");
  check("the header enables Undo on a pending draft, not only on history", /historyDepth\.past\s*>\s*0\s*\|\|\s*draftsPending/.test(header), true);
  check("the header enables Redo on a reverted draft", /historyDepth\.future\s*>\s*0\s*\|\|\s*draftRedo/.test(header), true);
  check("the History panel follows the same rule", /historyDepth\.past\s*>\s*0\s*\|\|\s*draftsPending/.test(panel) && /historyDepth\.future\s*>\s*0\s*\|\|\s*draftRedo/.test(panel), true);
  check("the header still carries the buttons the landing contract reads", ['aria-label="Undo"', 'aria-label="Redo"', "Edits not exported yet"].every((text) => header.includes(text)), true);
}

reset();
console.log(failures === 0 ? "\nALL STUDIO STORE TESTS PASSED" : `\n${failures} STORE TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

/* Image Studio document engine tests — run with: bun scripts/test-image-document.ts
 *
 * The directive's sections 20.2/20.3/20.5: the document model, the
 * command layer, the layer registry's rules and the document-level
 * history — all pure, all run against the REAL modules. Rendering
 * semantics (20.4) live in scripts/test-render-plan.ts.
 */
import {
  DOCUMENT_SCHEMA_VERSION,
  stableId,
  type CropLayer,
  type EnhanceLayer,
  type ImageDocument,
  type ResizeLayer,
} from "../src/image-studio/document/document-types";
import { createDocument, migrateDocument } from "../src/image-studio/document/document-factory";
import {
  addLayer,
  updateLayerSettings,
  setLayerState,
  renameLayer,
  removeLayer,
  duplicateLayer,
  reorderLayer,
  setExportSettings,
} from "../src/image-studio/document/commands";
import { initValueHistory, pushValue, undoValue, redoValue } from "../src/lib/history";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}
const asset = {
  id: "asset-1",
  fileName: "photo.jpg",
  mimeType: "image/jpeg",
  fileSize: 123_456,
  width: 2000,
  height: 1000,
};
const doc0 = () => createDocument(asset as never);

/* ── factory + schema ── */
const d = doc0();
check("document starts at schema v1", d.schemaVersion, DOCUMENT_SCHEMA_VERSION);
check("document name comes from the file", d.name, "photo");
check("document holds asset metadata only (no pixels)", "img" in d.asset || "pixels" in d.asset || "data" in d.asset, false);
check("export settings default to keep/null", d.exportSettings, { format: "keep", qualityPct: null, targetKB: null });
check("stable ids never repeat", stableId("x") !== stableId("x"), true);
check("two documents never share an id", doc0().id !== doc0().id, true);

/* migrations */
check("schema v1 migrates to itself", migrateDocument(structuredClone(d)).ok, true);
check("newer schema refuses with a reason", migrateDocument({ ...structuredClone(d), schemaVersion: 99 }).reason?.includes("newer"), true);
check("malformed document refuses", migrateDocument({ schemaVersion: 1, id: 5 }).ok, false);
check("non-object refuses", migrateDocument("nope").ok, false);

/* ── commands: add / rank-ordered insertion ── */
const r1 = addLayer(d, "enhance");
check("addLayer accepts", r1.ok, true);
if (r1.ok) {
  check("new layer is appended", r1.document.layers[0]?.type, "enhance");
  check("layer got a stable id + default name", r1.document.layers[0]!.name, "Enhance");
}
const d1 = r1.ok ? r1.document : d;
const r2 = addLayer(d1, "transform");
check("transform (rank 0) inserts BEFORE enhance (rank 2)", r2.ok && r2.document.layers.map((l) => l.type).join(","), "transform,enhance");
const d2 = r2.ok ? r2.document : d1;
const r3 = addLayer(d2, "resize");
check("resize (rank 3) appends last", r3.ok && r3.document.layers.map((l) => l.type).join(","), "transform,enhance,resize");
const d3 = r3.ok ? r3.document : d2;
const r4 = addLayer(d3, "crop", { rect: { x: 0, y: 0, w: 500, h: 400 }, straightenDeg: 0 } as never);
check("crop (rank 1) slots between transform and enhance", r4.ok && r4.document.layers.map((l) => l.type).join(","), "transform,crop,enhance,resize");
const d4 = r4.ok ? r4.document : d3;

/* single-instance + multiplicity rules */
const r5 = addLayer(d4, "resize");
check("a second resize is refused with a reason", r5.ok === false && r5.reason.includes("already a Resize layer"), true);
const r6 = addLayer(d4, "transform");
check("a second transform is refused", r6.ok, false);
const rMulti = addLayer(d4, "enhance");
check("a second enhance is allowed (stacking)", rMulti.ok, true);

/* immutability */
const before = JSON.stringify(d4);
addLayer(d4, "enhance");
check("commands never mutate the input document", JSON.stringify(d4) === before, true);

/* ── validation ── */
const badEnhance = addLayer(d4, "enhance", { settings: { scale: 3, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, autoLevels: false } } as never);
check("invalid enhance scale (3×) is refused", badEnhance.ok, false);
const badCrop = addLayer(d4, "crop", { rect: { x: 0, y: 0, w: 0, h: 0 } } as never);
check("an empty crop selection is refused", badCrop.ok, false);
const badStraighten = addLayer(d4, "crop", { rect: { x: 0, y: 0, w: 100, h: 100 }, straightenDeg: 20 } as never);
check("straighten beyond ±15° is refused", badStraighten.ok, false);
const badResize = addLayer(d4, "resize", { settings: { mode: "percentage", percent: 0, side: "w", sidePx: 0, exactW: 0, exactH: 0, keepAspect: true, fitW: 0, fitH: 0, presetW: 0, presetH: 0, allowEnlarging: false } } as never);
check("resize percent 0 is refused", badResize.ok, false);

/* ── update / state / rename / lock ── */
const crop = d4.layers.find((l): l is CropLayer => l.type === "crop")!;
const up = updateLayerSettings(d4, crop.id, { rect: { x: 10, y: 10, w: 800, h: 600 } });
check("crop settings update keeps identity", up.ok && (up.document.layers.find((l) => l.id === crop.id) as CropLayer).rect.w, 800);
check("update bumps the revision", up.ok && up.document.revision, d4.revision + 1);
const vis = setLayerState(d4, crop.id, { visible: false });
check("hiding keeps the layer + settings", vis.ok && (vis.document.layers.find((l) => l.id === crop.id) as CropLayer).visible, false);
const ren = renameLayer(d4, crop.id, "Sky crop");
check("rename works", ren.ok && ren.document.layers.find((l) => l.id === crop.id)?.name, "Sky crop");
check("empty rename is refused", renameLayer(d4, crop.id, "  ").ok, false);
const locked = setLayerState(d4, crop.id, { locked: true });
const dLocked = locked.ok ? locked.document : d4;
const lockedEdit = updateLayerSettings(dLocked, crop.id, { rect: { x: 0, y: 0, w: 1, h: 1 } });
check("a locked layer refuses edits (with the reason naming it)", lockedEdit.ok === false && lockedEdit.reason.includes("locked"), true);
const lockedDelete = removeLayer(dLocked, crop.id);
check("a locked layer refuses deletion", lockedDelete.ok, false);

/* ── reorder rules ── */
const down = reorderLayer(d4, crop.id, "down");
check("crop cannot move down past enhance (cross-type refused with the note)", down.ok === false && down.reason.includes("cannot move"), true);
const enh2 = addLayer(d4, "enhance");
const d5 = enh2.ok ? enh2.document : d4;
const enhIds = d5.layers.filter((l) => l.type === "enhance").map((l) => l.id);
const swap = reorderLayer(d5, enhIds[0]!, "down");
check("adjacent same-type reorder is allowed", swap.ok, true);
check("the swap only exchanges neighbours", swap.ok && swap.document.layers.map((l) => l.id).join("|") !== d5.layers.map((l) => l.id).join("|"), true);
const first = d4.layers[0]!;
const upRefused = reorderLayer(d4, first.id, "up");
check("moving the first layer up is refused honestly", upRefused.ok === false && upRefused.reason.includes("already first"), true);

/* ── duplicate / remove ── */
const dup = duplicateLayer(d4, crop.id);
check("duplicate copies the layer with a new id", dup.ok && dup.document.layers.filter((l) => l.type === "crop").length, 2);
check("duplicate never reuses an id", dup.ok && dup.document.layers.filter((l) => l.type === "crop").every((l, i, a) => a.findIndex((x) => x.id === l.id) === i), true);
const dupResize = duplicateLayer(d4, (d4.layers.find((l) => l.type === "resize") as ResizeLayer).id);
check("duplicating the single-instance resize is refused", dupResize.ok, false);
const del = removeLayer(d4, crop.id);
check("remove deletes only the target", del.ok && !del.document.layers.some((l) => l.id === crop.id) && del.document.layers.length === d4.layers.length - 1, true);
check("removing an unknown layer is refused", removeLayer(d4, "nope").ok, false);

/* ── export settings command ── */
const ex = setExportSettings(d4, { format: "webp", qualityPct: 82, targetKB: 100 });
check("export settings update", ex.ok && ex.document.exportSettings, { format: "webp", qualityPct: 82, targetKB: 100 });

/* ── document-level history (section 20.5) ── */
let h = initValueHistory(doc0());
const states: ImageDocument[] = [h.present];
const run = (fn: (_doc: ImageDocument) => ReturnType<typeof addLayer>) => {
  const res = fn(h.present);
  if (res.ok) {
    h = pushValue(h, res.document);
    states.push(res.document);
  }
};
run((doc) => addLayer(doc, "enhance"));
run((doc) => addLayer(doc, "crop", { rect: { x: 0, y: 0, w: 500, h: 500 }, straightenDeg: 0 } as never));
run((doc) => addLayer(doc, "crop", { rect: { x: 50, y: 50, w: 300, h: 300 }, straightenDeg: 0 } as never));
run((doc) => reorderLayer(doc, doc.layers[1]!.id, "up"));
check("four accepted commands → four history steps", h.past.length, 4);
const undone1 = undoValue(h);
check("undo #1 restores the pre-reorder stack", undone1 && undone1.present.layers.map((l) => l.type).join(","), "crop,crop,enhance");
h = undone1 ?? h;
const undone2 = undoValue(h);
check("undo #2 removes the second crop", undone2 && undone2.present.layers.length, 2);
h = undone2 ?? h;
const undone3 = undoValue(h);
check("undo #3 leaves the bare enhance layer", undone3 && undone3.present.layers.map((l) => l.type).join(","), "enhance");
h = undone3 ?? h;
check("the original asset survives every undo", h.present.asset.id, asset.id);
check("the original asset record is byte-identical", JSON.stringify(h.present.asset), JSON.stringify(asset));
const redone1 = redoValue(h);
check("redo #1 recreates the crop layer", redone1 && redone1.present.layers.length, 2);
h = redone1 ?? h;
/* visibility at the document level */
const vis2 = setLayerState(h.present, h.present.layers[0]!.id, { visible: false });
h = pushValue(h, vis2.ok ? vis2.document : h.present);
check("a hidden layer keeps its settings for undo", (undoValue(h)?.present.layers[0] as EnhanceLayer).visible, true);
const cap = 3;
let hc = initValueHistory(doc0());
for (let i = 0; i < 10; i += 1) {
  const res = addLayer(hc.present, "enhance");
  if (res.ok) hc = pushValue(hc, res.document, cap);
}
check("history cap keeps the newest states only", hc.past.length, cap);

console.log(failures === 0 ? "\nALL DOCUMENT TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

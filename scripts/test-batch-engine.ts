/* v1.15.01 (wave V1.20) — the batch engine
 * run with: bun scripts/test-batch-engine.ts
 * Covers: recipe validation (format, quality, enlarge guard), the
 * per-file plan (names, dims, keep-fallback, honest notes), the
 * summary rollup. */
import {
  DEFAULT_BATCH_RECIPE,
  batchSummary,
  planBatchFile,
  validateRecipe,
} from "../src/image-studio/engines/batch-engine";
import type { ResizeTargetInput } from "../src/image-studio/engines/resize-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

const FIT_1600: ResizeTargetInput = {
  mode: "fit", percent: 100, side: "w", sidePx: 0,
  exactW: 0, exactH: 0, keepAspect: true, fitW: 1600, fitH: 1600,
  presetW: 0, presetH: 0, allowEnlarging: false,
};
const EXACT_CROP: ResizeTargetInput = {
  mode: "exact", percent: 100, side: "w", sidePx: 0,
  exactW: 400, exactH: 400, keepAspect: true, fitW: 0, fitH: 0,
  presetW: 0, presetH: 0, allowEnlarging: false,
};

/* 1 — recipe validation */
check("the default recipe is valid", validateRecipe(DEFAULT_BATCH_RECIPE), null);
check("quality below 40 is refused", validateRecipe({ ...DEFAULT_BATCH_RECIPE, qualityPct: 10 })?.includes("40 and 100"), true);
check("quality above 100 is refused", validateRecipe({ ...DEFAULT_BATCH_RECIPE, qualityPct: 150 })?.includes("40 and 100"), true);
check("an unknown format is refused", validateRecipe({ ...DEFAULT_BATCH_RECIPE, format: "heic" as never })?.includes("supported output format"), true);
check("an enlarging fit is refused honestly", validateRecipe({ ...DEFAULT_BATCH_RECIPE, resize: { ...FIT_1600, fitW: 9999, fitH: 9999 } })?.includes("enlarges the picture"), true);
check("a shrinking fit passes", validateRecipe({ ...DEFAULT_BATCH_RECIPE, resize: { ...FIT_1600, fitW: 900, fitH: 900 } }), null);

/* 2 — the per-file plan: keep size, keep format */
{
  const plan = planBatchFile("holiday.jpg", "image/jpeg", 4000, 3000, DEFAULT_BATCH_RECIPE);
  check("keep-size produces no resize target", plan.target, null);
  check("keep-format honours jpeg", [plan.mime, plan.ext], ["image/jpeg", "jpg"]);
  check("no suffix without resize", plan.outName, "holiday.jpg");
  check("no notes for the identity plan", plan.notes.length, 0);
}

/* 3 — the plan applies the resize maths (the shared engine) */
{
  const plan = planBatchFile("holiday.jpg", "image/jpeg", 4000, 3000, { ...DEFAULT_BATCH_RECIPE, resize: FIT_1600 });
  check("fit-1600 targets 1600 × 1200", plan.target ? [plan.target.width, plan.target.height] : null, [1600, 1200]);
  check("the name carries the target dims", plan.outName, "holiday-1600x1200.jpg");
  const crop = planBatchFile("square.png", "image/png", 800, 600, { ...DEFAULT_BATCH_RECIPE, resize: EXACT_CROP });
  check("exact + keepAspect = cover", crop.target?.fit, "cover");
  check("the cover note is honest", (crop.notes.join(" ").includes("Centred crop")), true);
  check("png keeps png through a resize", crop.ext, "png");
}

/* 4 — format conversion + the honest keep fallback */
{
  const webp = planBatchFile("doc.png", "image/png", 500, 500, { ...DEFAULT_BATCH_RECIPE, format: "webp" });
  check("png → webp conversion plans the right ext", [webp.mime, webp.ext], ["image/webp", "webp"]);
  check("the converted name follows", webp.outName, "doc.webp");
  const fallback = planBatchFile("photo.heic", "image/heic", 500, 500, DEFAULT_BATCH_RECIPE);
  check("an unencodable keep falls back to PNG", fallback.mime, "image/png");
  check("the fallback note says so", fallback.notes.some((n) => n.includes("saved as PNG")), true);
}

/* 5 — the summary rollup */
{
  const rows = [
    { sourceName: "a.jpg", outName: "a.jpg", status: "ok", bytes: 100, note: null },
    { sourceName: "b.jpg", outName: "b.jpg", status: "ok", bytes: 250, note: null },
    { sourceName: "c.jpg", outName: "c.jpg", status: "failed", bytes: null, note: "decode" },
    { sourceName: "d.jpg", outName: "d.jpg", status: "skipped", bytes: null, note: "budget" },
  ] as const;
  const summary = batchSummary(rows as never);
  check("the summary counts ok/failed/skipped", [summary.ok, summary.failed, summary.skipped], [2, 1, 1]);
  check("the summary sums the bytes", summary.totalBytes, 350);
}

console.log(failures === 0 ? "\nALL BATCH ENGINE TESTS PASSED" : `\n${failures} BATCH TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

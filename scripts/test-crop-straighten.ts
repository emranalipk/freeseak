/* Straighten math verification — run with: bun scripts/test-crop-straighten.ts
 *
 * v1.13.0 (Image Studio R4 Phase 1): the property test now imports the
 * REAL engine (src/lib/crop-straighten.ts). The M4-B inventory flagged
 * that this test re-implemented `inscribedRect` locally — proving
 * nothing about the code the tool actually ships. The only local maths
 * left is `inside()`, the INDEPENDENT verifier: it re-derives corner
 * containment from first principles on purpose, so it can catch an
 * engine bug instead of parroting it.
 *
 * drawTransformed/renderCropOutput need a DOM canvas, so their
 * correctness rides on the geometry helpers below (bun-tested) plus the
 * landing suite's source scans that the component renders through them. */
import {
  MAX_OUTPUT_PIXELS,
  aspectBox,
  baseDimsAfterRotation,
  clampCrop,
  cropSuffix,
  fullBox,
  inscribedRect,
  scaleForCap,
} from "../src/lib/crop-straighten";

let failures = 0;
function inside(W: number, H: number, deg: number, w: number, h: number): boolean {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  // box corners in the image's own frame (rotate box corners by ∓deg)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const u = sx * (w / 2) * c + sy * (h / 2) * s;   // rotate by +deg
    const v = -sx * (w / 2) * s + sy * (h / 2) * c;
    if (Math.abs(u) > W / 2 + 1e-6 || Math.abs(v) > H / 2 + 1e-6) return false;
  }
  return true;
}
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

// exact regressions against the REAL engine
const r1 = inscribedRect(1000, 1000, 15);
if (Math.abs(r1.w - 816.5) > 0.5 || Math.abs(r1.h - 816.5) > 0.5) { failures++; console.log("FAIL square 15°:", r1); } else console.log("PASS square 1000 15° =", r1.w.toFixed(1));
const r2 = inscribedRect(6000, 400, 15);
if (Math.abs(r2.w - 772.8) > 0.5 || Math.abs(r2.h - 207.1) > 0.5) { failures++; console.log("FAIL wide 15°:", r2); } else console.log("PASS wide 6000×400 15° =", r2.w.toFixed(1), "×", r2.h.toFixed(1));
const r3 = inscribedRect(100, 600, 15);
if (Math.abs(r3.w - 51.76) > 0.5 || Math.abs(r3.h - 193.1) > 0.5) { failures++; console.log("FAIL tall 15°:", r3); } else console.log("PASS tall 100×600 15° =", r3.w.toFixed(1), "×", r3.h.toFixed(1));
const r4 = inscribedRect(640, 480, 0);
if (r4.w !== 640 || r4.h !== 480) { failures++; console.log("FAIL 0°:", r4); } else console.log("PASS 0° identity");

// property sweep: 300 random aspect/angle combos, all four corners inside
let bad = 0;
for (let i = 0; i < 300; i++) {
  const W = 40 + Math.random() * 6000;
  const H = 40 + Math.random() * 6000;
  const deg = (Math.random() * 30 - 15);
  const { w, h } = inscribedRect(W, H, deg);
  if (w <= 0 || h <= 0 || !inside(W, H, deg, w, h)) bad++;
}
console.log(bad === 0 ? "PASS property sweep: 300/300 boxes fully inside the tilted image" : `FAIL property sweep: ${bad} boxes poke outside`);
failures += bad;

// the helpers the component now drives through the engine
check("rotation swaps dims at 90/270", [baseDimsAfterRotation(800, 600, 0), baseDimsAfterRotation(800, 600, 90), baseDimsAfterRotation(800, 600, 270)], [{ w: 800, h: 600 }, { w: 600, h: 800 }, { w: 600, h: 800 }]);
check("fullBox is the whole working area", fullBox(300, 200), { x: 0, y: 0, w: 300, h: 200 });
check("aspectBox centres a 1:1 box", aspectBox(400, 200, 1), { x: 100, y: 0, w: 200, h: 200 });
check("aspectBox binds to the shorter side", aspectBox(200, 400, 4 / 3)!.w.toFixed(4), (200).toFixed(4));
check("aspectBox passes Free through as null", aspectBox(400, 200, null), null);
check("clampCrop shrinks into the tightened area", clampCrop({ x: 10, y: 10, w: 500, h: 400 }, 300, 250), { x: 0, y: 0, w: 300, h: 250 });
check("clampCrop drags the origin back inside", clampCrop({ x: 250, y: 200, w: 100, h: 80 }, 300, 250), { x: 200, y: 170, w: 100, h: 80 });
check("clampCrop keeps a hairline box honest (no min floor — that's the drag's job)", clampCrop({ x: 0, y: 0, w: 4, h: 4 }, 300, 250), { x: 0, y: 0, w: 4, h: 4 });
check("clampCrop survives null", clampCrop(null, 300, 250), null);
check("scaleForCap passes safe areas through", scaleForCap(1000, 1000), 1);
check("scaleForCap caps oversized areas", Math.abs(scaleForCap(10000, 10000) - Math.sqrt(MAX_OUTPUT_PIXELS / 1e8)) < 1e-12, true);
check("suffix: cropped wins when the box is smaller", cropSuffix({ x: 0, y: 0, w: 100, h: 100 }, 200, 200, { rotation: 90, straightenDeg: 0, flipH: false, flipV: false }), "cropped");
check("suffix: rotated when only transforms ran", cropSuffix(fullBox(200, 200), 200, 200, { rotation: 90, straightenDeg: 0, flipH: false, flipV: false }), "rotated");
check("suffix: edited as the fallback", cropSuffix(fullBox(200, 200), 200, 200, { rotation: 0, straightenDeg: 0, flipH: false, flipV: false }), "edited");
check("suffix: a hairline crop still counts", cropSuffix({ x: 0, y: 0, w: 200 - 0.3, h: 200 }, 200, 200, { rotation: 0, straightenDeg: 0, flipH: false, flipV: false }), "edited");

// engine purity: no React/Next in the crop engine (M4-A rule)
const { readFileSync } = await import("node:fs");
const engineSrc = readFileSync(new URL("../src/lib/crop-straighten.ts", import.meta.url), "utf8");
check("crop engine imports no React/Next", /from\s+["'](react|next)/.test(engineSrc), false);
check("crop engine holds no tool UI state", /useState|useCallback|toast\./.test(engineSrc), false);

console.log(failures === 0 ? "\nALL STRAIGHTEN TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

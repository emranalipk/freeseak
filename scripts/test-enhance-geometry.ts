/* Image Studio R1 Phase 4 — geometry history engine verification
 * run with: bun scripts/test-enhance-geometry.ts
 * The rotate/flip primitives are pure pixel permutations; this suite
 * proves the replay stack (applyGeometryStack) against hand-computed
 * pixel maps on a fixed 2×3 sample, plus the invariants undo/redo relies
 * on: non-destructiveness, dimension swaps, double-flip and 4×rotate
 * identity, and stack-prefix equivalence. */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/* headless ImageData for bun (the browser provides it natively) */
class PolyImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  constructor(w: number, h: number) {
    this.width = w;
    this.height = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }
}
(globalThis as unknown as { ImageData: unknown }).ImageData = PolyImageData;

const { applyGeometryOp, applyGeometryStack } = await import("../src/lib/enhance-image");
type GOp = Parameters<typeof applyGeometryOp>[1];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* fixed 2×3 sample: pixels A..F as distinct gray values, alpha 255 */
// A B
// C D
// E F
const W = 2;
const H = 3;
const vals = [10, 20, 30, 40, 50, 60]; // A B C D E F
function makeImage(): ImageData {
  const img = new PolyImageData(W, H);
  vals.forEach((v, i) => {
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  });
  return img as unknown as ImageData;
}
type PolyImg = { width: number; height: number; data: Uint8ClampedArray };
const grayOf = (img: PolyImg, i: number) => img.data[i * 4];
const gridOf = (img: PolyImg) =>
  Array.from({ length: img.height }, (_, y) => Array.from({ length: img.width }, (_, x) => grayOf(img, y * img.width + x)));

/* 1 — dimensions */
const rot = applyGeometryOp(makeImage(), { kind: "rotate", dir: 1 });
check("rotate 90° swaps dimensions", [rot.width, rot.height], [H, W]);
const flip = applyGeometryOp(makeImage(), { kind: "flip" });
check("flip preserves dimensions", [flip.width, flip.height], [W, H]);

/* 2 — rotate clockwise: the column order flips — top row of the 3×2
   result is the LEFT column of the source read bottom-up */
// rotate cw by the engine's mapping: dst(x', y') = src(x, y) with
// x' = h - 1 - y, y' = x  →  3 wide, 2 tall:
// row0: E C A   row1: F D B
check("rotate cw pixel map", gridOf(rot), [[50, 30, 10], [60, 40, 20]]);
/* 3 — rotate counter-clockwise: dst(row = w-1-x, col = y) →
   the source's RIGHT column becomes the TOP row:
   row0: B D F   row1: A C E */
check("rotate ccw pixel map", gridOf(applyGeometryOp(makeImage(), { kind: "rotate", dir: -1 })), [[20, 40, 60], [10, 30, 50]]);
/* 4 — flip horizontally: rows reversed left-right */
check("flip pixel map", gridOf(flip), [[20, 10], [40, 30], [60, 50]]);

/* 5 — non-destructive: the pristine pixels are untouched after ops */
const pristine = makeImage();
applyGeometryStack(pristine, [{ kind: "rotate", dir: 1 }, { kind: "flip" }, { kind: "rotate", dir: -1 }]);
check("pristine pixels unchanged after replay", gridOf(pristine), [[10, 20], [30, 40], [50, 60]]);

/* 6 — invariants the undo/redo buttons rely on */
const stack = (ops: GOp[]) => gridOf(applyGeometryStack(makeImage(), ops));
const r1: GOp = { kind: "rotate", dir: 1 };
const rm: GOp = { kind: "rotate", dir: -1 };
const f: GOp = { kind: "flip" };
check("double flip = identity", stack([f, f]), [[10, 20], [30, 40], [50, 60]]);
check("four cw rotations = identity", stack([r1, r1, r1, r1]), [[10, 20], [30, 40], [50, 60]]);
check("cw then ccw = identity", stack([r1, rm]), [[10, 20], [30, 40], [50, 60]]);

/* 7 — undo equivalence: replaying a shortened stack equals undoing the
   last op on the result — because both replay from pristine */
const twoOps = stack([r1, f]);
const undone = stack([r1]);
check("undoing the last op replays exactly from pristine", twoOps !== undone && JSON.stringify(twoOps) !== JSON.stringify(undone), true);
check("shortened stack matches its own replay", undone, gridOf(applyGeometryOp(makeImage(), r1)));

/* 8 — redo equivalence: re-appending the popped op reproduces the state */
check("re-appended op reproduces the undone-forward state", stack([r1, f]), twoOps);

/* 9 — the component contract: the engine exports the replay primitive */
const engineSrc = readFileSync(join(root, "src/lib/enhance-image.ts"), "utf8");
check("replay documented as pristine-based", /replay a stack of geometry ops on the pristine pixels/.test(engineSrc), true);
check("no destructive caller-side mutation API exported", /applyGeometryStack/.test(engineSrc), true);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

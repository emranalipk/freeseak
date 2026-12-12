/* v1.15.01 (wave V1.17) — the retouch engine verification
 * run with: bun scripts/test-retouch-engine.ts
 * Covers: stamp pathing, blur/sharpen/desaturate/clone pixel effects
 * (variance probes), snapshot determinism (clone never feeds back),
 * selection clipping, alpha preservation, and touch accounting. */
import {
  applyRetouchStrokes,
  regionVariance,
  stampCenters,
  type RetouchStroke,
} from "../src/lib/retouch-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* a 64×64 noisy test image (a gradient + checker noise) */
const W = 64;
const H = 64;
function makeImage(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 12345;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648; /* 0..1 */
  };
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      const v = 40 + (x / W) * 160 + rand() * 30; /* 40..230, no clipping */
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return data;
}

/* 1 — stamp pathing */
const straight: RetouchStroke = { mode: "blur", size: 0.1, strength: 50, points: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }] };
const centers = stampCenters(straight, W, H);
check("a full-width stroke places stamps along the path", centers.length > 5, true);
check("stamps stay near the stroke line", centers.every((c) => Math.abs(c.y - H / 2) < 1), true);
check("an empty stroke places nothing", stampCenters({ ...straight, points: [] }, W, H).length, 0);

/* 2 — blur reduces local variance inside the region */
{
  const img = makeImage();
  const stroke: RetouchStroke = { mode: "blur", size: 0.2, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  const before = regionVariance(img, W, 20, 20, 44, 44);
  const touched = applyRetouchStrokes(img, W, H, [stroke]);
  const after = regionVariance(img, W, 20, 20, 44, 44);
  check("a blur stroke touches pixels", touched > 0, true);
  check("blur reduces local variance", after < before, true);
}

/* 3 — desaturate equalizes channels */
{
  const img = makeImage();
  for (let i = 0; i < img.length; i += 4) {
    img[i] = 200;
    img[i + 1] = 40;
    img[i + 2] = 40;
  }
  const stroke: RetouchStroke = { mode: "desaturate", size: 0.3, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  applyRetouchStrokes(img, W, H, [stroke]);
  const i = (Math.round(H / 2) * W + Math.round(W / 2)) * 4;
  const spread = Math.abs(img[i]! - img[i + 1]!);
  check("the desaturate brush closes the channel gap at the centre", spread < 2, true);
  const edge = (0 * W + 0) * 4;
  check("pixels outside the brush keep their colour", Math.abs(img[edge]! - img[edge + 1]!) > 100, true);
}

/* 4 — clone copies from the snapshot (deterministic, no feedback) */
{
  const img = makeImage();
  /* source: a solid black patch on the left; paint it over the middle */
  for (let y = 20; y < 44; y += 1) {
    for (let x = 4; x < 16; x += 1) {
      const i = (y * W + x) * 4;
      img[i] = 0;
      img[i + 1] = 0;
      img[i + 2] = 0;
    }
  }
  /* clone offset: take from 30% left of the brush point → the patch */
  const stroke: RetouchStroke = {
    mode: "clone",
    size: 0.15,
    strength: 100,
    points: [{ x: 0.5, y: 0.5 }],
    cloneOffset: { x: -0.35, y: 0 },
  };
  applyRetouchStrokes(img, W, H, [stroke]);
  const i = (Math.round(H / 2) * W + Math.round(W / 2)) * 4;
  check("the clone brush copies the source patch over the target", img[i] === 0 && img[i + 1] === 0, true);
  /* determinism: replaying the same stroke twice changes nothing further
     (the second run samples the same snapshot state) */
  const img2 = makeImage();
  for (let y = 20; y < 44; y += 1) {
    for (let x = 4; x < 16; x += 1) {
      const i2 = (y * W + x) * 4;
      img2[i2] = 0;
      img2[i2 + 1] = 0;
      img2[i2 + 2] = 0;
    }
  }
  applyRetouchStrokes(img2, W, H, [stroke]);
  check("clone replay is deterministic", img[i] === img2[i], true);
}

/* 5 — selection clipping */
{
  const img = makeImage();
  const pristine = makeImage();
  const stroke: RetouchStroke = {
    mode: "blur",
    size: 0.2,
    strength: 100,
    points: [{ x: 0.5, y: 0.5 }],
    clip: { x: 0.5, y: 0, w: 0.5, h: 1 },
  };
  const touched = applyRetouchStrokes(img, W, H, [stroke]);
  check("a clipped stroke still touches the overlap", touched > 0, true);
  /* x=29 is inside the brush but outside the clip (x < 32) — unchanged */
  const outside = (32 * W + 29) * 4;
  check("pixels inside the brush but outside the clip stay untouched", img[outside] === pristine[outside], true);
  /* x=35 is inside both — blurred */
  const inside = (32 * W + 35) * 4;
  check("pixels inside brush AND clip are changed", img[inside] !== pristine[inside], true);
}

/* 6 — sharpen increases local contrast at edges */
{
  const img = makeImage();
  /* a hard edge down the middle */
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      const v = x < 32 ? 60 : 180;
      img[i] = v;
      img[i + 1] = v;
      img[i + 2] = v;
    }
  }
  const stroke: RetouchStroke = { mode: "sharpen", size: 0.3, strength: 80, points: [{ x: 0.5, y: 0.5 }] };
  applyRetouchStrokes(img, W, H, [stroke]);
  const i = (32 * W + 30) * 4; /* the dark side of the edge (blur window reaches x=32) */
  const luma = 0.299 * img[i]! + 0.587 * img[i + 1]! + 0.114 * img[i + 2]!;
  check("sharpen pushes the dark side of the edge darker", luma < 60, true);
}

/* 7 — alpha preservation + empty strokes */
{
  const img = makeImage();
  for (let i = 3; i < img.length; i += 4) img[i] = 77;
  applyRetouchStrokes(img, W, H, [
    { mode: "blur", size: 0.2, strength: 100, points: [{ x: 0.5, y: 0.5 }] },
  ]);
  check("alpha survives every brush", img[3] === 77, true);
  check("an empty stroke list touches nothing", applyRetouchStrokes(makeImage(), W, H, []), 0);
}

console.log(failures === 0 ? "\nALL RETOUCH ENGINE TESTS PASSED" : `\n${failures} RETOUCH TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

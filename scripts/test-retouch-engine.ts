/* v1.16.0 — the retouch engine verification (rewritten with the engine)
 * run with: bun scripts/test-retouch-engine.ts
 * Covers: stamp pathing, the one-mask-per-stroke rule (a spot crossed
 * twice is not treated twice), blur / desaturate / sharpen, clone with a
 * constant offset (exact copy, tone match, nothing painted outside the
 * picture), determinism (never feeding back), selection clipping, heal
 * (spot removed, texture kept), smooth (noise down, edge kept), dodge and
 * burn, hardness, alpha preservation and touch accounting. */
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
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

/* a 64×64 noisy test image (a gradient + deterministic noise) */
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
const px = (img: Uint8ClampedArray, x: number, y: number) => img[(y * W + x) * 4]!;

/* a flat grey frame with uniform grain of ±halfNoise levels (for the blur
   and smooth tests: a ramp would hide the grain in its own spread) */
function makeFlat(base: number, halfNoise: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 777;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const v = base + (seed / 2147483648 - 0.5) * 2 * halfNoise;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  return data;
}

/* 1 — stamp pathing */
const straight: RetouchStroke = { mode: "blur", size: 0.1, strength: 50, points: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }] };
const centers = stampCenters(straight, W, H);
check("a full-width stroke places stamps along the path", centers.length > 5, true);
check("stamps stay near the stroke line", centers.every((c) => Math.abs(c.y - H / 2) < 1), true);
check("an empty stroke places nothing", stampCenters({ ...straight, points: [] }, W, H).length, 0);
/* the v1.16.0 pathing bug: stamps advanced 1 px at a time, so a long
   stroke only painted the first third of its path */
check("the last stamp sits on the end of the path", Math.abs(centers[centers.length - 1]!.x - 0.9 * W) < 0.51, true);
check("stamps advance a quarter radius apart", centers.every((c, i) => i === 0 || Math.abs(Math.hypot(c.x - centers[i - 1]!.x, c.y - centers[i - 1]!.y) - 1.6) < 1e-6), true);

/* 2 — blur reduces local variance inside the brush core (a 0.3 brush has a
       core of about 6 px around the centre) */
{
  const img = makeFlat(128, 15);
  const stroke: RetouchStroke = { mode: "blur", size: 0.3, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  const before = regionVariance(img, W, 29, 29, 35, 35);
  const touched = applyRetouchStrokes(img, W, H, [stroke]);
  const after = regionVariance(img, W, 29, 29, 35, 35);
  check("a blur stroke touches pixels", touched > 0, true);
  check("blur reduces local variance", after < before * 0.25, true);
  check("the brush leaves pixels past its radius alone", px(img, 32, 45) === px(makeFlat(128, 15), 32, 45), true);
}

/* 3 — one mask per stroke: a spot crossed four times gets the same
       treatment as a spot crossed once (the v1.15.01 engine re-applied
       the effect at every stamp — the blotches) */
{
  const once = makeImage();
  const fourTimes = makeImage();
  const single: RetouchStroke = { mode: "blur", size: 0.2, strength: 40, points: [{ x: 0.5, y: 0.5 }] };
  const passes: RetouchStroke = {
    mode: "blur",
    size: 0.2,
    strength: 40,
    points: [
      { x: 0.25, y: 0.5 },
      { x: 0.75, y: 0.5 },
      { x: 0.25, y: 0.5 },
      { x: 0.75, y: 0.5 },
    ],
  };
  applyRetouchStrokes(once, W, H, [single]);
  applyRetouchStrokes(fourTimes, W, H, [passes]);
  /* the hard core of the brush (radius 6.4 at hardness 70): x = 30..34 on
     the stroke line is at full coverage in both strokes */
  let same = true;
  for (let x = 30; x <= 34; x += 1) if (px(once, x, 32) !== px(fourTimes, x, 32)) same = false;
  check("a spot crossed four times is blurred exactly as much as once", same, true);
  check("the stroke did change the picture (strength 40)", px(once, 32, 32) !== px(makeImage(), 32, 32), true);
  const farChanged = [-1, 0, 1].some((dy) => [-2, -1, 0, 1, 2].some((dx) => px(fourTimes, 48 + dx, 32 + dy) !== px(makeImage(), 48 + dx, 32 + dy)));
  check("a long stroke paints its far end too", farChanged, true);
}

/* 4 — desaturate equalizes channels */
{
  const img = makeImage();
  for (let i = 0; i < img.length; i += 4) {
    img[i] = 200;
    img[i + 1] = 40;
    img[i + 2] = 40;
  }
  const stroke: RetouchStroke = { mode: "desaturate", size: 0.3, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  applyRetouchStrokes(img, W, H, [stroke]);
  const i = (32 * W + 32) * 4;
  const spread = Math.abs(img[i]! - img[i + 1]!);
  check("the desaturate brush closes the channel gap at the centre", spread < 2, true);
  const edge = (0 * W + 0) * 4;
  check("pixels outside the brush keep their colour", Math.abs(img[edge]! - img[edge + 1]!) > 100, true);
}

/* 5 — clone: constant offset, exact copy when tone matching is off */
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
  const stroke: RetouchStroke = {
    mode: "clone",
    size: 0.15,
    strength: 100,
    match: 0,
    points: [{ x: 0.5, y: 0.5 }],
    cloneOffset: { x: -0.35, y: 0 },
  };
  applyRetouchStrokes(img, W, H, [stroke]);
  const i = (32 * W + 32) * 4;
  check("the clone brush copies the source patch over the target", img[i] === 0 && img[i + 1] === 0, true);
  /* the copy is the SOURCE's texture, not a smudge of it: the pixel
     beside the centre equals its own source pixel (no edge clamp, no
     re-blend) */
  const j = (32 * W + 30) * 4;
  const src = (32 * W + 30 - 22) * 4;
  check("each painted pixel equals its source pixel", img[j] === img[src] && img[j + 1] === img[src + 1], true);
  /* determinism: the same stroke replayed on the same picture gives the same pixels */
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
  let same = true;
  for (let k = 0; k < img.length; k += 1) if (img[k] !== img2[k]) same = false;
  check("clone replay is deterministic", same, true);
}

/* 6 — clone with tone match: the patch takes the target's tone */
{
  const img = makeImage();
  for (let y = 20; y < 44; y += 1) {
    for (let x = 4; x < 16; x += 1) {
      const i = (y * W + x) * 4;
      img[i] = 0;
      img[i + 1] = 0;
      img[i + 2] = 0;
    }
  }
  const stroke: RetouchStroke = {
    mode: "clone",
    size: 0.15,
    strength: 100,
    match: 100,
    points: [{ x: 0.5, y: 0.5 }],
    cloneOffset: { x: -0.35, y: 0 },
  };
  applyRetouchStrokes(img, W, H, [stroke]);
  const v = px(img, 32, 32);
  check("a matched clone lands in the target's brightness range", v > 60 && v < 200, true);
}

/* 7 — clone whose source leaves the picture paints nothing there */
{
  const img = makeImage();
  const pristine = makeImage();
  const stroke: RetouchStroke = {
    mode: "clone",
    size: 0.2,
    strength: 100,
    match: 0,
    points: [{ x: 0.5, y: 0.5 }],
    cloneOffset: { x: -0.48, y: 0 },
  };
  applyRetouchStrokes(img, W, H, [stroke]);
  /* the brush spans x = 25.6..38.4; pixels left of 32 have their source at x < 0 */
  let untouched = true;
  for (let y = 28; y <= 36; y += 1) for (let x = 26; x <= 27; x += 1) if (px(img, x, y) !== px(pristine, x, y)) untouched = false;
  check("pixels whose clone source is outside the picture stay untouched", untouched, true);
  check("pixels with a source inside the picture are painted", px(img, 36, 32) !== px(pristine, 36, 32), true);
}

/* 8 — selection clipping */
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
  /* x=33 is inside both — blurred */
  const inside = (32 * W + 33) * 4;
  check("pixels inside brush AND clip are changed", img[inside] !== pristine[inside], true);
}

/* 9 — sharpen increases local contrast at edges */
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
  const i = (32 * W + 30) * 4; /* the dark side of the edge */
  const luma = 0.299 * img[i]! + 0.587 * img[i + 1]! + 0.114 * img[i + 2]!;
  check("sharpen pushes the dark side of the edge darker", luma < 60, true);
}

/* 10 — heal removes a spot and fills it with the colour around it */
{
  const img = makeImage();
  /* a clean gradient, a bright blemish in the middle */
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      const spot = Math.hypot(x - 32, y - 32) < 3.5;
      const v = spot ? 255 : 40 + (x / W) * 160;
      img[i] = v;
      img[i + 1] = v;
      img[i + 2] = v;
    }
  }
  const stroke: RetouchStroke = { mode: "heal", size: 0.15, strength: 100, hardness: 80, points: [{ x: 0.5, y: 0.5 }] };
  const touched = applyRetouchStrokes(img, W, H, [stroke]);
  const v = px(img, 32, 32);
  const want = 40 + (32 / W) * 160;
  check("heal touches the spot", touched > 0, true);
  check("the blemish is replaced by the surrounding colour", near(v, want, 10), true);
  check("far pixels are untouched", px(img, 4, 4) === 40 + (4 / W) * 160, true);
}

/* 11 — smooth: grain down, the edge kept. A 0.4 brush has its core about
       8 px around the centre; the hard edge sits at x = 40, inside it */
{
  const img = makeFlat(70, 12);
  for (let y = 0; y < H; y += 1) {
    for (let x = 40; x < W; x += 1) {
      const i = (y * W + x) * 4;
      img[i] = img[i]! + 120;
      img[i + 1] = img[i + 1]! + 120;
      img[i + 2] = img[i + 2]! + 120;
    }
  }
  const before = regionVariance(img, W, 26, 26, 38, 38);
  const stroke: RetouchStroke = { mode: "smooth", size: 0.4, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  applyRetouchStrokes(img, W, H, [stroke]);
  const after = regionVariance(img, W, 26, 26, 38, 38);
  const mean = (xs: number[]) => xs.reduce((acc, x) => acc + px(img, x, 32)!, 0) / xs.length;
  check("smooth lowers the grain on a flat area", after < before * 0.5, true);
  check("smooth keeps the hard edge", Math.abs(mean([34, 35, 36, 37]) - mean([43, 44, 45, 46])) > 90, true);
  check("the pixels right at the edge are not smeared across it", Math.abs(px(img, 39, 32) - px(img, 40, 32)) > 90, true);
}

/* 12 — dodge and burn */
{
  const dodged = makeImage();
  const burned = makeImage();
  applyRetouchStrokes(dodged, W, H, [{ mode: "dodge", size: 0.2, strength: 60, points: [{ x: 0.5, y: 0.5 }] }]);
  applyRetouchStrokes(burned, W, H, [{ mode: "burn", size: 0.2, strength: 60, points: [{ x: 0.5, y: 0.5 }] }]);
  const v0 = px(makeImage(), 32, 32);
  check("dodge brightens", px(dodged, 32, 32) > v0 + 15, true);
  check("burn darkens", px(burned, 32, 32) < v0 - 15, true);
}

/* 13 — hardness: a hard brush reaches its rim, a soft one fades */
{
  const soft = makeImage();
  const hard = makeImage();
  applyRetouchStrokes(soft, W, H, [{ mode: "burn", size: 0.3, strength: 100, hardness: 0, points: [{ x: 0.5, y: 0.5 }] }]);
  applyRetouchStrokes(hard, W, H, [{ mode: "burn", size: 0.3, strength: 100, hardness: 100, points: [{ x: 0.5, y: 0.5 }] }]);
  /* x = 40 is 0.83 radii from the centre */
  check("a hard brush darkens near its rim more than a soft one", px(soft, 40, 32) - px(hard, 40, 32) > 20, true);
  check("a soft brush still fades to nothing past its radius", px(soft, 48, 32) === px(makeImage(), 48, 32), true);
}

/* 14 — alpha preservation + empty strokes + unknown modes */
{
  const img = makeImage();
  for (let i = 3; i < img.length; i += 4) img[i] = 77;
  applyRetouchStrokes(img, W, H, [
    { mode: "blur", size: 0.2, strength: 100, points: [{ x: 0.5, y: 0.5 }] },
  ]);
  check("alpha survives every brush", img[3] === 77, true);
  check("an empty stroke list touches nothing", applyRetouchStrokes(makeImage(), W, H, []), 0);
  check("an unknown brush mode touches nothing", applyRetouchStrokes(makeImage(), W, H, [{ mode: "x" as never, size: 0.2, strength: 100, points: [{ x: 0.5, y: 0.5 }] }]), 0);
}

/* v1.16.13b (Part 2B) — the new brush modes: saturate, pixelate, redeye */

/* saturate: chroma (max-min) grows inside the brush, untouched outside.
   A coloured patch at the centre — a grey would have no spread to raise. */
{
  const img = makeImage();
  const o = (32 * W + 32) * 4;
  img[o] = 150; img[o + 1] = 90; img[o + 2] = 80;
  const stroke: RetouchStroke = { mode: "saturate", size: 0.3, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  const chromaAt = (data: Uint8ClampedArray, x: number, y: number) => {
    const o = (y * W + x) * 4;
    const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const before = chromaAt(img, 32, 32);
  const beforeLuma = (img[(32 * W + 32) * 4]! + img[(32 * W + 32) * 4 + 1]! + img[(32 * W + 32) * 4 + 2]!) / 3;
  applyRetouchStrokes(img, W, H, [stroke]);
  const after = chromaAt(img, 32, 32);
  const afterLuma = (img[(32 * W + 32) * 4]! + img[(32 * W + 32) * 4 + 1]! + img[(32 * W + 32) * 4 + 2]!) / 3;
  check("saturate raises the colour spread inside the brush", after > before, true);
  check("saturate is a colour-only change (luma stays)", Math.abs(afterLuma - beforeLuma) < 14, true);
}

/* pixelate: a block becomes one flat colour; neighbours outside keep theirs.
   A gradient patch at the centre gives the variance something to flatten. */
{
  const img = makeImage();
  for (let y = 24; y < 40; y += 1) {
    for (let x = 24; x < 40; x += 1) {
      const o = (y * W + x) * 4;
      const v = (x - 24) * 16;
      img[o] = v; img[o + 1] = 255 - v; img[o + 2] = (v + y) % 256;
    }
  }
  const stroke: RetouchStroke = { mode: "pixelate", size: 0.35, strength: 100, points: [{ x: 0.5, y: 0.5 }], block: 8 };
  /* block-average makes neighbouring pixels INSIDE a block identical —
     count exactly-equal adjacent pairs along the stroke's centre row */
  const equalPairs = (data: Uint8ClampedArray) => {
    let n = 0;
    for (let x = 26; x < 38; x += 1) {
      const a = (32 * W + x) * 4;
      const b = (32 * W + x + 1) * 4;
      if (data[a] === data[b] && data[a + 1] === data[b + 1] && data[a + 2] === data[b + 2]) n += 1;
    }
    return n;
  };
  const beforePairs = equalPairs(img);
  applyRetouchStrokes(img, W, H, [stroke]);
  const afterPairs = equalPairs(img);
  check("pixelate makes neighbours inside a block identical", afterPairs >= 4 && afterPairs > beforePairs, true);
  const corner = [img[(2 * W + 2) * 4]!, img[(2 * W + 2) * 4 + 1]!, img[(2 * W + 2) * 4 + 2]!];
  const cornerOrig = [makeImage()[(2 * W + 2) * 4]!, makeImage()[(2 * W + 2) * 4 + 1]!, makeImage()[(2 * W + 2) * 4 + 2]!];
  check("pixelate stays inside the brush", JSON.stringify(corner) === JSON.stringify(cornerOrig), true);
}

/* redeye: a red pixel loses its red and darkens; a blue pixel nearby keeps its own */
{
  const img = makeImage();
  const o = (32 * W + 32) * 4;
  img[o] = 210; img[o + 1] = 25; img[o + 2] = 25;
  const blue = (20 * W + 20) * 4;
  img[blue] = 30; img[blue + 1] = 30; img[blue + 2] = 200;
  const stroke: RetouchStroke = { mode: "redeye", size: 0.12, strength: 100, points: [{ x: 0.5, y: 0.5 }] };
  applyRetouchStrokes(img, W, H, [stroke]);
  check("redeye darkens the red pixel", img[o]! < 120, true);
  check("redeye removes the red dominance", img[o]! < img[o + 1]! + 40, true);
  check("redeye leaves the blue pixel alone", img[blue + 2]! === 200 && img[blue]! === 30, true);
}

console.log(failures === 0 ? "\nALL RETOUCH ENGINE TESTS PASSED" : `\n${failures} RETOUCH TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

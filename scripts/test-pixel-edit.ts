/* V1.16.07 — the selection-actions + outline tracer suite. Run with:
 * bun scripts/test-pixel-edit.ts
 *
 * The owner's v1.16.06 feedback, pinned as gates:
 *  - the ants follow the REAL region boundary (marching-squares tracer):
 *    a rectangle traces 1 loop; two disjoint blobs trace 2; a region with
 *    a hole traces the hole too; the trace is deterministic;
 *  - the pixel-edit engine: the RLE codec round-trips a feathered mask;
 *    erase makes exactly the masked pixels transparent (feather kept);
 *    solid fill paints the region; the gradient's directions interpolate
 *    the right way; move lifts, vacates and stamps — clipping at the
 *    document edge honestly — and is deterministic. */
import { traceMaskOutline } from "../src/image-studio/selection/outline";
import { encodeRleMask, decodeRleMask, applyPixelEdit } from "../src/image-studio/engines/pixel-edit-engine";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  ${detail}` : ""}`);
}

function mask(w: number, h: number, inside: (_x: number, _y: number) => boolean, featherEdge = false): { data: Uint8Array; width: number; height: number } {
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (inside(x, y)) {
        /* a 1px feather rim on the right edge, to prove partial values trace */
        data[y * w + x] = featherEdge && x === w - 1 ? 130 : 255;
      }
    }
  }
  return { data, width: w, height: h };
}

/* ---- the outline tracer ---- */
{
  const rect = mask(20, 12, (x, y) => x >= 4 && x < 16 && y >= 3 && y < 9);
  const loops = traceMaskOutline(rect);
  const total = loops.reduce((n, l) => n + l.length, 0);
  check("a rectangle traces ONE closed loop", loops.length === 1 && total >= 4, `${loops.length} loop(s), ${total} points`);
  const xs = loops[0]!.map((p) => p.x);
  const ys = loops[0]!.map((p) => p.y);
  check("the loop hugs the region (not the canvas)", Math.min(...xs) >= 4 && Math.max(...xs) <= 16 && Math.min(...ys) >= 3 && Math.max(...ys) <= 9, `x ${Math.min(...xs)}..${Math.max(...xs)}, y ${Math.min(...ys)}..${Math.max(...ys)}`);

  const two = mask(30, 10, (x, y) => (x >= 2 && x < 10 && y >= 2 && y < 8) || (x >= 20 && x < 28 && y >= 2 && y < 8));
  check("two disjoint blobs trace TWO loops", traceMaskOutline(two).length === 2, `${traceMaskOutline(two).length} loops`);

  const ring = mask(20, 20, (x, y) => (x >= 2 && x < 18 && y >= 2 && y < 18) && !(x >= 7 && x < 13 && y >= 7 && y < 13));
  const ringLoops = traceMaskOutline(ring);
  check("a region with a hole traces the hole too", ringLoops.length === 2, `${ringLoops.length} loops`);

  const wandLike = mask(24, 16, (x, y) => (x >= 5 && x < 19 && y >= 4 && y < 12) && !(x >= 10 && x < 14 && y >= 7 && y < 10));
  const again = traceMaskOutline(wandLike);
  check("the trace is deterministic", JSON.stringify(traceMaskOutline(wandLike)) === JSON.stringify(again), "two runs identical");
  check("a feathered edge traces at half-coverage", traceMaskOutline(mask(10, 10, (x) => x >= 5, true)).length === 1, "one loop");
  check("an empty mask traces nothing", traceMaskOutline({ data: new Uint8Array(100), width: 10, height: 10 }).length === 0);
}

/* ---- the RLE codec ---- */
{
  const m = mask(50, 40, (x, y) => (x * y) % 7 === 0);
  const enc = encodeRleMask(m.data, m.width, m.height);
  const dec = decodeRleMask(enc);
  let same = dec.length === m.data.length;
  for (let i = 0; same && i < dec.length; i += 1) same = dec[i] === m.data[i];
  check("the RLE codec round-trips a noisy mask byte-for-byte", same, `${enc.rle.length} b64 chars for ${m.data.length} bytes`);
}

/* ---- the engine ---- */
function image(w: number, h: number): { data: Uint8ClampedArray; w: number; h: number } {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < data.length; p += 4) {
    data[p] = 200; data[p + 1] = 120; data[p + 2] = 60; data[p + 3] = 255;
  }
  return { data, w, h };
}

{
  /* erase: exactly the region, feather kept */
  const im = image(20, 10);
  const m = mask(20, 10, (x) => x >= 10, true);
  applyPixelEdit(im.data, im.w, im.h, { op: "erase", mask: encodeRleMask(m.data, m.width, m.height) });
  const left = im.data[4 * 4 + 3]!;
  const gone = im.data[12 * 4 + 3]!;
  const rim = im.data[19 * 4 + 3]!;
  check("erase clears the masked pixels to transparent", left === 255 && gone === 0, `left ${left}, erased ${gone}`);
  check("erase keeps a feathered rim honest", rim > 0 && rim < 255, `rim alpha ${Math.round(rim)}`);
}

{
  /* solid fill */
  const im = image(20, 10);
  const m = mask(20, 10, (x) => x < 10);
  applyPixelEdit(im.data, im.w, im.h, { op: "fill", mask: encodeRleMask(m.data, m.width, m.height), fill: { kind: "solid", color: "#3b82f6" } });
  const p = 5 * 4;
  check("solid fill paints the region", im.data[p] === 59 && im.data[p + 1] === 130 && im.data[p + 2] === 246, `rgb(${im.data[p]},${im.data[p + 1]},${im.data[p + 2]})`);
  const outside = 15 * 4;
  check("solid fill stays inside the region", im.data[outside] === 200, `outside rgb ${im.data[outside]}`);
}

{
  /* gradient directions */
  const im = image(10, 4);
  const m = mask(10, 4, () => true);
  const rle = encodeRleMask(m.data, m.width, m.height);
  applyPixelEdit(im.data, im.w, im.h, { op: "fill", mask: rle, fill: { kind: "gradient", color: "#000000", colorTo: "#ffffff", direction: "h" } });
  const leftR = im.data[0]!;
  const rightR = im.data[9 * 4]!;
  check("a horizontal gradient goes dark → light, left → right", leftR < 10 && rightR > 245, `left ${leftR}, right ${rightR}`);
  const im2 = image(10, 4);
  applyPixelEdit(im2.data, im2.w, im2.h, { op: "fill", mask: rle, fill: { kind: "gradient", color: "#000000", colorTo: "#ffffff", direction: "v" } });
  const topR = im2.data[0]!;
  const bottomR = im2.data[(3 * 10) * 4]!;
  check("a vertical gradient goes dark → light, top → bottom", topR < 10 && bottomR > 245, `top ${topR}, bottom ${bottomR}`);
}

{
  /* move: lift, vacate, stamp — and clip at the edge */
  const im = image(20, 10);
  const m = mask(20, 10, (x) => x >= 10 && x < 16 && y2(x) >= 2 && y2(x) < 8);
  function y2(_x: number) { return 0; }
  const m2 = mask(20, 10, (x, y) => x >= 10 && x < 16 && y >= 2 && y < 8);
  void m;
  applyPixelEdit(im.data, im.w, im.h, { op: "move", mask: encodeRleMask(m2.data, m2.width, m2.height), dx: 3, dy: 1 });
  const vacated = (4 * 20 + 12) * 4; /* (x 12, y 4) — inside the old region */
  const stamped = ((4 * 20) + 14) * 4; /* old (11,3) → new (14,4) */
  check("move vacates the source", im.data[vacated + 3] === 0, `alpha ${im.data[vacated + 3]}`);
  check("move stamps the contents at the offset", im.data[stamped] === 200 && im.data[stamped + 3] === 255, `rgb ${im.data[stamped]}, a ${im.data[stamped + 3]}`);
  check("move keeps the untouched pixels", im.data[(1 * 20 + 2) * 4] === 200);
  /* clip: a move that pushes part of the region off the edge loses it —
     nothing wraps around */
  const im3 = image(20, 10);
  applyPixelEdit(im3.data, im3.w, im3.h, { op: "move", mask: encodeRleMask(m2.data, m2.width, m2.height), dx: 30, dy: 0 });
  let noWrap = true;
  for (let x = 0; x < 10; x += 1) if (im3.data[(3 * 20 + x) * 4 + 3]! !== 255) noWrap = false;
  let vacatedAll = true;
  for (let x = 10; x < 16; x += 1) if (im3.data[(3 * 20 + x) * 4 + 3]! !== 0) vacatedAll = false;
  check("a move past the edge clips, never wraps", noWrap && vacatedAll, "nothing re-enters from the left; the source is vacated");
}

{
  /* determinism */
  const im = image(30, 20);
  const m = mask(30, 20, (x, y) => (x % 5) * (y % 4) < 6);
  const spec = { op: "fill" as const, mask: encodeRleMask(m.data, m.width, m.height), fill: { kind: "gradient" as const, color: "#123456", colorTo: "#654321", direction: "diag" as const } };
  const a = new Uint8ClampedArray(im.data);
  applyPixelEdit(a, 30, 20, spec);
  const b = new Uint8ClampedArray(im.data);
  applyPixelEdit(b, 30, 20, spec);
  let same = a.length === b.length;
  for (let i = 0; same && i < a.length; i += 1) same = a[i] === b[i];
  check("the engine is deterministic", same, "two runs byte-identical");
}

console.log(failures === 0 ? "\nPIXEL EDIT + OUTLINE GATES PASSED" : `\n${failures} GATE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

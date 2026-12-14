/* V1.16.05 selection engine verification — run with: bun scripts/test-selection.ts
 * The Improved Plan's §8 acceptance values, as unit tests: the four modes
 * on feathered masks with worked expected values, the feather gradient,
 * wand tolerance + contiguous behaviour, the lasso fill, the brush's soft
 * stamp, invert/all/clear, bounds, the hash stability and the honest
 * memory refusal. */
import {
  rectangleMask,
  ellipseMask,
  lassoMask,
  wandMask,
  brushStroke,
  selectAllMask,
  invertMask,
  featherMask,
  combine,
  boundsOf,
  hashMask,
  selectedPixelCount,
  selectionAllowed,
  type ActiveSelection,
  type SelectionMode,
} from "../src/image-studio/selection/engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${JSON.stringify(got)}${ok ? "" : `  want ${JSON.stringify(want)}`}`);
}

function asActive(c: { mask: Uint8Array; width: number; height: number }, source: ActiveSelection["source"] = "rectangle"): ActiveSelection {
  const bounds = boundsOf(c.mask, c.width, c.height) ?? { x: 0, y: 0, w: 0, h: 0 };
  return { data: c.mask, width: c.width, height: c.height, bounds, source, featherRadius: 0, selectedPixels: selectedPixelCount(c.mask) };
}

/* 1) the four modes on a feathered mask — the plan's worked values */
{
  const base = { mask: new Uint8Array([255, 120, 0]), width: 3, height: 1 };
  const modes: [SelectionMode, number[]][] = [
    ["replace", [0, 60, 255]],
    ["add", [255, 120, 255]],
    ["subtract", [255, 60, 0]],
    ["intersect", [0, 60, 0]],
  ];
  for (const [mode, want] of modes) {
    const r = combine(asActive(base), { mask: new Uint8Array([0, 60, 255]), width: 3, height: 1 }, mode, { source: "rectangle" });
    check(`mode ${mode} on feathered values`, Array.from(r.data), want);
  }
}

/* 2) the feather gradient: centre 255, monotone falloff to the edge */
{
  const r = rectangleMask(16, 16, { x: 2, y: 2, w: 12, h: 12 });
  if (!r.ok) { console.log("FAIL rect refused"); failures++; }
  else {
    const f = featherMask(r, 3);
    const centre = f.mask[8 * 16 + 8]!;
    check("feather keeps the centre fully selected", centre, 255);
    check("feather dims the old boundary", f.mask[2 * 16 + 8]! < 255, true);
    const f1 = featherMask(r, 1);
    check("a radius-1 feather empties 2px outside", f1.mask[0] === 0, true);
    /* monotone along a row crossing the left boundary */
    const row = Array.from({ length: 16 }, (_, x) => f.mask[8 * 16 + x]!);
    let monotone = true;
    for (let x = 1; x < 8; x += 1) if (row[x]! < row[x - 1]!) monotone = false;
    check("feather falls off monotonically inward", monotone, true);
    check("feather radius 0 returns the input", featherMask(r, 0).mask === r.mask, true);
  }
}

/* 3) rectangle + ellipse geometry */
{
  const r = rectangleMask(10, 10, { x: 2, y: 3, w: 4, h: 5 });
  check("rect bounds", r.ok ? boundsOf(r.mask, 10, 10) : r, { x: 2, y: 3, w: 4, h: 5 });
  check("rect corner outside", r.ok ? r.mask[0] : -1, 0);
  const e = ellipseMask(20, 20, { x: 5, y: 5, w: 10, h: 10 });
  check("ellipse centre selected", e.ok ? e.mask[10 * 20 + 10] : -1, 255);
  check("ellipse corner outside", e.ok ? e.mask[0] : -1, 0);
  check("ellipse bounds ≈ the rect", e.ok ? boundsOf(e.mask, 20, 20) : e, { x: 5, y: 5, w: 10, h: 10 });
}

/* 4) the lasso fills the interior and honours smoothing */
{
  const tri = lassoMask(10, 10, [{ x: 1, y: 1 }, { x: 8, y: 1 }, { x: 4, y: 8 }], 0);
  check("lasso interior selected", tri.ok ? tri.mask[4 * 10 + 4] : -1, 255);
  check("lasso outside empty", tri.ok ? tri.mask[0] : -1, 0);
  const fewer = lassoMask(10, 10, [{ x: 1, y: 1 }, { x: 8, y: 1 }], 0);
  check("lasso refuses two points honestly", fewer.ok, false);
}

/* 5) the wand: tolerance + contiguous on/off differ */
{
  const img = {
    width: 4,
    height: 4,
    data: new Uint8ClampedArray([
      /* four vertical stripes: dark (cols 0,2) and red (cols 1,3) */
      10, 10, 10, 255, 200, 0, 0, 255, 10, 10, 10, 255, 200, 0, 0, 255,
      10, 10, 10, 255, 200, 0, 0, 255, 10, 10, 10, 255, 200, 0, 0, 255,
      10, 10, 10, 255, 200, 0, 0, 255, 10, 10, 10, 255, 200, 0, 0, 255,
      10, 10, 10, 255, 200, 0, 0, 255, 10, 10, 10, 255, 200, 0, 0, 255,
    ]),
  };
  const cont = wandMask(img, { x: 0, y: 0 }, 20, true);
  check("contiguous wand takes only the connected stripe (4 px)", cont.ok ? selectedPixelCount(cont.mask) : -1, 4);
  const glob = wandMask(img, { x: 0, y: 0 }, 20, false);
  check("non-contiguous wand takes every dark pixel (8 px)", glob.ok ? selectedPixelCount(glob.mask) : -1, 8);
  const tight = wandMask(img, { x: 0, y: 0 }, 0, false);
  check("tolerance 0 takes the exact colour only (8 px)", tight.ok ? selectedPixelCount(tight.mask) : -1, 8);
  const wide = wandMask(img, { x: 0, y: 0 }, 255, true);
  check("tolerance 255 floods everything (16 px)", wide.ok ? selectedPixelCount(wide.mask) : -1, 16);
}

/* 6) the brush paints softly and removes */
{
  const target = { mask: new Uint8Array(20 * 20), width: 20, height: 20 };
  brushStroke(target, [{ x: 9.5, y: 9.5 }], 4, true);
  check("brush centre fully painted", target.mask[9 * 20 + 9], 255);
  check("brush rim is soft, not hard", target.mask[9 * 20 + 6]! > 0 && target.mask[9 * 20 + 6]! < 255, true);
  check("brush far away untouched", target.mask[0], 0);
  brushStroke(target, [{ x: 9.5, y: 9.5 }], 4, false);
  check("brush remove clears the centre", target.mask[9 * 20 + 9], 0);
}

/* 7) all / invert / clear */
{
  const all = selectAllMask(4, 3);
  check("select all covers everything", all.ok ? all.mask.every((v) => v === 255) : false, true);
  const inv = invertMask(asActive({ mask: new Uint8Array([255, 0, 128, 0]), width: 4, height: 1 }));
  check("invert flips the values", Array.from(inv.mask), [0, 255, 127, 255]);
}

/* 8) bounds + hash + budget */
{
  const r = rectangleMask(8, 8, { x: 3, y: 3, w: 2, h: 2 });
  check("bounds match the selection", r.ok ? boundsOf(r.mask, 8, 8) : r, { x: 3, y: 3, w: 2, h: 2 });
  const h1 = r.ok ? hashMask(r.mask, 8, 8) : "";
  const h2 = r.ok ? hashMask(r.mask, 8, 8) : "";
  check("the hash is stable", h1, h2);
  const h3 = r.ok ? hashMask(new Uint8Array(r.mask), 8, 8) : "";
  check("the hash is content-based", h1, h3);
  check("the budget allows 24 MP", selectionAllowed(24_000_000), true);
  check("the budget refuses beyond it", selectionAllowed(24_000_001), false);
  const big = rectangleMask(6000, 5000, { x: 0, y: 0, w: 6000, h: 5000 });
  check("an over-budget generation refuses honestly", big.ok, false);
}

/* 9) replace mode + empty next yields an honest empty selection */
{
  const r = combine(asActive({ mask: new Uint8Array(9).fill(255), width: 3, height: 1 }), { mask: new Uint8Array(9), width: 3, height: 1 }, "replace", { source: "all" });
  check("an empty replacement clears the selection", r.selectedPixels, 0);
  check("an empty selection has empty bounds", r.bounds, { x: 0, y: 0, w: 0, h: 0 });
}

/* 10) the whole path: rectangle → feather → invert → the background is targeted */
{
  const r = rectangleMask(10, 10, { x: 2, y: 2, w: 4, h: 4 });
  if (!r.ok) { console.log("FAIL path refused"); failures++; }
  else {
    const f = featherMask(r, 1);
    const inv = invertMask(asActive(f, "inverse"));
    check("invert of a feathered subject selects the background", inv.mask[0], 255);
    check("the subject centre stays unselected", inv.mask[4 * 10 + 4]!, 0);
  }
}

console.log(failures === 0 ? "\nALL SELECTION TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

/* v1.16.0 — diagnostics: what sharpening does to a soft edge profile.
 * run: bun scripts/v1160-auto-debug3.ts */
import { synth, enhance, zeroAuto, luma, ctx } from "./lib/auto-harness";
import { edgeStep } from "./lib/auto-harness";

const engine = (ctx as unknown as { FreeSeakAuto: Record<string, (..._a: unknown[]) => unknown> }).FreeSeakAuto;
const internal = (img: { data: Uint8ClampedArray; width: number; height: number }) =>
  engine.analyze(img.data, img.width, img.height) as Record<string, number>;

/** separable [1 2 1]/4 blur like the engine's blurPass */
function blurPasses(src: Float64Array, w: number, h: number, passes: number): Float64Array {
  let a = Float64Array.from(src);
  for (let p = 0; p < passes; p += 1) {
    const tmp = new Float64Array(a.length);
    const dst = new Float64Array(a.length);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 4; c += 1) {
          const l = a[(y * w + Math.max(0, x - 1)) * 4 + c]!;
          const m = a[(y * w + x) * 4 + c]!;
          const r = a[(y * w + Math.min(w - 1, x + 1)) * 4 + c]!;
          tmp[(y * w + x) * 4 + c] = (l + 2 * m + r) / 4;
        }
      }
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 4; c += 1) {
          const u = tmp[(Math.max(0, y - 1) * w + x) * 4 + c]!;
          const m = tmp[(y * w + x) * 4 + c]!;
          const d = tmp[(Math.min(h - 1, y + 1) * w + x) * 4 + c]!;
          dst[(y * w + x) * 4 + c] = (u + 2 * m + d) / 4;
        }
      }
    a = dst;
  }
  return a;
}
function soften(img: { data: Uint8ClampedArray; width: number; height: number }, passes: number) {
  const out = blurPasses(Float64Array.from(img.data), img.width, img.height, passes);
  return { data: Uint8ClampedArray.from(out.map((v) => Math.round(v))), width: img.width, height: img.height };
}
const profile = (img: { data: Uint8ClampedArray; width: number }, y: number, x0: number, x1: number) => {
  const row: string[] = [];
  for (let x = x0; x <= x1; x += 1) row.push(luma(img.data, (y * img.width + x) * 4).toFixed(1));
  return row.join(" ");
};
const maxStep = (img: { data: Uint8ClampedArray; width: number; height: number }, y: number, x0: number, x1: number) => {
  let best = 0;
  for (let x = x0; x < x1; x += 1) best = Math.max(best, Math.abs(luma(img.data, (y * img.width + x + 1) * 4) - luma(img.data, (y * img.width + x) * 4)));
  return best;
};
const clean = synth({ tex: 0 });
for (const passes of [3, 6, 10]) {
  const soft = soften(clean, passes);
  const an = internal(soft);
  const out = enhance(soft, { ...zeroAuto, sharpness: 100 }, null);
  console.log(`\n${passes} [1 2 1] passes: sigma ${an.sigma!.toFixed(2)} soft ${an.soft!.toFixed(2)} noise ${an.noise!.toFixed(2)} -> rec sharpness:`, enhance(soft, zeroAuto, null).analysis?.rec.sharpness);
  console.log("before y=80 x124..140:", profile(soft, 80, 124, 140), " maxStep", maxStep(soft, 80, 124, 138).toFixed(2));
  console.log("after  y=80 x124..140:", profile(out, 80, 124, 140), " maxStep", maxStep(out, 80, 124, 138).toFixed(2));
  console.log("edgeStep", edgeStep(soft).toFixed(2), "->", edgeStep(out).toFixed(2));
}

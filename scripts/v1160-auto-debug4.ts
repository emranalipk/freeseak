/* v1.16.0 — diagnostics: colour noise reduction on a chroma-speckle image.
 * run: bun scripts/v1160-auto-debug4.ts */
import { synth, enhance, ctx } from "./lib/auto-harness";

const engine = (ctx as unknown as { FreeSeakAuto: Record<string, (..._a: unknown[]) => unknown> }).FreeSeakAuto;
const cn = synth({ tex: 0, chromaNoise: 16 });
const r1 = (v: number) => Math.round(v * 100) / 100;
const region = (img: { data: Uint8ClampedArray; width: number; height: number }, x0: number, y0: number, x1: number, y1: number) => {
  const mean = [0, 0, 0];
  let n = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) for (let c = 0; c < 3; c += 1) mean[c] += img.data[(y * img.width + x) * 4 + c]!;
  n = (x1 - x0) * (y1 - y0);
  let chroma = 0;
  let lumaVar = 0;
  let lm = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
    const m = (img.data[(y * img.width + x) * 4]! + img.data[(y * img.width + x) * 4 + 1]! + img.data[(y * img.width + x) * 4 + 2]!) / 3;
    for (let c = 0; c < 3; c += 1) chroma += (img.data[(y * img.width + x) * 4 + c]! - m) ** 2;
    lumaVar += m * m;
    lm += m;
  }
  return { mean: mean.map((v) => r1(v / n)), chromaStd: r1(Math.sqrt(chroma / n)), lumaStd: r1(Math.sqrt(lumaVar / n - (lm / n) ** 2)) };
};
console.log("before card:", JSON.stringify(region(cn, 135, 65, 165, 105)));
for (const s of [50, 100]) {
  const out = enhance(cn, null, { colorNoise: s });
  console.log("after colorNoise", s, ":", JSON.stringify(region(out, 135, 65, 165, 105)));
}
// the engine's own blurCopy, through a texture call (1 pass): compare blur strength
const W = cn.width;
const H = cn.height;
const flat = new Uint8ClampedArray(W * H * 4);
flat.fill(128);
const copy = new Uint8ClampedArray(flat);
for (let i = 0; i < copy.length; i += 4) copy[i] = i % 8 === 0 ? 255 : 0;
// direct: colorNoise via a job with only that option is already measured above; print 3 output pixels
const out = enhance(cn, null, { colorNoise: 100 });
let same = 0;
for (let i = 0; i < out.data.length; i += 1) if (out.data[i] !== cn.data[i]) same += 1;
console.log("bytes changed:", same, "of", out.data.length);
void engine;

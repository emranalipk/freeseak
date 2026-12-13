/* v1.16.0 — diagnostics for the auto engine: prints the engine's own
 * analysis numbers for the synthetic scenes. Not a test.
 * run: bun scripts/v1160-auto-debug2.ts */
import { ctx, synth, analyse, enhance, zeroAuto, grainStd, edgeStep, stats } from "./lib/auto-harness";

const engine = (ctx as unknown as { FreeSeakAuto: Record<string, (..._a: unknown[]) => unknown> }).FreeSeakAuto;
const internal = (img: { data: Uint8ClampedArray; width: number; height: number }) =>
  engine.analyze(img.data, img.width, img.height) as Record<string, number>;
const r = (v: number) => Math.round(v * 1000) / 1000;
const show = (label: string, o: Record<string, unknown>) => {
  const an = internal(synth(o));
  const pub = analyse(synth(o));
  const keys = Object.keys(an).filter((k) => typeof an[k] === "number");
  console.log(label, "| internal:", keys.map((k) => `${k}=${r(an[k] as number)}`).join(" "));
  console.log("   public rec:", JSON.stringify(pub.rec), "wb", JSON.stringify(pub.wb));
};

show("plain", {});
show("neutral", { neutral: true });
show("neutral+cast .8/.95/1.2", { neutral: true, cast: [0.8, 0.95, 1.2] });
show("cast .8/.95/1.2", { cast: [0.8, 0.95, 1.2] });
show("ev -0.45", { ev: -0.45 });
show("ev -0.9", { ev: -0.9 });
show("ev -1.3", { ev: -1.3 });
show("ev 0.7 cast haze noise", { ev: 0.7, cast: [0.92, 1, 1.08], haze: 0.15, noise: 5 });
show("noise 16", { noise: 16 });
show("flat 128", { flat: 128 });

// a soft copy (3-pass 3x3 box blur) of the untextured scene, as the suite builds it
const blur3 = (img: { data: Uint8ClampedArray; width: number; height: number }, passes: number) => {
  let src = Float64Array.from(img.data);
  const w = img.width;
  const h = img.height;
  for (let p = 0; p < passes; p += 1) {
    const tmp = new Float64Array(src.length);
    const dst = new Float64Array(src.length);
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 4; c += 1) {
          let s = 0;
          for (let k = -1; k <= 1; k += 1) s += src[((y * w + Math.min(w - 1, Math.max(0, x + k))) * 4 + c)];
          tmp[(y * w + x) * 4 + c] = s / 3;
        }
      }
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 4; c += 1) {
          let s = 0;
          for (let k = -1; k <= 1; k += 1) s += tmp[((Math.min(h - 1, Math.max(0, y + k)) * w + x) * 4 + c)];
          dst[(y * w + x) * 4 + c] = s / 3;
        }
      }
    src = dst;
  }
  return { data: Uint8ClampedArray.from(src.map((v) => Math.round(v))), width: w, height: h };
};
const clean = synth({ tex: 0 });
const soft3 = blur3(clean, 3);
const soft6 = blur3(clean, 6);
const soft12 = blur3(clean, 12);
for (const [label, img] of [["sharp", clean], ["blur3", soft3], ["blur6", soft6], ["blur12", soft12]] as const) {
  const an = internal(img);
  console.log(label, "edgeStep", r(edgeStep(img)), "internal:", Object.keys(an).filter((k) => typeof an[k] === "number").map((k) => `${k}=${r(an[k] as number)}`).join(" "));
  const out = enhance(img, { ...zeroAuto, sharpness: 100 }, null);
  console.log("   sharpness 100 -> edgeStep", r(edgeStep(out)), "analysis.soft", r((out.analysis as unknown as Record<string, number> | null)?.soft ?? -1));
  const s0 = stats(img);
  const s1 = stats(out);
  console.log("   std", r(s0.std), "->", r(s1.std));
}
// grain check
const noisy = synth({ noise: 16, tex: 0 });
console.log("noise16 grain", r(grainStd(noisy, 135, 65, 165, 105)), "chroma-ish std", r(stats(noisy).std));
for (const cn of [0, 50, 100]) {
  const out = enhance(noisy, { ...zeroAuto, denoise: 0 }, { colorNoise: cn });
  console.log("colorNoise", cn, "-> grain", r(grainStd(out, 135, 65, 165, 105)), "card mean", r(stats({ ...out }).mean));
}


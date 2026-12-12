/* v1.15.01 (wave V1.16) — the tone engine verification
 * run with: bun scripts/test-tone-engine.ts
 * Covers: levels LUT endpoints and gamma, monotone-cubic curve LUTs
 * (monotonicity, endpoint coverage, identity), master+channel
 * composition, applyTone pixel behaviour (and alpha preservation),
 * the histogram, and the auto-levels suggestion. */
import {
  applyTone,
  autoLevelsFromHistogram,
  buildCurveLut,
  buildLevelsLut,
  buildToneChannelLuts,
  computeHistogram,
  DEFAULT_TONE_SETTINGS,
  histogramMean,
  type CurvePoint,
  type ToneSettings,
} from "../src/lib/tone-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* 1 — levels LUT */
const lut = buildLevelsLut({ inBlack: 0, inGamma: 1, inWhite: 255, outBlack: 0, outWhite: 255 });
check("identity levels LUT maps 0→0, 255→255", [lut[0], lut[255]], [0, 255]);
const crushed = buildLevelsLut({ inBlack: 64, inGamma: 1, inWhite: 192, outBlack: 0, outWhite: 255 });
check("levels maps the black point to 0", crushed[64], 0);
check("levels maps the white point to 255", crushed[192], 255);
check("below the black point stays 0", crushed[0], 0);
check("above the white point stays 255", crushed[255], 255);
const gamma = buildLevelsLut({ inBlack: 0, inGamma: 2, inWhite: 255, outBlack: 0, outWhite: 255 });
check("gamma 2 lifts the midpoint above 128", gamma[128]! > 128, true);

/* 2 — curve LUTs: monotonicity + identity + sparse points */
const identity = buildCurveLut([]);
check("empty curve = identity", [identity[0], identity[128], identity[255]], [0, 128, 255]);
const sCurve: CurvePoint[] = [
  { x: 0.25, y: 0.2 },
  { x: 0.75, y: 0.8 },
];
const sc = buildCurveLut(sCurve);
let monotone = true;
for (let v = 1; v < 256; v += 1) {
  if (sc[v]! < sc[v - 1]!) monotone = false;
}
check("the S-curve LUT is non-decreasing (no inversion)", monotone, true);
check("sparse curve extends flat to the frame edges (editor semantics)", [sc[0], sc[255]], [51, 204]);
check("S-curve darkens shadows below the diagonal", sc[64]! < 64, true);
check("S-curve brightens highlights above the diagonal", sc[192]! > 192, true);
const single = buildCurveLut([{ x: 0.5, y: 0.5 }]);
check("a single point flattens the whole curve to that output", single[0] === 128 && single[255] === 128, true);
const steep = buildCurveLut([
  { x: 0, y: 0 },
  { x: 0.1, y: 0.9 },
  { x: 1, y: 1 },
]);
check("a steep curve never inverts (monotone tangents)", ((): boolean => {
  for (let v = 1; v < 256; v += 1) if (steep[v]! < steep[v - 1]!) return false;
  return true;
})(), true);

/* 3 — composition: master then channel */
const composed = buildToneChannelLuts({
  mode: "curve",
  levels: DEFAULT_TONE_SETTINGS.levels,
  curve: {
    master: [{ x: 0.5, y: 0.25 }],
    r: [{ x: 0.5, y: 0.5 }],
    g: [],
    b: [],
  },
});
const masterOnly = buildCurveLut([{ x: 0.5, y: 0.25 }]);
const chanFlat = buildCurveLut([{ x: 0.5, y: 0.5 }]);
check("composition applies master before channel", composed[0][128], chanFlat[masterOnly[128]!]);

/* 4 — applyTone on pixels: value, alpha, alpha preservation, skip */
function makePixels(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(4 * 2 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 100;
    data[i + 1] = 100;
    data[i + 2] = 100;
    data[i + 3] = (i % 8 === 0) ? 255 : 128;
  }
  return data;
}
const neutral: ToneSettings = { ...DEFAULT_TONE_SETTINGS, curve: { master: [], r: [], g: [], b: [] } };
const untouched = makePixels();
check("neutral settings change nothing", applyTone(untouched, 2, 2, neutral), false);
const bright = makePixels();
const changed = applyTone(bright, 2, 2, { mode: "levels", levels: { inBlack: 0, inGamma: 1, inWhite: 200, outBlack: 0, outWhite: 255 }, curve: { master: [], r: [], g: [], b: [] } });
check("levels brighten 100 → 128 (100/200*255)", changed && bright[0] === 128, true);
check("alpha is preserved by the tone pass", bright[3] === 255 && bright[7] === 128, true);

/* 5 — histogram */
const histPixels = new Uint8ClampedArray([10, 10, 10, 255, 200, 200, 200, 255]);
const hist = computeHistogram(histPixels, 2, 1);
check("histogram counts land on the right bins", [hist.l[10], hist.l[200]], [1, 1]);
check("histogram total = pixel count", hist.total, 2);
check("histogram mean reflects dark+light", Math.round(histogramMean(hist.l, hist.total)), 105);

/* 6 — auto levels suggestion */
const bimodal = new Uint8ClampedArray(1000 * 4);
for (let i = 0; i < bimodal.length; i += 4) {
  const bright = i % 10 === 0;
  const v = bright ? 230 : 25;
  bimodal[i] = v;
  bimodal[i + 1] = v;
  bimodal[i + 2] = v;
  bimodal[i + 3] = 255;
}
const darkHist = computeHistogram(bimodal, 1000, 1);
const auto = autoLevelsFromHistogram(darkHist);
check("auto-levels picks a black point near the dark mass", auto.inBlack <= 40, true);
check("auto-levels picks a white point near the bright mass", auto.inWhite >= 200, true);
const flat = new Uint8ClampedArray(1000 * 4);
for (let i = 0; i < flat.length; i += 4) {
  flat[i] = 20;
  flat[i + 1] = 20;
  flat[i + 2] = 20;
  flat[i + 3] = 255;
}
const flatAuto = autoLevelsFromHistogram(computeHistogram(flat, 1000, 1));
check("a flat image never gets a degenerate 0-span range", flatAuto.inWhite - flatAuto.inBlack >= 16, true);

console.log(failures === 0 ? "\nALL TONE ENGINE TESTS PASSED" : `\n${failures} TONE TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

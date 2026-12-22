/* v1.16.0 — the smart auto engine's own suite
 * run with: bun scripts/test-auto-engine.ts
 *
 * Loads the REAL /enhance-worker.js and /enhance-auto.js in a vm sandbox
 * (a fake `self` that collects postMessage) and drives them the way the
 * studio's EnhanceClient does. Covers: neutral settings are a byte-exact
 * pass-through, every auto effect is a 0 - 100 strength (half is half),
 * the analysis finds dark / blue-cast / hazy / noisy pictures and
 * recommends a fix, the tone curve never folds back, looks, each advanced
 * option moves the picture in its own direction, and stacking everything
 * is deterministic. */

import {
  type Img,
  AUTO_KEYS,
  H,
  LEGACY,
  W,
  analyse,
  cardLinear,
  chroma,
  ctx,
  edgeStep,
  enhance,
  grainStd,
  luma,
  sameBytes,
  send,
  stats,
  synth,
  zeroAuto,
} from "./lib/auto-harness";

let failures = 0;
let passes = 0;
function test<T>(label: string, got: T, ok: (_v: T) => boolean, show: (_v: T) => unknown = (v) => String(v)) {
  const pass = ok(got);
  if (pass) passes++;
  else failures++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}${pass ? "" : `  got ${String(show(got))}`}`);
}
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const between = (v: number, lo: number, hi: number) => v >= lo && v <= hi;
const r1 = (v: number) => Math.round(v * 10) / 10;
const list = (v: number[]) => JSON.stringify(v.map(r1));

/* 1 — neutral settings change nothing */
{
  const img = synth();
  const out = enhance(img, { ...zeroAuto }, {});
  test("neutral auto + advanced is a byte-exact pass-through", sameBytes(out.data, img.data), () => true);
  test("a neutral job reports no analysis", out.analysis, (v) => v === null);
  const out2 = enhance(img, null, null);
  test("no auto block at all is a byte-exact pass-through", sameBytes(out2.data, img.data), () => true);
  const onlyAuto = enhance(img, { ...zeroAuto, look: { style: "none", amount: 100 } }, null);
  test("the 'none' look at full amount changes nothing", sameBytes(onlyAuto.data, img.data), () => true);
  const empty = enhance(img, {}, {});
  test("empty auto and advanced blocks change nothing", sameBytes(empty.data, img.data), () => true);
  const junk = enhance(img, { ...zeroAuto, light: 1e9, contrast: -50, color: "x", denoise: null }, { exposure: "oops", whites: 1e9, contrast: NaN, colorMix: { reds: { sat: "n" } } });
  test("out-of-range or non-numeric settings are clamped, never NaN", Array.from(junk.data).every((v) => v >= 0 && v <= 255) && junk.data.some((v, i) => i % 4 === 3 && v === 255), () => true);
}

/* 2 — the analysis message */
{
  const a = analyse(synth());
  test("the analysis carries every auto effect as an integer 0 - 100", AUTO_KEYS.every((k) => Number.isInteger(a.rec[k]) && between(a.rec[k]!, 0, 100)), (v) => v, (_v) => JSON.stringify(a.rec));
  test("the analysis names the seven effects and only those", Object.keys(a.rec).sort(), (v) => JSON.stringify(v) === JSON.stringify([...AUTO_KEYS].sort()));
  const msgs = send({ type: "analyze", image: synth() });
  test("the analyze message returns metrics beside the analysis", msgs.type === "analyzed" && !!msgs.metrics && typeof (msgs.metrics as { meanLum: number }).meanLum === "number", () => true);
  test("the analysis carries no functions or buffers", JSON.stringify(a).length < 600 && !JSON.stringify(a).includes("data"), () => true);
}

/* 3 — dark picture: found and lifted, strength in stops */
{
  const dark = synth({ ev: 2.3 });
  const a = analyse(dark);
  const before = stats(dark);
  test("a dark picture is measured dark", before.mean, (v) => v < 60, (v) => r1(v));
  test("a dark picture is recommended a light lift", a.rec.light!, (v) => v >= 50, () => true);
  const l0 = cardLinear(dark);
  const l50 = cardLinear(enhance(dark, { ...zeroAuto, light: 50 }));
  const l100 = cardLinear(enhance(dark, { ...zeroAuto, light: 100 }));
  test("light 100 lifts the card by at least a stop", l100 / l0, (v) => v > 2, (v) => r1(v));
  test("light 50 is exactly half the stops of light 100", Math.log2(l50 / l0) / Math.log2(l100 / l0), (v) => between(v, 0.45, 0.55), r1);
  test("the lift keeps its shape: no pure white appears", stats(enhance(dark, { ...zeroAuto, light: 100 })).p995, (v) => v < 255, (v) => r1(v));
  test("the recommended strength brings the median into a normal range", stats(enhance(dark, { ...zeroAuto, light: a.rec.light! })).p50, (v) => between(v, 80, 190), r1);
}

/* 4 — bright picture */
{
  const bright = synth({ ev: -1.0 });
  const a = analyse(bright);
  test("a bright picture is recommended recovery", a.rec.light!, (v) => v > 10, (v) => `${String(v)} (ev ${r1(a.ev)}, mean ${r1(stats(bright).mean)})`);
  test("the recommended light lowers a bright picture's mean", stats(enhance(bright, { ...zeroAuto, light: a.rec.light! })).mean, (v) => v < stats(bright).mean - 6, r1);
}

/* 5 — colour cast */
{
  const cast = synth({ neutral: true, cast: [0.8, 0.95, 1.2] });
  const a = analyse(cast);
  test("a blue cast is measured as less blue in the white balance", a.wb[2]! - a.wb[0], (v) => v < 0, (_v) => list(a.wb));
  test("a cast on a scene with neutral surfaces gets a colour recommendation", a.rec.color!, (v) => v > 20, () => true);
  const spread = (img: Img) => {
    const c = stats(img).channels;
    return Math.max(...c) - Math.min(...c);
  };
  const s0 = spread(cast);
  const s50 = spread(enhance(cast, { ...zeroAuto, color: 50 }));
  const s100 = spread(enhance(cast, { ...zeroAuto, color: 100 }));
  test("colour 100 closes most of the cast", s100, (v) => v < s0 * 0.5, (v) => `${r1(v)} from ${r1(s0)}`);
  test("colour 50 closes about half of what 100 closes", (s0 - s50) / (s0 - s100), (v) => between(v, 0.35, 0.65), r1);
  /* the same cast on the colour palette (few neutral surfaces): the fix
     stays small so a warm scene is never turned grey */
  const photo = analyse(synth({ cast: [0.8, 0.95, 1.2] }));
  test("a cast look-alike on a scene without neutral surfaces gets only a small colour fix", photo.rec.color!, (v) => v <= 40, () => true);
}

/* 6 — a picture that needs nothing */
{
  const plain = analyse(synth());
  test("a well-exposed picture gets a small or no light fix", plain.rec.light!, (v) => v <= 30, () => true);
  test("a clear picture gets no dehaze", plain.rec.dehaze!, (v) => v === 0, () => true);
  test("a clean picture gets little or no denoise", plain.rec.denoise!, (v) => v <= 15, () => true);
  const grey = analyse(synth({ neutral: true }));
  test("a picture without a cast gets no colour fix", grey.rec.color!, (v) => v === 0, (v) => `${String(v)} wb ${list(grey.wb)}`);
  test("a blue sky over a warm ground does not pull the white balance far", Math.max(...plain.wb.map((g) => Math.abs(g - 1))), (v) => v < 0.2 && plain.rec.color! <= 40, (v) => `${r1(v)} colour ${plain.rec.color}`);
}

/* 7 — haze */
{
  const hazy = synth({ haze: 0.5 });
  const a = analyse(hazy);
  test("a hazy picture is recommended dehaze", a.rec.dehaze!, (v) => v >= 20, () => true);
  const b = stats(hazy);
  const out = stats(enhance(hazy, { ...zeroAuto, dehaze: 100 }));
  test("dehaze brings the blacks down", out.p005, (v) => v < b.p005 - 15, (v) => `${r1(v)} from ${r1(b.p005)}`);
  test("dehaze widens the range", (out.p995 - out.p005) / (b.p995 - b.p005), (v) => v > 1.3, r1);
}

/* 8 — noise */
{
  const noisy = synth({ noise: 14 });
  const a = analyse(noisy);
  test("a noisy picture is recommended denoise", a.rec.denoise!, (v) => v > 20, () => true);
  const g0 = grainStd(noisy, 132, 62, 169, 109);
  const g1 = grainStd(enhance(noisy, { ...zeroAuto, denoise: 100 }), 132, 62, 169, 109);
  test("denoise 100 takes most of the grain out", g1 / g0, (v) => v < 0.5, r1);
  test("denoise 50 keeps about twice the grain of 100", grainStd(enhance(noisy, { ...zeroAuto, denoise: 50 }), 132, 62, 169, 109) / g0, (v) => between(v, 0.25, 0.85), r1);
}

/* 9 — sharpness, contrast, vibrance */
{
  const soft = synth({ tex: 0 });
  /* soften with ten passes of a 3x3 box blur (edge sigma about 2.6 px) */
  const src = new Uint8ClampedArray(soft.data);
  for (let pass = 0; pass < 10; pass += 1) {
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        for (let c = 0; c < 3; c += 1) {
          let s = 0;
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              s += src[(Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))) * 4 + c]!;
            }
          }
          soft.data[(y * W + x) * 4 + c] = s / 9;
        }
      }
    }
    src.set(soft.data);
  }
  const softStep = edgeStep(soft);
  const a = analyse(soft);
  test("a soft picture is recommended sharpening", a.rec.sharpness!, (v) => v >= 50, (v) => `${String(v)} (blur ${r1(a.noise)})`);
  test("sharpness 100 steepens a soft edge", edgeStep(enhance(soft, { ...zeroAuto, sharpness: 100 })), (v) => v > softStep * 1.1, (v) => `${r1(v)} from ${r1(softStep)}`);
  test("sharpness 0 changes nothing", sameBytes(enhance(soft, { ...zeroAuto, sharpness: 0 }).data, soft.data), () => true);
  const flat = stats(enhance(synth(), { ...zeroAuto, contrast: 100 }));
  const base = stats(synth());
  test("contrast 100 widens the range", (flat.p995 - flat.p005) / (base.p995 - base.p005), (v) => v > 1.1, r1);
  const dull = synth();
  for (let p = 0; p < dull.data.length; p += 4) {
    for (let c = 0; c < 3; c += 1) dull.data[p + c] = 112 + (dull.data[p + c]! - 128) * 0.4;
  }
  const vib = stats(enhance(dull, { ...zeroAuto, vibrance: 100 })).sat / stats(dull).sat;
  test("vibrance 100 deepens muted colours", vib, (v) => v > 1.15, r1);
  test("vibrance 0 changes nothing", sameBytes(enhance(dull, { ...zeroAuto, vibrance: 0 }).data, dull.data), () => true);
}

/* 10 — looks */
{
  const img = synth();
  const st = (o: Record<string, unknown>) => stats(enhance(img, { ...zeroAuto, ...o }));
  test("the mono look at 100 makes a greyscale picture", chroma(enhance(img, { ...zeroAuto, look: { style: "mono", amount: 100 } })), (v) => v < 1, r1);
  test("the vivid look raises saturation", st({ look: { style: "vivid", amount: 100 } }).sat / stats(img).sat, (v) => v > 1.15, r1);
  const b = stats(img).channels;
  test("the warm look warms the picture", st({ look: { style: "warm", amount: 100 } }).channels, (c) => c[0] - c[2] > b[0] - b[2] + 5, list);
  test("the cool look cools the picture", st({ look: { style: "cool", amount: 100 } }).channels, (c) => c[2] - c[0] > b[2] - b[0] + 5, list);
  test("the dramatic look adds contrast", st({ look: { style: "dramatic", amount: 100 } }).std / stats(img).std, (v) => v > 1.15, r1);
  test("the vintage look lifts the blacks", st({ look: { style: "vintage", amount: 100 } }).p005, (v) => v > stats(img).p005 + 8, r1);
  test("a look at amount 0 changes nothing", sameBytes(enhance(img, { ...zeroAuto, look: { style: "vivid", amount: 0 } }).data, img.data), () => true);
  test("an unknown look is ignored", sameBytes(enhance(img, { ...zeroAuto, look: { style: "sepia", amount: 100 } }).data, img.data), () => true);
}

/* 10 — the advanced set: every option moves the picture its own way */
{
  const img = synth();
  const base = stats(img);
  const run = (patch: Record<string, unknown>) => stats(enhance(img, null, patch));
  const gGap = (c: [number, number, number]) => c[1] - (c[0] + c[2]) / 2;
  test("exposure +50 brightens", run({ exposure: 50 }).mean, (v) => v > base.mean + 15, r1);
  test("exposure -50 darkens", run({ exposure: -50 }).mean, (v) => v < base.mean - 15, r1);
  test("contrast +50 adds contrast", run({ contrast: 50 }).std / base.std, (v) => v > 1.15, r1);
  test("contrast -50 flattens", run({ contrast: -50 }).std / base.std, (v) => v < 0.9, r1);
  test("highlights -50 pulls the bright pixels down", run({ highlights: -50 }).p995, (v) => v < base.p995 - 8, r1);
  test("highlights +50 lifts the bright pixels", run({ highlights: 50 }).p995, (v) => v > base.p995 + 1, r1);
  test("shadows +50 opens the shadows", run({ shadows: 50 }).p05, (v) => v > base.p05 + 3, r1);
  test("shadows -50 deepens the shadows", run({ shadows: -50 }).p05, (v) => v < base.p05 - 6, r1);
  test("whites +50 brightens the whites", run({ whites: 50 }).p995, (v) => v > base.p995, r1);
  test("whites -50 darkens the whites", run({ whites: -50 }).p995, (v) => v < base.p995 - 10, r1);
  test("blacks +50 deepens the blacks", run({ blacks: 50 }).p005, (v) => v < base.p005, r1);
  const warm = run({ temperature: 50 }).channels;
  const cool = run({ temperature: -50 }).channels;
  test("temperature +50 warms", warm[0] - warm[2], (v) => v > base.channels[0] - base.channels[2] + 8, r1);
  test("temperature -50 cools", cool[2] - cool[0], (v) => v > base.channels[2] - base.channels[0] + 8, r1);
  test("tint +50 goes magenta", gGap(run({ tint: 50 }).channels), (v) => v < gGap(base.channels) - 4, r1);
  test("tint -50 goes green", gGap(run({ tint: -50 }).channels), (v) => v > gGap(base.channels) + 4, r1);
  test("vibrance +60 deepens colour", run({ vibrance: 60 }).sat / base.sat, (v) => v > 1.08, r1);
  test("saturation -100 is greyscale", chroma(enhance(img, null, { saturation: -100 })), (v) => v < 1, r1);
  test("saturation +60 deepens colour", run({ saturation: 60 }).sat / base.sat, (v) => v > 1.15, r1);
  const red = enhance(img, null, { hue: 60 });
  let greenGain = 0;
  for (let y = 25; y < 45; y += 1) for (let x = 25; x < 45; x += 1) greenGain += red.data[(y * W + x) * 4 + 1]! - img.data[(y * W + x) * 4 + 1]!;
  test("hue +60 turns red toward yellow/green", greenGain, (v) => v > 1000, r1);
  const hazy = synth({ haze: 0.5 });
  const hb = stats(hazy);
  test("dehaze +50 deepens a hazy picture", stats(enhance(hazy, null, { dehaze: 50 })).p005, (v) => v < hb.p005 - 8, r1);
  test("dehaze -50 lifts the blacks", run({ dehaze: -50 }).p005, (v) => v > base.p005 + 3, r1);
  const sharpStep = edgeStep(enhance(synth({ tex: 0 }), null, { sharpenAmount: 100 }));
  test("sharpening steepens an edge", sharpStep / edgeStep(synth({ tex: 0 })), (v) => v > 1.1, r1);
  test("clarity +60 raises contrast", run({ clarity: 60 }).std / base.std, (v) => v > 1.03, r1);
  test("texture +60 keeps the mean", run({ texture: 60 }).mean, (v) => near(v, base.mean, 2), r1);
  const cn = synth({ tex: 0, chromaNoise: 16 });
  const cnOut = enhance(cn, null, { colorNoise: 100 });
  let chromaSq = 0;
  let chromaSq0 = 0;
  /* measured on the flat grey card only: coloured areas keep their colour */
  for (let y = 64; y < 106; y += 1) {
    for (let x = 134; x < 166; x += 1) {
      const p = (y * W + x) * 4;
      const m0 = (cn.data[p]! + cn.data[p + 1]! + cn.data[p + 2]!) / 3;
      const m1 = (cnOut.data[p]! + cnOut.data[p + 1]! + cnOut.data[p + 2]!) / 3;
      for (let c = 0; c < 3; c += 1) {
        chromaSq0 += (cn.data[p + c]! - m0) ** 2;
        chromaSq += (cnOut.data[p + c]! - m1) ** 2;
      }
    }
  }
  test("colour noise reduction removes colour speckle", chromaSq / chromaSq0, (v) => v < 0.15, r1);
  test("colour noise reduction keeps the brightness grain", grainStd(cnOut, 132, 62, 169, 109) / grainStd(cn, 132, 62, 169, 109), (v) => v > 0.6, r1);
  const flatFrame = synth({ flat: 150 });
  const vig = enhance(flatFrame, null, { vignette: -60 });
  const lumaAt = (f: Img, x: number, y: number) => luma(f.data, (y * f.width + x) * 4);
  test("a negative vignette darkens the corners more than the centre", lumaAt(vig, 2, 2) - lumaAt(vig, 96, 64), (v) => v < -15, r1);
  const grained = enhance(flatFrame, null, { grain: 40 });
  test("grain adds grain", grainStd(grained, 60, 40, 130, 90) / grainStd(flatFrame, 60, 40, 130, 90), (v) => v > 1.5, r1);
  const split = stats(enhance(img, null, { splitHighlightsHue: 60, splitHighlightsSat: 100 }));
  test("split toning tints the highlights", split.channels, (c) => Math.abs(c[0] - c[2] - (base.channels[0] - base.channels[2])) > 2, list);
  const redGrey = enhance(img, null, { colorMix: { reds: { hue: 0, sat: -100, lum: 0 } } });
  let redSpread = 0;
  let redSpread0 = 0;
  for (let y = 25; y < 45; y += 1) {
    for (let x = 25; x < 45; x += 1) {
      const p = (y * W + x) * 4;
      redSpread += redGrey.data[p]! - redGrey.data[p + 1]!;
      redSpread0 += img.data[p]! - img.data[p + 1]!;
    }
  }
  test("colour mix can take the reds' saturation out", redSpread / redSpread0, (v) => v < 0.5, r1);
  const bw = enhance(img, null, { monoAmount: 100 });
  test("mono 100 is greyscale", chroma(bw), (v) => v < 1, r1);
  const sepia = stats(enhance(img, null, { monoAmount: 100, monoTintHue: 40, monoTintSat: 100 })).channels;
  test("a mono tint warms the greyscale", sepia[0] - sepia[2], (v) => v > 8, r1);
  const bwRed = enhance(img, null, { monoAmount: 100, monoMix: { reds: 50 } });
  let greySum = 0;
  for (let y = 25; y < 45; y += 1) for (let x = 25; x < 45; x += 1) greySum += luma(bwRed.data, (y * W + x) * 4) - luma(bw.data, (y * W + x) * 4);
  test("the black-and-white mix lightens the reds", greySum, (v) => v > 200, r1);
  test("a mono mix alone is not mistaken for 'nothing to do'", chroma(enhance(img, null, { monoAmount: 100, monoMix: { reds: 50 } })), (v) => v < 1, r1);
}

/* 11 — upscaling and its limit */
{
  const up = enhance(synth(), null, null, { ...LEGACY, scale: 2 });
  test("upscaling 2× doubles the dimensions", [up.width, up.height], (v) => JSON.stringify(v) === JSON.stringify([W * 2, H * 2]));
  const big = new Uint8ClampedArray(2600 * 2600 * 4);
  big.fill(128);
  const refused = send({ type: "enhance", image: { data: big, width: 2600, height: 2600 }, settings: { ...LEGACY, scale: 4 } });
  test("a 4× upscale past 25 megapixels is refused", refused.type === "error" && /25 megapixels/i.test(refused.message ?? ""), (v) => v, (_v) => String(refused.type));
}

/* 12 — the tone curve never folds back */
{
  const Auto = ctx as unknown as { FreeSeakAuto: { analyze: (_d: Uint8ClampedArray, _w: number, _h: number) => unknown; buildToneLut: (_an: unknown, _l: number, _c: number, _adv: Record<string, number>) => Uint8ClampedArray } };
  const an = Auto.FreeSeakAuto.analyze(synth({ ev: 1.4 }).data, W, H);
  const values = [-100, -50, 0, 50, 100];
  let firstBad: string | null = null;
  let steps = 0;
  outer: for (const l of [0, 0.5, 1]) {
    for (const c of [0, 0.5, 1]) {
      for (const exposure of values) {
        for (const highlights of values) {
          for (const shadows of values) {
            for (const whites of values) {
              for (const blacks of values) {
                const adv = { exposure, highlights, shadows, whites, blacks, contrast: 0 };
                const lut = Auto.FreeSeakAuto.buildToneLut(an, l, c, adv);
                steps += 1;
                for (let v = 1; v < 256; v += 1) {
                  if (lut[v]! < lut[v - 1]!) {
                    firstBad = `${JSON.stringify({ l, c, ...adv })} at ${v}: ${lut[v - 1]} -> ${lut[v]}`;
                    break outer;
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  test(`the tone curve is monotone for ${steps} combinations`, firstBad, (v) => v === null);
  const zero = Auto.FreeSeakAuto.buildToneLut(an, 0, 0, {});
  test("with nothing set the tone curve is the identity", [zero[0], zero[128], zero[255]], (v) => JSON.stringify(v) === JSON.stringify([0, 128, 255]));
}

/* 13 — stacking and determinism */
{
  const img = synth({ ev: 0.7, cast: [0.92, 1, 1.08], haze: 0.15, noise: 5 });
  const a = analyse(img);
  const auto = { ...zeroAuto, light: a.rec.light, contrast: a.rec.contrast, color: a.rec.color, dehaze: a.rec.dehaze, denoise: a.rec.denoise, sharpness: a.rec.sharpness, look: { style: "warm", amount: 40 } };
  const advanced = { exposure: 10, contrast: 8, highlights: -20, shadows: 15, temperature: 6, vibrance: 12, clarity: 10, sharpenAmount: 20 };
  const out1 = enhance(img, auto, advanced);
  const out2 = enhance(img, auto, advanced);
  test("auto + look + advanced stack and run to the end", [out1.width, out1.height], (v) => JSON.stringify(v) === JSON.stringify([W, H]));
  test("the full stack is deterministic", sameBytes(out1.data, out2.data), () => true);
  const sb = stats(img);
  const so = stats(out1);
  /* a veiled, dark photo: the recommended stack deepens the blacks and
     brings the median into a normal range; the mean alone is no measure */
  test("the recommended stack deepens the lifted blacks", so.p005, (v) => v < sb.p005 - 10, (v) => `${r1(v)} from ${r1(sb.p005)}`);
  test("the recommended stack widens the range", (so.p995 - so.p005) / (sb.p995 - sb.p005), (v) => v > 1.1, r1);
  test("the recommended stack leaves a normal median", so.p50, (v) => between(v, 80, 190), (v) => r1(v));
  test("a job reports its analysis", out1.analysis !== null && typeof out1.analysis!.rec.light === "number", () => true);
  test("the input image is never modified by a job", sameBytes(img.data, synth({ ev: 0.7, cast: [0.92, 1, 1.08], haze: 0.15, noise: 5 }).data), () => true);
}

console.log(`\n${passes} passed, ${failures} failed`);
/* v1.16.13b (Part 2A/2C) — grain size + the Lanczos enlarge */
{
  const img = synth();
  const g1a = enhance(img, null, { grain: 40, grainSize: 1 });
  const g1b = enhance(img, null, { grain: 40, grainSize: 1 });
  const g3a = enhance(img, null, { grain: 40, grainSize: 3 });
  const g3b = enhance(img, null, { grain: 40, grainSize: 3 });
  test("grain is deterministic at a size (same seed, same bytes)", sameBytes(g1a.data, g1b.data) && sameBytes(g3a.data, g3b.data), () => true);
  test("grain size changes the speck pattern (same amount, different bytes)", !sameBytes(g1a.data, g3a.data), () => true);
  test("the enlarge at 2x doubles the dimensions", (() => { const up = enhance(img, null, null, { scale: 2, sharpen: 30 }); return [up.width, up.height]; })(), (v: number[]) => JSON.stringify(v) === JSON.stringify([W * 2, H * 2]), (v) => JSON.stringify(v));
  test("the enlarge at 1.5x rounds to exact target dims", (() => { const up = enhance(img, null, null, { scale: 1.5, sharpen: 0 }); return [up.width, up.height]; })(), (v: number[]) => JSON.stringify(v) === JSON.stringify([Math.round(W * 1.5), Math.round(H * 1.5)]), (v) => JSON.stringify(v));
  const up1 = enhance(img, null, null, { scale: 2, sharpen: 40 });
  const up2 = enhance(img, null, null, { scale: 2, sharpen: 40 });
  test("the enlarge is deterministic (preview = export)", sameBytes(up1.data, up2.data), () => true);
}

console.log(failures === 0 ? "ALL AUTO ENGINE TESTS PASSED" : "AUTO ENGINE TESTS FAILED");
process.exit(failures === 0 ? 0 : 1);

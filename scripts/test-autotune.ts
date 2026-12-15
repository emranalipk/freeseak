/* V1.16.06 Auto Tune verification — run with: bun scripts/test-autotune.ts
 * The Auto Tune & Enhance plan's §6.1 quality gates, against the SHIPPED
 * smart engine (public/enhance-auto.js loaded as-is) on synthetic golden
 * images: determinism, the dull/dark improvements without blown whites,
 * the skin guard, the sharpen halo budget, the denoise texture trade,
 * document readability, and the "already balanced" honesty. The recipes
 * come from src/lib/auto-recipes.ts — the panel's real code path. */
import { readFileSync } from "node:fs";
import { computeImageMetrics, photoIsAlreadyBalanced, AUTO_RECIPES, scaleRecipe, recipeById } from "../src/lib/auto-recipes";
import type { EnhanceSettings } from "../src/lib/enhance-image";

/* the shipped smart engine + the worker's own autoLevels stage, loaded verbatim */
const src = readFileSync("public/enhance-auto.js", "utf8");
const workerSrc = readFileSync("public/enhance-worker.js", "utf8");
const autoLevelsMatch = workerSrc.match(/function autoLevels\(data\) \{[\s\S]*?\n\}/);
if (!autoLevelsMatch) { console.log("FAIL  could not extract the worker's autoLevels stage"); process.exit(1); }
const autoLevelsStage = new Function(`${autoLevelsMatch[0]}\nreturn autoLevels;`)() as (_data: Uint8ClampedArray) => Uint8ClampedArray;
const Auto = new Function(`${src}\nreturn FreeSeakAuto;`)() as {
  analyze: (_data: Uint8ClampedArray, _w: number, _h: number) => unknown;
  publicAnalysis: (_an: unknown) => { rec: Record<string, number> };
  apply: (_img: { data: Uint8ClampedArray; width: number; height: number }, _settings: EnhanceSettings, _report?: (_s: string) => void) => { data: Uint8ClampedArray; width: number; height: number; analysis: unknown };
};

let failures = 0;
function check(label: string, ok: boolean, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}  ${detail}`);
}

/* ---- synthetic golden images ------------------------------------------ */

function img(w: number, h: number, fill: (_x: number, _y: number) => [number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const [r, g, b] = fill(x, y);
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

const rnd = (() => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5); })();

/* dull: a narrow range around mid-grey */
const DULL = img(160, 120, (_x, _y) => [118 + rnd() * 8, 118 + rnd() * 8, 120 + rnd() * 8]);
/* dark: deep shadows with a bright patch */
const DARK = img(160, 120, (x, y) => (x > 110 && y > 80 ? [190, 190, 195] : [26 + rnd() * 10, 28 + rnd() * 10, 34 + rnd() * 10]));
/* warm cast over a skin-tone subject on a neutral background */
const SKIN = img(160, 120, (x, y) => {
  const warm = 1.09;
  const cool = 0.94;
  const inFace = x > 40 && x < 120 && y > 30 && y < 90;
  const [r, g, b] = inFace ? [214, 164, 134] : [128, 128, 126];
  return [Math.min(255, r * warm), g, Math.min(255, b * cool)];
});
/* hard edge for the halo test: dark left, bright right plateau */
const EDGE = img(120, 80, (_x) => (_x < 60 ? [40, 40, 44] : [210, 210, 214]));
/* grainy: strong noise over a mid tone + a clean edge pair */
const GRAINY = img(160, 120, (x, _y) => {
  const n = rnd() * 56;
  const edge = Math.abs(x - 80) < 3 ? 70 : 0;
  return [110 + n + edge, 112 + n + edge, 118 + n + edge];
});
/* document: white page, faint dark text bars (low contrast scan) */
const DOC = img(160, 120, (x, y) => {
  const bar = (y % 16 < 6 && x > 20 && x < 140) || (y % 16 >= 6 && y % 16 < 8 && x > 20 && x < 60);
  return bar ? [168, 170, 168] : [232, 231, 224];
});
/* already-good: balanced exposure, healthy contrast, mild colour, low noise */
const GOOD = img(160, 120, (x, y) => {
  const grad = 30 + ((x + y) / 280) * 195;
  const n = rnd() * 3;
  return [grad * 1.02 + n, grad * 0.99 + n, grad * 0.97 + n];
});

const base = (over: Partial<EnhanceSettings> = {}): EnhanceSettings => ({
  scale: 1, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0,
  saturation: 0, temperature: 0, tint: 0, autoLevels: false, ...over,
});

function applyRecipe(image: { data: Uint8ClampedArray; width: number; height: number }, recipeId: string, intensity: number, manual: Partial<EnhanceSettings> = {}) {
  const settings = applyRecipeSettings(recipeId, intensity, manual);
  const copy = new Uint8ClampedArray(image.data);
  let out = Auto.apply({ data: copy, width: image.width, height: image.height }, settings);
  /* the worker's real stage order continues: autoLevels runs AFTER the
     smart stage when the settings ask for it */
  if (settings.autoLevels) out.data = autoLevelsStage(out.data);
  return out;
}

/** the panel's real recipe → settings path (Auto Tune uses the engine's
    own recommendation scaled by `fix`; recipes use scaled overrides) */
function applyRecipeSettings(recipeId: string, intensity: number, manual: Partial<EnhanceSettings> = {}): EnhanceSettings {
  if (recipeId === "auto-tune") return { ...base(manual), auto: { fix: intensity } };
  const recipe = recipeById(recipeId)!;
  const { auto, manual: m } = scaleRecipe(recipe, intensity);
  return { ...base(manual), auto: { fix: 0, ...auto }, ...m };
}

function stats(image: { data: Uint8ClampedArray; width: number; height: number }) {
  const m = computeImageMetrics(image.data, image.width, image.height);
  let min = 255, max = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const l = 0.2126 * image.data[i]! + 0.7152 * image.data[i + 1]! + 0.0722 * image.data[i + 2]!;
    if (l < min) min = l;
    if (l > max) max = l;
  }
  return { ...m, min, max, range: max - min };
}

/* ---- 1 — determinism: the same input twice, identical bytes ---------- */
{
  const a = applyRecipe(DULL, "auto-tune", 70);
  const b = applyRecipe(DULL, "auto-tune", 70);
  const a2 = applyRecipe(DULL, "auto-tune", 70);
  let same = a.data.length === b.data.length && b.data.length === a2.data.length;
  for (let i = 0; same && i < a.data.length; i += 1) same = a.data[i] === b.data[i] && b.data[i] === a2.data[i];
  check("determinism: same photo + settings = identical output", same, "three runs compared byte-for-byte");
}

/* ---- 2 — the dull photo: Auto Tune widens the range ------------------- */
{
  const before = stats(DULL);
  const out = applyRecipe(DULL, "auto-tune", 70);
  const after = stats(out);
  check("auto tune improves a dull photo", after.range > before.range * 1.1, `range ${before.range.toFixed(0)} → ${after.range.toFixed(0)}`);
  check("auto tune stays inside the clipping budget", after.max < 254, `max ${after.max.toFixed(1)} (nothing pinned at 255)`);
}

/* ---- 3 — the dark photo: Fix Dark lifts shadows, protects highlights -- */
{
  const before = stats(DARK);
  const out = applyRecipe(DARK, "fix-dark", 70);
  const after = stats(out);
  check("fix dark lifts the shadows", after.meanLum > before.meanLum * 1.15, `mean ${before.meanLum.toFixed(0)} → ${after.meanLum.toFixed(0)}`);
  check("fix dark never blows the whites", after.max < 254, `max ${after.max.toFixed(1)} (nothing pinned at 255)`);
}

/* ---- 4 — the skin guard: a warm cast does not grey the skin ----------- */
{
  const out = applyRecipe(SKIN, "auto-tune", 70);
  /* average the face patch (40-120 × 30-90) */
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 30; y < 90; y += 1) {
    for (let x = 40; x < 120; x += 1) {
      const i = (y * out.width + x) * 4;
      r += out.data[i]!; g += out.data[i + 1]!; b += out.data[i + 2]!; n += 1;
    }
  }
  r /= n; g /= n; b /= n;
  const stillSkin = r > g && g > b && r - b > 14 && r > 100;
  check("skin guard: the cast is corrected without greying skin", stillSkin, `face patch RGB (${r.toFixed(0)}, ${g.toFixed(0)}, ${b.toFixed(0)})`);
}

/* ---- 5 — the halo budget: sharpening does not overshoot --------------- */
{
  const recipe = recipeById("smart-sharpen")!;
  const { auto, manual } = scaleRecipe(recipe, 100);
  const copy = new Uint8ClampedArray(EDGE.data);
  const out = Auto.apply({ data: copy, width: EDGE.width, height: EDGE.height }, { ...base(manual), auto: { fix: 0, ...auto } });
  /* the bright plateau is 210; check the 3px right of the edge for overshoot */
  let worst = 0;
  for (let y = 10; y < 70; y += 1) {
    for (let x = 61; x < 64; x += 1) {
      const i = (y * out.width + x) * 4;
      worst = Math.max(worst, out.data[i]! - 210);
    }
  }
  check("halo budget: sharpen 100 overshoots ≤ 25/255", worst <= 25, `worst overshoot ${worst.toFixed(1)}/255`);
}

/* ---- 6 — the texture trade: night denoise cleans grain, keeps edges --- */
{
  const before = stats(GRAINY);
  const out = applyRecipe(GRAINY, "night-denoise", 70);
  const after = stats(out);
  /* the edge CONTRAST (the bright stripe vs the grainy field) must survive */
  const colMean = (im: { data: Uint8ClampedArray; width: number; height: number }, x: number) => {
    let s = 0;
    for (let y = 0; y < im.height; y += 1) s += im.data[(y * im.width + x) * 4]!;
    return s / im.height;
  };
  const beforeContrast = colMean(GRAINY, 80) - colMean(GRAINY, 40);
  const afterContrast = colMean(out, 80) - colMean(out, 40);
  const noiseDrop = 1 - after.noise / Math.max(before.noise, 0.001);
  check("night denoise cuts the grain", noiseDrop > 0.35, `noise ${before.noise.toFixed(1)} → ${after.noise.toFixed(1)} (-${(noiseDrop * 100).toFixed(0)}%)`);
  check("night denoise keeps the edge recognisable", afterContrast >= beforeContrast * 0.6, `edge contrast ${beforeContrast.toFixed(0)} → ${afterContrast.toFixed(0)} (≥60% kept)`);
}

/* ---- 7 — document readability: text contrast up, strokes apart -------- */
{
  const before = stats(DOC);
  const out = applyRecipe(DOC, "document-enhance", 80);
  const after = stats(out);
  /* the gap column (x 60-100, the space between the short and long bars)
     must stay readable — not filled in by sharpening (no stroke merge) */
  let gapMean = 0, gapN = 0;
  /* the empty page area right of the short bars (y%16 in [6,7], x 80-120) */
  for (let y = 6; y < 96; y += 16) {
    for (let x = 80; x < 120; x += 1) {
      const i = (y * out.width + x) * 4;
      gapMean += 0.2126 * out.data[i]! + 0.7152 * out.data[i + 1]! + 0.0722 * out.data[i + 2]!;
      gapN += 1;
    }
  }
  gapMean /= gapN;
  check("document enhance raises text contrast", after.range > before.range * 1.25, `range ${before.range.toFixed(0)} → ${after.range.toFixed(0)}`);
  check("document enhance does not merge strokes", gapMean > 190, `bar gap mean ${gapMean.toFixed(0)} (stays light)`);
}

/* ---- 8 — the honesty check: an already-good photo gets a light touch -- */
{
  const an = Auto.analyze(GOOD.data, GOOD.width, GOOD.height);
  const rec = Auto.publicAnalysis(an).rec;
  const worst = Math.max(...Object.entries(rec).filter(([k]) => k !== "denoise").map(([, v]) => v));
  check("already balanced: the recommendation is a light touch", worst <= 30, `worst effect ${worst}/100`);
  const m = computeImageMetrics(GOOD.data, GOOD.width, GOOD.height);
  check("already balanced: the panel verdict agrees", photoIsAlreadyBalanced(m), "photoIsAlreadyBalanced(m)");
}

/* ---- 9 — the recipes are complete and honest -------------------------- */
{
  const ids = AUTO_RECIPES.map((r) => r.id);
  const want = ["auto-tune", "fix-dark", "smart-sharpen", "night-denoise", "portrait", "document-enhance", "product-pop", "restore-faded", "vivid"];
  check("all nine plan recipes exist", JSON.stringify(ids) === JSON.stringify(want), ids.join(", "));
  const missingBlur = AUTO_RECIPES.filter((r) => r.id === "smart-sharpen" && !/cannot fix heavy blur/i.test(r.blurb));
  check("smart sharpen carries the honesty line", missingBlur.length === 0, missingBlur.length === 0 ? "the blurb says what it cannot do" : "MISSING the honesty line");
}

console.log(failures === 0 ? "\nALL AUTO TUNE GATES PASSED" : `\n${failures} AUTO TUNE GATE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

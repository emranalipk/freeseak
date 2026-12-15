/**
 * FreeSeak — the AUTO TUNE recipes and analysis helpers (v1.16.06).
 *
 * The Auto Tune & Enhance plan's §3.2/§3.3 as code. The smart engine
 * (public/enhance-auto.js) already analyses a photo and recommends the
 * seven effect strengths — `fix` scales that recommendation, per-effect
 * values override it. What this module adds:
 *
 *   - AUTO_RECIPES: the named one-click options (Fix Dark, Night Denoise,
 *     Document Enhance, Product Pop, Restore Faded, Vivid, Smart Sharpen,
 *     Portrait) as honest per-effect recipes. A recipe is a STARTING
 *     POINT, not magic — every value is visible in the panel.
 *   - scaleRecipe(): the master Intensity (0-100) scales every recipe
 *     value proportionally, so the balance never breaks (0 = original).
 *   - computeImageMetrics(): the legacy metrics, computed from raw pixels
 *     — the panel uses it for the "already balanced" verdict and the
 *     gate suite uses it to measure before/after.
 *
 * Deterministic, local, no network. "Automatic adjustments, not AI."
 */

import { autoSettingsFromMetrics } from './enhance-image';
import type { AutoEffectKey, AutoStrengths, EnhanceSettings, ImageMetrics } from './enhance-image';

/** the plan's §3.3 options — one-click recipes, each behind an Intensity slider */
export interface AutoRecipe {
  id: string;
  label: string;
  /** the honest one-liner the panel shows under the recipe name */
  blurb: string;
  /** the per-effect recipe at Intensity 100 (overridden effects only) */
  auto: Partial<AutoStrengths>;
  /** manual EnhanceSettings patches the recipe also sets (absolute) */
  manual?: Partial<EnhanceSettings>;
  /** the Intensity the panel pre-fills for this recipe */
  defaultIntensity: number;
}

export const AUTO_RECIPES: AutoRecipe[] = [
  {
    id: 'auto-tune',
    label: 'Auto Tune',
    blurb: 'Analyses the photo and applies a balanced correction — the flagship one-click.',
    auto: {},
    defaultIntensity: 70,
  },
  {
    id: 'fix-dark',
    label: 'Fix Dark',
    blurb: 'Lifts shadows and adds gentle contrast — highlights stay protected.',
    auto: { light: 80, contrast: 30, color: 35, vibrance: 10, sharpness: 20, denoise: 10 },
    defaultIntensity: 70,
  },
  {
    id: 'smart-sharpen',
    label: 'Smart Sharpen',
    blurb: 'Light denoise first, then unsharp sharpening. Soft detail only — it cannot fix heavy blur.',
    auto: { denoise: 25, sharpness: 75 },
    manual: { clarity: 12 },
    defaultIntensity: 60,
  },
  {
    id: 'night-denoise',
    label: 'Night Denoise',
    blurb: 'High denoise with low sharpening — grain down, texture trade-off stated.',
    auto: { denoise: 80, sharpness: 25, color: 20 },
    defaultIntensity: 70,
  },
  {
    id: 'portrait',
    label: 'Portrait',
    blurb: 'Gentle light and colour, low sharpening, medium denoise. No face detection claimed.',
    auto: { light: 30, color: 25, sharpness: 20, denoise: 45 },
    manual: { saturation: 6, temperature: 4 },
    defaultIntensity: 70,
  },
  {
    id: 'document-enhance',
    label: 'Document Enhance',
    blurb: 'High contrast and sharpening for CNIC, degree and form scans — readability first.',
    auto: { contrast: 75, sharpness: 80, denoise: 5 },
    manual: { saturation: -30, clarity: 15, autoLevels: true },
    defaultIntensity: 80,
  },
  {
    id: 'product-pop',
    label: 'Product Pop',
    blurb: 'Bright, punchy, sharp — for marketplace photos. Pairs with the Daraz size door.',
    auto: { light: 45, contrast: 40, vibrance: 50, sharpness: 60 },
    defaultIntensity: 70,
  },
  {
    id: 'restore-faded',
    label: 'Restore Faded',
    blurb: 'Levels stretch, white balance and saturation for old scans. Automatic adjustments, not AI restoration.',
    auto: { color: 55, contrast: 35, vibrance: 35 },
    manual: { autoLevels: true },
    defaultIntensity: 70,
  },
  {
    id: 'vivid',
    label: 'Vivid',
    blurb: 'Vibrance and contrast for social photos — saturated colours are protected.',
    auto: { vibrance: 65, contrast: 30 },
    manual: { saturation: 10 },
    defaultIntensity: 60,
  },
];

export function recipeById(id: string): AutoRecipe | null {
  return AUTO_RECIPES.find((r) => r.id === id) ?? null;
}

/**
 * the master Intensity (0-100) scales every recipe value proportionally
 * (§3.2: "Analysed strengths are the 100% recipe; slider scales them
 * proportionally so the balance never breaks"). 0 → an empty auto bundle;
 * the manual patches scale toward their neutral values.
 */
export function scaleRecipe(
  recipe: AutoRecipe,
  intensity: number,
): { auto: Partial<AutoStrengths>; manual: Partial<EnhanceSettings> } {
  const k = Math.max(0, Math.min(100, intensity)) / 100;
  const auto: Partial<AutoStrengths> = {};
  for (const [key, value] of Object.entries(recipe.auto) as [AutoEffectKey, number][]) {
    const scaled = Math.round(value * k);
    if (scaled > 0) auto[key] = scaled;
  }
  const manual: Partial<EnhanceSettings> = {};
  if (recipe.manual) {
    const NEUTRAL: Record<string, number | boolean> = {
      brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0,
      clarity: 0, denoise: 0, sharpen: 0, autoLevels: false,
    };
    for (const [key, value] of Object.entries(recipe.manual) as [string, number | boolean][]) {
      if (typeof value === 'number') {
        const neutral = NEUTRAL[key];
        manual[key as keyof EnhanceSettings] = Math.round(
          (typeof neutral === 'number' ? neutral : 0) + (value - (typeof neutral === 'number' ? neutral : 0)) * k,
        ) as never;
      } else {
        manual[key as keyof EnhanceSettings] = (k > 0 ? value : false) as never;
      }
    }
  }
  return { auto, manual };
}

/**
 * the legacy metrics from raw pixels — the same axes autoSettingsFromMetrics
 * consumes. Thumbnails internally (max 256px edge) so the cost is constant.
 */
export function computeImageMetrics(data: Uint8ClampedArray, width: number, height: number): ImageMetrics {
  const edge = 256;
  const scale = Math.min(1, edge / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  /* box-average downscale */
  const lum = new Float64Array(w * h);
  const rs = new Float64Array(w * h);
  const gs = new Float64Array(w * h);
  const bs = new Float64Array(w * h);
  const counts = new Float64Array(w * h);
  for (let y = 0; y < height; y += 1) {
    const ty = Math.min(h - 1, Math.floor(y * scale));
    for (let x = 0; x < width; x += 1) {
      const tx = Math.min(w - 1, Math.floor(x * scale));
      const i = (y * width + x) * 4;
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      const t = ty * w + tx;
      rs[t]! += r; gs[t]! += g; bs[t]! += b; counts[t]! += 1;
    }
  }
  for (let t = 0; t < w * h; t += 1) {
    const c = Math.max(1, counts[t]!);
    const r = rs[t]! / c, g = gs[t]! / c, b = bs[t]! / c;
    lum[t] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    rs[t] = r; gs[t] = g; bs[t] = b;
  }
  /* percentiles of luminance */
  const sorted = Float64Array.from(lum).sort();
  const pct = (p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
  /* Laplacian variance + noise (median absolute deviation of the Laplacian) */
  const laps: number[] = [];
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const t = y * w + x;
      const lap = 4 * lum[t]! - lum[t - 1]! - lum[t + 1]! - lum[t - w]! - lum[t + w]!;
      laps.push(lap);
    }
  }
  let lapVar = 0;
  let lapMean = 0;
  for (const v of laps) lapMean += v;
  lapMean = laps.length ? lapMean / laps.length : 0;
  for (const v of laps) lapVar += (v - lapMean) * (v - lapMean);
  lapVar = laps.length ? lapVar / laps.length : 0;
  const absDevs = laps.map((v) => Math.abs(v - lapMean)).sort((a, b) => a - b);
  const noise = absDevs.length ? absDevs[Math.floor(absDevs.length / 2)]! / 1.4826 : 0;
  /* saturation mean (HSL-style) */
  let satSum = 0;
  let rSum = 0, gSum = 0, bSum = 0;
  for (let t = 0; t < w * h; t += 1) {
    const r = rs[t]! / 255, g = gs[t]! / 255, b = bs[t]! / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    satSum += max > 0 ? (max - min) / max : 0;
    rSum += rs[t]!; gSum += gs[t]!; bSum += bs[t]!;
  }
  const n = w * h;
  let meanLum = 0;
  for (let t = 0; t < n; t += 1) meanLum += lum[t]!;
  return {
    meanLum: meanLum / n,
    p1: pct(0.01),
    p99: pct(0.99),
    lapVar,
    noise,
    satMean: satSum / n,
    avgR: rSum / n,
    avgG: gSum / n,
    avgB: bSum / n,
  };
}

/**
 * the plan's §3.4 "already balanced" verdict: an already-good photo gets
 * a light touch and the panel says so. True when every legacy
 * recommendation is small (nothing to fix worth the name).
 */
export function photoIsAlreadyBalanced(m: ImageMetrics): boolean {
  const r = autoSettingsFromMetrics(m);
  /* colour boost is a taste, not a fix — the verdict covers tone (the
     legacy saturation recommendation pushes +30 for ANY muted photo,
     including perfectly fine ones) */
  return (
    Math.abs(r.brightness ?? 0) <= 5 &&
    (r.contrast ?? 0) <= 12 &&
    (r.denoise ?? 0) <= 8 &&
    Math.abs(r.temperature ?? 0) <= 8 &&
    Math.abs(r.tint ?? 0) <= 5
  );
}

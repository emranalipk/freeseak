"use client";

/**
 * FreeSeak Image Studio — the ENHANCE panel, rebuilt as the AUTO TUNE
 * product (v1.16.06, the Auto Tune & Enhance plan's §3).
 *
 * One click: Auto Tune analyses the photo through the engine's own smart
 * stage (public/enhance-auto.js — deterministic, local, no network) and
 * applies a balanced correction at the master Intensity (0-100, default
 * 70). The named recipes are STARTING POINTS, not magic: every value is
 * visible, the Intensity slider scales the whole recipe proportionally,
 * and moving a per-effect slider detaches that effect from the master
 * (the plan's §3.2). Nothing here claims AI; sharpening cannot rebuild
 * detail that was never captured, and the panel says so.
 *
 * The committed draft is still one EnhanceSettings — one reversible
 * layer, one history entry on Apply, parity between preview and export.
 */

import { useCallback, useMemo, useState } from "react";
import { Sparkles, Wand2, RotateCcw } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { liveSource, type StudioAsset } from "@/image-studio/assets/asset-manager";
import {
  AUTO_EFFECT_KEYS,
  type AutoEffectKey,
  type AutoEnhance,
  type AutoStrengths,
  type EnhanceSettings,
} from "@/lib/enhance-image";
import {
  AUTO_RECIPES,
  computeImageMetrics,
  photoIsAlreadyBalanced,
  recipeById,
  scaleRecipe,
} from "@/lib/auto-recipes";
import { GradientSlider } from "@/components/ui/gradient-slider";
import { AdvancedDisclosure } from "../advanced-disclosure";
import { EnhanceAdvancedSection } from "./enhance-advanced";

const NEUTRAL: EnhanceSettings = {
  scale: 1, denoise: 0, sharpen: 0, clarity: 0, brightness: 0, contrast: 0,
  saturation: 0, temperature: 0, tint: 0, autoLevels: false,
};

/** the per-effect sliders' meaning colours and honest hints (§3.2) */
const EFFECT_TONES: Record<AutoEffectKey, Parameters<typeof GradientSlider>[0]["tone"]> = {
  light: "brightness",
  contrast: "contrast",
  color: "temperature",
  vibrance: "saturation",
  dehaze: "clarity",
  sharpness: "sharpen",
  denoise: "denoise",
};

const EFFECT_META: Record<AutoEffectKey, { label: string; hint: string }> = {
  light: { label: "Light", hint: "Exposure and shadow lift" },
  contrast: { label: "Contrast", hint: "Separation between lights and darks" },
  color: { label: "Colour (white balance)", hint: "Neutralises a colour cast — sunsets are respected" },
  vibrance: { label: "Vibrance", hint: "Lifts muted colours; saturated ones are protected" },
  dehaze: { label: "Dehaze", hint: "Cuts the milky veil in flat, hazy photos" },
  sharpness: { label: "Sharpness", hint: "Unsharp masking — soft detail only, never heavy blur" },
  denoise: { label: "Denoise", hint: "Grain reduction — trades a little texture for cleanliness" },
};

export function EnhanceSettingsPanel() {
  const drafts = useStudioDoc((s) => s.drafts);
  const setDrafts = useStudioDoc((s) => s.setDrafts);
  const clearDrafts = useStudioDoc((s) => s.clearDrafts);
  const applyEnhanceDraft = useStudioDoc((s) => s.applyEnhanceDraft);
  const document = useStudioDoc((s) => s.document);
  const asset = useStudioDoc((s) => s.asset);

  const draft = drafts.enhance;
  const committed = document?.layers.find(
    (l): l is Extract<typeof l, { type: "enhance" }> => l.type === "enhance",
  );
  const settings: EnhanceSettings = draft ?? committed?.settings ?? NEUTRAL;
  const hasLayer = Boolean(committed);

  /* the Auto Tune product state: the active recipe, the master intensity
     and the per-effect keys the user detached from the master */
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [intensity, setIntensity] = useState(70);
  const [custom, setCustom] = useState<Set<AutoEffectKey>>(new Set());
  const [balanced, setBalanced] = useState<boolean | null>(null);
  const [showEffects, setShowEffects] = useState(false);

  const patch = (p: Partial<EnhanceSettings>) => setDrafts({ enhance: { ...settings, ...p } });

  /** the current auto bundle, recomputed from recipe + intensity + custom */
  const effectiveAuto = useMemo((): AutoEnhance | null => {
    if (!recipeId) return settings.auto ?? null;
    if (recipeId === "auto-tune") {
      return { fix: intensity, ...overridesFromCustom(custom, settings.auto) };
    }
    const recipe = recipeById(recipeId);
    if (!recipe) return null;
    const { auto } = scaleRecipe(recipe, intensity);
    return { fix: 0, ...auto, ...overridesFromCustom(custom, settings.auto) };
  }, [recipeId, intensity, custom, settings.auto]);

  /** write a recomputed auto bundle into the draft */
  const syncAuto = useCallback(
    (auto: AutoEnhance, manualPatch?: Partial<EnhanceSettings>) => {
      setDrafts({ enhance: { ...settings, auto, ...manualPatch } });
    },
    [settings, setDrafts],
  );

  /** the one click: read the photo, decide, apply the balanced correction */
  const oneClick = useCallback(() => {
    const metrics = readSmallMetrics(asset);
    const alreadyBalanced = metrics ? photoIsAlreadyBalanced(metrics) : false;
    setBalanced(alreadyBalanced);
    const startIntensity = alreadyBalanced ? 35 : 70;
    setRecipeId("auto-tune");
    setIntensity(startIntensity);
    setCustom(new Set());
    syncAuto({ fix: startIntensity });
    useStudioDoc.setState({
      notice: {
        kind: "info" as const,
        text: alreadyBalanced
          ? "Auto Tune: this photo is already balanced — a light touch applied. Dial the Intensity to taste."
          : `Auto Tune analysed the photo and applied a balanced correction at Intensity ${startIntensity} — dial it below.`,
        seq: Date.now(),
      },
    });
  }, [asset, syncAuto]);

  /** a recipe chip: the named starting point at its own intensity */
  const pickRecipe = useCallback(
    (id: string) => {
      const recipe = recipeById(id);
      if (!recipe) return;
      const startIntensity = recipe.defaultIntensity;
      setRecipeId(id);
      setIntensity(startIntensity);
      setCustom(new Set());
      const { auto, manual } = scaleRecipe(recipe, startIntensity);
      syncAuto({ fix: 0, ...auto }, manual);
      useStudioDoc.setState({
        notice: { kind: "info" as const, text: `${recipe.label} applied at Intensity ${startIntensity} — every value is visible and adjustable below.`, seq: Date.now() },
      });
    },
    [syncAuto],
  );

  /** the master slider: scale the recipe (custom keys keep their values) */
  const moveIntensity = useCallback(
    (v: number) => {
      setIntensity(v);
      if (!recipeId) return;
      if (recipeId === "auto-tune") {
        syncAuto({ fix: v, ...overridesFromCustom(custom, settings.auto) });
        return;
      }
      const recipe = recipeById(recipeId);
      if (!recipe) return;
      const { auto, manual } = scaleRecipe(recipe, v);
      syncAuto({ fix: 0, ...auto, ...overridesFromCustom(custom, settings.auto) }, manual);
    },
    [recipeId, custom, settings.auto, syncAuto],
  );

  /** a per-effect slider: that effect detaches from the master */
  const moveEffect = useCallback(
    (key: AutoEffectKey, v: number) => {
      const next = new Set(custom);
      next.add(key);
      setCustom(next);
      syncAuto({ ...(effectiveAuto ?? {}) as AutoEnhance, [key]: v });
    },
    [custom, effectiveAuto, syncAuto],
  );

  const resetRecipe = useCallback(() => {
    setCustom(new Set());
    if (recipeId && recipeId !== "auto-tune") {
      const recipe = recipeById(recipeId);
      if (recipe) {
        const { auto, manual } = scaleRecipe(recipe, intensity);
        syncAuto({ fix: 0, ...auto }, manual);
        return;
      }
    }
    syncAuto({ fix: intensity });
  }, [recipeId, intensity, syncAuto]);


  /** the per-effect readout: the draft's override when detached, else the
      recipe value scaled by the master */
  const effectValue = (key: AutoEffectKey): number => {
    const override = settings.auto?.[key];
    if (override != null) return override;
    const recipe = recipeId && recipeId !== "auto-tune" ? recipeById(recipeId) : null;
    if (recipeId === "auto-tune" || !recipe) return 0;
    return Math.round(((recipe.auto[key] ?? 0) * intensity) / 100);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="studio-panel-enhance">
      {/* the honest product line */}
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        Automatic adjustments, not AI — analysed on your device, and Undo reaches everything you apply.
        Sharpening cannot restore detail that was never captured.
      </p>

      {/* THE one click */}
      <button
        type="button"
        onClick={oneClick}
        disabled={!document}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[13px] font-bold text-primary-foreground transition hover:opacity-90 active:scale-[0.99] disabled:opacity-40"
        data-testid="studio-autotune-button"
      >
        <Sparkles className="size-4" aria-hidden />
        Auto Tune — one click
      </button>
      {balanced === true && (
        <p className="rounded-[11px] border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[12px] leading-relaxed text-foreground" data-testid="studio-autotune-balanced">
          Already balanced — the analysis found little to fix, so a light touch was applied.
        </p>
      )}

      {/* the master Intensity — scales the whole recipe proportionally */}
      <div className={recipeId ? "" : "pointer-events-none opacity-50"} data-testid="studio-autotune-master">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-foreground">
            Intensity <span className="font-mono text-[12px] font-normal text-muted-foreground">{intensity}</span>
          </span>
          {(custom.size > 0 || recipeId) && (
            <button
              type="button"
              onClick={resetRecipe}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
              data-testid="studio-autotune-reset"
            >
              <RotateCcw className="size-3" aria-hidden /> Reset recipe
            </button>
          )}
        </div>
        <GradientSlider
          label="Intensity"
          min={0}
          max={100}
          value={intensity}
          onChange={moveIntensity}
          unit="%"
          id="studio-autotune-intensity"
          tone="default"
        />
        <p className="-mt-1 text-[12px] text-muted-foreground">0 = the original photo · 100 = the full correction</p>
      </div>

      {/* per-effect sliders (§3.2: pre-filled from the recipe; a moved
          slider detaches that effect from the master) */}
      <div>
        <button
          type="button"
          onClick={() => setShowEffects(!showEffects)}
          aria-expanded={showEffects}
          className="flex w-full items-center justify-between text-left text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground"
          data-testid="studio-autotune-effects-toggle"
        >
          Adjust each effect
          <span className="font-mono text-[12px] normal-case">{showEffects ? "hide" : "show"}</span>
        </button>
        {showEffects && (
          <div className="mt-2 flex flex-col gap-2.5" data-testid="studio-autotune-effects">
            {AUTO_EFFECT_KEYS.map((key) => {
              const meta = EFFECT_META[key];
              const value = effectValue(key);
              return (
                <div key={key}>
                  <GradientSlider
                    label={`${meta.label}${custom.has(key) ? " ·" : ""}`}
                    min={0}
                    max={100}
                    value={value}
                    onChange={(v) => moveEffect(key, v)}
                    unit="%"
                    id={`studio-effect-${key}`}
                    tone={EFFECT_TONES[key]}
                  />
                  <p className="-mt-1 text-[12px] text-muted-foreground">
                    {meta.hint}
                    {custom.has(key) && <span className="ml-1 font-semibold text-primary">custom</span>}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* the named recipes — starting points, not magic */}
      <div>
        <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Presets</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="studio-autotune-recipes">
          {AUTO_RECIPES.filter((r) => r.id !== "auto-tune").map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => pickRecipe(r.id)}
              disabled={!document}
              title={r.blurb}
              className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition disabled:opacity-40 ${
                recipeId === r.id
                  ? "border-primary bg-secondary text-primary"
                  : "border-border bg-card text-foreground/80 hover:border-primary/40 hover:text-foreground"
              }`}
              data-testid={`studio-recipe-${r.id}`}
            >
              <Wand2 className="mr-1 inline size-3" aria-hidden />
              {r.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[12px] text-muted-foreground">
          Presets are recipes, not magic — each sets the effect strengths; the Intensity scales them.
        </p>
      </div>

      {/* the manual controls — the engine's real sliders, unchanged; the
          disclosure starts collapsed on the mobile shell, open on desktop */}
      <AdvancedDisclosure title="Manual adjustments">
        <div className="flex flex-col gap-2.5">
          <ManualSlider label="Brightness" min={-50} max={50} value={settings.brightness} onChange={(v) => patch({ brightness: v })} id="studio-enhance-brightness" />
          <ManualSlider label="Contrast" min={-50} max={50} value={settings.contrast} onChange={(v) => patch({ contrast: v })} id="studio-enhance-contrast" />
          <ManualSlider label="Saturation" min={-50} max={50} value={settings.saturation} onChange={(v) => patch({ saturation: v })} id="studio-enhance-saturation" />
          <ManualSlider label="Temperature" min={-50} max={50} value={settings.temperature} onChange={(v) => patch({ temperature: v })} id="studio-enhance-temperature" />
          <ManualSlider label="Tint" min={-50} max={50} value={settings.tint} onChange={(v) => patch({ tint: v })} id="studio-enhance-tint" />
          <ManualSlider label="Clarity" min={0} max={100} value={settings.clarity} onChange={(v) => patch({ clarity: v })} id="studio-enhance-clarity" />
          <ManualSlider label="Denoise" min={0} max={100} value={settings.denoise} onChange={(v) => patch({ denoise: v })} id="studio-enhance-denoise" />
          <ManualSlider label="Sharpen" min={0} max={100} value={settings.sharpen} onChange={(v) => patch({ sharpen: v })} id="studio-enhance-sharpen" />
          <label className="flex items-center gap-2 text-[12px] text-foreground">
            <input
              type="checkbox"
              checked={settings.autoLevels}
              onChange={(e) => patch({ autoLevels: e.target.checked })}
              className="size-3.5 accent-primary"
              data-testid="studio-enhance-autolevels"
            />
            Auto levels (histogram stretch)
          </label>
        </div>
      </AdvancedDisclosure>

      {/* v1.16.13b (Part 2A): the advanced set on this surface — shadows &
          highlights, the white-balance picker, the colour mixer, split
          toning, vignette & grain, the looks, and the local brush. The
          engine maths is the SAME worker both here and on export. */}
      <EnhanceAdvancedSection settings={settings} patch={patch} />

      {/* actions */}
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => {
            applyEnhanceDraft();
            const label = !recipeId || recipeId === "auto-tune" ? "Auto Tune" : (recipeById(recipeId)?.label ?? "Enhance");
            useStudioDoc.setState({
              notice: { kind: "info" as const, text: `${label} applied at Intensity ${intensity} — Undo reaches it.`, seq: Date.now() },
            });
          }}
          disabled={!draft}
          className="h-9 flex-1 rounded-[11px] bg-primary text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
          data-testid="studio-enhance-apply"
        >
          Apply
        </button>
        <button
          type="button"
          onClick={() => {
            clearDrafts();
            setRecipeId(null);
            setCustom(new Set());
            setBalanced(null);
            setIntensity(70);
          }}
          disabled={!draft && !hasLayer}
          className="h-9 rounded-[11px] border border-border px-3 text-[12.5px] font-semibold text-foreground/80 transition hover:border-primary/40 disabled:opacity-40"
          data-testid="studio-enhance-cancel"
        >
          {hasLayer && !draft ? "Remove adjustments" : "Reset"}
        </button>
      </div>
    </div>
  );
}

/** the user's detached overrides, taken from the draft's current auto */
function overridesFromCustom(custom: Set<AutoEffectKey>, auto: AutoEnhance | null | undefined): Partial<AutoStrengths> {
  const out: Partial<AutoStrengths> = {};
  if (!auto) return out;
  for (const key of custom) {
    const v = auto[key];
    if (v != null) out[key] = v;
  }
  return out;
}

/** the asset's pixels at a small size, for the "already balanced" verdict */
function readSmallMetrics(asset: StudioAsset | null | undefined) {
  const source = liveSource(asset);
  if (!source) return null;
  const w0 = source.naturalWidth || source.width;
  const h0 = source.naturalHeight || source.height;
  if (!w0 || !h0) return null;
  const scale = Math.min(1, 192 / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  let pixels: ImageData;
  try {
    pixels = ctx.getImageData(0, 0, w, h);
  } catch {
    return null;
  }
  return computeImageMetrics(pixels.data, w, h);
}

function ManualSlider({
  label, min, max, value, onChange, id,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (_v: number) => void;
  id: string;
}) {
  return (
    <GradientSlider
      label={label}
      min={min}
      max={max}
      value={value}
      onChange={onChange}
      id={id}
      tone="default"
    />
  );
}

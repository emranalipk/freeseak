"use client";

/**
 * FreeSeak — the Enhance tool's advanced section (v1.16.13b, Part 2A).
 *
 * Surfaces the engine's advanced set on the standalone Enhance page — the
 * same maths the preview and the export run (no second implementation):
 * Light (shadows/highlights/whites/blacks), the white-balance eyedropper,
 * the colour mixer (eight ranges), split toning, vignette + grain, three
 * look presets whose values land VISIBLY in the sliders, and the local
 * touch-up brush (the retouch engine's strokes on the Enhance surface —
 * one brush engine, two tools).
 *
 * Every value is a plain visible slider — no black boxes, no AI.
 */

import { useEffect, useState } from "react";
import { Pipette, RotateCcw, Sparkles } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import {
  ADVANCED_DEFAULTS,
  ADVANCED_RANGES,
  type AdvancedEnhance,
  type EnhanceSettings,
} from "@/lib/enhance-image";
import { GroupHeading } from "../controls";
import { GradientSlider } from "@/components/ui/gradient-slider";
import { AdvancedDisclosure } from "../advanced-disclosure";

const MIX_RANGES = [
  { key: "reds", label: "Red" },
  { key: "oranges", label: "Orange" },
  { key: "yellows", label: "Yellow" },
  { key: "greens", label: "Green" },
  { key: "aquas", label: "Aqua" },
  { key: "blues", label: "Blue" },
  { key: "purples", label: "Purple" },
  { key: "magentas", label: "Magenta" },
] as const;

type MixKey = (typeof MIX_RANGES)[number]["key"];

const BRUSH_MODES = [
  { mode: "dodge", label: "Brighten" },
  { mode: "burn", label: "Darken" },
  { mode: "sharpen", label: "Sharpen" },
  { mode: "desaturate", label: "Desaturate" },
] as const;

const SCALES: { value: 1 | 1.5 | 2 | 3 | 4; label: string }[] = [
  { value: 1, label: "1× (no enlargement)" },
  { value: 1.5, label: "1.5×" },
  { value: 2, label: "2×" },
  { value: 3, label: "3×" },
  { value: 4, label: "4×" },
];
/** rough encoded-size guess for the estimate line (documented in the handoff) */
const BYTES_PER_PIXEL = 0.12;

export function EnhanceAdvancedSection({
  settings,
  patch,
}: {
  settings: EnhanceSettings;
  patch: (_p: Partial<EnhanceSettings>) => void;
}) {
  const document = useStudioDoc((s) => s.document);
  const interaction = useStudioDoc((s) => s.interaction);
  const setInteraction = useStudioDoc((s) => s.setInteraction);
  const retouchStrokes = useStudioDoc((s) => s.drafts.retouchStrokes);
  const applyRetouchDraft = useStudioDoc((s) => s.applyRetouchDraft);
  const undoRetouchStroke = useStudioDoc((s) => s.undoRetouchStroke);
  const [mixKey, setMixKey] = useState<MixKey>("reds");
  const [brushArmed, setBrushArmed] = useState(false);

  const advanced: AdvancedEnhance = { ...ADVANCED_DEFAULTS, ...settings.advanced };
  const patchAdvanced = (p: Partial<AdvancedEnhance>) => {
    patch({ advanced: { ...advanced, ...p } });
  };

  /* leaving the panel (or disarming the brush) always hands the canvas back */
  useEffect(() => {
    if (!brushArmed && interaction.mode === "retouch-brush") setInteraction({ mode: "none" });
  }, [brushArmed]);
  useEffect(() => () => setInteraction({ mode: "none" }), [setInteraction]);

  const mix = advanced.colorMix?.[mixKey];
  const patchMix = (p: { hue?: number; sat?: number; lum?: number }) => {
    patchAdvanced({ colorMix: { ...advanced.colorMix, [mixKey]: { hue: 0, sat: 0, lum: 0, ...advanced.colorMix?.[mixKey], ...p } } });
  };

  const lookPresets: { label: string; values: Partial<AdvancedEnhance> & Partial<EnhanceSettings> }[] = [
    {
      label: "Faded Film",
      values: { exposure: -6, contrast: -8, shadows: 14, highlights: -10, saturation: -12, grain: 18, grainSize: 2, splitShadowsHue: 215, splitShadowsSat: 18, splitHighlightsHue: 45, splitHighlightsSat: 12, splitBalance: -10, vignette: 12 },
    },
    {
      label: "Warm Portrait",
      values: { temperature: 8, shadows: 10, highlights: -8, vibrance: 10, clarity: 4, vignette: 8, splitShadowsHue: 30, splitShadowsSat: 10, splitHighlightsHue: 40, splitHighlightsSat: 8 },
    },
    {
      label: "Cool Clean",
      values: { temperature: -6, contrast: 8, shadows: 6, highlights: -6, saturation: -6, clarity: 8, splitShadowsHue: 215, splitShadowsSat: 8, splitHighlightsHue: 200, splitHighlightsSat: 6 },
    },
  ];

  const rangeSlider = (key: keyof typeof ADVANCED_RANGES, label: string, id: string) => {
    const [lo, hi] = ADVANCED_RANGES[key];
    return (
      <GradientSlider
        label={label}
        min={lo}
        max={hi}
        value={Math.round(advanced[key] as number)}
        onChange={(v) => patchAdvanced({ [key]: v } as Partial<AdvancedEnhance>)}
        id={id}
      />
    );
  };

  return (
    <>
      {/* ---- LIGHT ---- */}
      <AdvancedDisclosure title="Light — shadows & highlights">
        <div className="flex flex-col gap-2.5">
          {rangeSlider("exposure", "Exposure", "enh-adv-exposure")}
          {rangeSlider("shadows", "Shadows", "enh-adv-shadows")}
          {rangeSlider("highlights", "Highlights", "enh-adv-highlights")}
          {rangeSlider("whites", "Whites", "enh-adv-whites")}
          {rangeSlider("blacks", "Blacks", "enh-adv-blacks")}
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Shadows lifts or deepens the dark parts of the picture on their own; Highlights does the same for the bright parts.
          </p>
        </div>
      </AdvancedDisclosure>

      {/* ---- COLOUR: WB picker + mixer + split toning ---- */}
      <AdvancedDisclosure title="Colour">
        <div className="flex flex-col gap-2.5">
          {rangeSlider("vibrance", "Vibrance", "enh-adv-vibrance")}
          {rangeSlider("dehaze", "Dehaze", "enh-adv-dehaze")}
          {rangeSlider("texture", "Texture", "enh-adv-texture")}

          {/* the white-balance eyedropper */}
          <div className="rounded-[11px] border border-border bg-card px-3 py-2" data-testid="enh-wb-picker">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-foreground">White balance picker</span>
              {interaction.wbSample && (
                <span
                  className="inline-block size-4 rounded-full border border-border"
                  style={{ background: `rgb(${interaction.wbSample.join(",")})` }}
                  aria-label="Picked colour"
                  data-testid="enh-wb-swatch"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                const armedPick = interaction.mode === "wb-pick";
                setInteraction({ mode: armedPick ? "none" : "wb-pick" });
              }}
              aria-pressed={interaction.mode === "wb-pick"}
              className="mt-1.5 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] border border-border bg-secondary px-3 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
              data-testid="enh-wb-arm"
            >
              <Pipette className="size-3.5" aria-hidden />
              {interaction.mode === "wb-pick" ? "Tap the photo to pick…" : "Pick a grey point on the photo"}
            </button>
            <div className="mt-1.5 flex items-center justify-between">
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Tap something grey or white — the colour cast is removed from it.
              </p>
              <button
                type="button"
                onClick={() => patch({ temperature: 0, tint: 0 })}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary hover:underline"
                data-testid="enh-wb-reset"
              >
                <RotateCcw className="size-3" aria-hidden /> Reset
              </button>
            </div>
          </div>

          {/* the colour mixer: eight ranges, three visible values each */}
          <div data-testid="enh-color-mixer">
            <div className="flex flex-wrap gap-1.5">
              {MIX_RANGES.map((r) => {
                const active = mixKey === r.key;
                const touched = advanced.colorMix?.[r.key] && (advanced.colorMix[r.key]!.hue || advanced.colorMix[r.key]!.sat || advanced.colorMix[r.key]!.lum);
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setMixKey(r.key)}
                    aria-pressed={active}
                    className={`h-7 rounded-full border px-2.5 text-[12px] font-semibold transition ${
                      active ? "border-primary bg-primary/10 text-primary" : touched ? "border-primary/40 text-foreground" : "border-border text-foreground/80"
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex flex-col gap-2.5">
              <GradientSlider label="Hue" min={-100} max={100} value={Math.round(mix?.hue ?? 0)} onChange={(v) => patchMix({ hue: v })} id="enh-mix-hue" />
              <GradientSlider label="Saturation" min={-100} max={100} value={Math.round(mix?.sat ?? 0)} onChange={(v) => patchMix({ sat: v })} id="enh-mix-sat" />
              <GradientSlider label="Luminance" min={-100} max={100} value={Math.round(mix?.lum ?? 0)} onChange={(v) => patchMix({ lum: v })} id="enh-mix-lum" />
            </div>
          </div>

          {/* split toning */}
          <div data-testid="enh-split-toning">
            <GroupHeading>Split toning</GroupHeading>
            {rangeSlider("splitShadowsHue", "Shadows colour", "enh-split-shhue")}
            {rangeSlider("splitShadowsSat", "Shadows strength", "enh-split-shsat")}
            {rangeSlider("splitHighlightsHue", "Highlights colour", "enh-split-hhhue")}
            {rangeSlider("splitHighlightsSat", "Highlights strength", "enh-split-hhsat")}
            {rangeSlider("splitBalance", "Balance", "enh-split-balance")}
          </div>
        </div>
      </AdvancedDisclosure>

      {/* ---- EFFECTS ---- */}
      <AdvancedDisclosure title="Effects — vignette & grain">
        <div className="flex flex-col gap-2.5">
          {rangeSlider("vignette", "Vignette", "enh-adv-vignette")}
          {rangeSlider("vignetteMid", "Vignette midpoint", "enh-adv-vmid")}
          {rangeSlider("grain", "Grain", "enh-adv-grain")}
          {rangeSlider("grainSize", "Grain size", "enh-adv-grainsize")}
        </div>
      </AdvancedDisclosure>

      {/* ---- LOOKS: presets whose values land in the sliders ---- */}
      <AdvancedDisclosure title="Looks">
        <div className="flex flex-col gap-1.5">
          {lookPresets.map((look) => (
            <button
              key={look.label}
              type="button"
              onClick={() => {
                /* ONE patch: the look's values land under `advanced`, its
                   plain sliders beside them (two patches would let the
                   second one overwrite the first through a stale closure) */
                const { saturation, temperature, clarity } = look.values;
                patch({
                  advanced: { ...advanced, ...look.values },
                  saturation: saturation ?? settings.saturation,
                  temperature: temperature ?? settings.temperature,
                  clarity: clarity ?? settings.clarity,
                });
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-border bg-secondary px-3 text-[12px] font-semibold text-foreground transition hover:border-primary/40"
              data-testid={`enh-look-${look.label.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <Sparkles className="size-3.5 text-primary" aria-hidden />
              {look.label}
            </button>
          ))}
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            A look fills the sliders with its values — change anything afterwards, it stays yours.
          </p>
        </div>
      </AdvancedDisclosure>

      {/* ---- ENLARGE (Part 2C): the engine's own high-quality resampler ---- */}
      <AdvancedDisclosure title="Enlarge">
        <div className="flex flex-col gap-2" data-testid="enh-enlarge">
          <div className="flex flex-wrap gap-1.5">
            {SCALES.map((sc) => {
              const outW = document ? Math.round(document.asset.width * sc.value) : 0;
              const outH = document ? Math.round(document.asset.height * sc.value) : 0;
              const tooBig = outW * outH > 25_000_000;
              const active = settings.scale === sc.value;
              return (
                <button
                  key={sc.label}
                  type="button"
                  onClick={() => patch({ scale: sc.value })}
                  disabled={tooBig}
                  aria-pressed={active}
                  title={tooBig ? "That output would be too large for this photo" : undefined}
                  className={`h-8 rounded-[10px] border px-2.5 text-[12px] font-semibold transition ${
                    active ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80"
                  } ${tooBig ? "opacity-40" : "hover:border-primary/40"}`}
                  data-testid={`enh-scale-${String(sc.value).replace(".", "-")}`}
                >
                  {sc.label}
                </button>
              );
            })}
          </div>
          {document && (
            <p className="text-[12px] leading-relaxed text-muted-foreground" data-testid="enh-enlarge-info">
              {Math.round(document.asset.width * settings.scale)} × {Math.round(document.asset.height * settings.scale)} px output · roughly{" "}
              {Math.round((document.asset.width * settings.scale) * (document.asset.height * settings.scale) * BYTES_PER_PIXEL / 1024)} KB as a JPG ·
              {settings.scale > 1 ? " enlarged with Lanczos resampling and sharpened to match." : " the photo stays at its size."}
            </p>
          )}
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Smoother enlargement — enlarges and sharpens; it cannot invent detail that was not in the photo.
          </p>
        </div>
      </AdvancedDisclosure>

      {/* ---- LOCAL TOUCH-UP (one brush engine, the Enhance surface) ---- */}
      <AdvancedDisclosure title="Local touch-up brush" collapsedByDefault>
        <div className="flex flex-col gap-2.5" data-testid="enh-local-brush">
          <div className="flex flex-wrap gap-1.5">
            {BRUSH_MODES.map((b) => {
              const active = brushArmed && interaction.retouchBrush.mode === b.mode;
              return (
                <button
                  key={b.mode}
                  type="button"
                  onClick={() => {
                    if (active) {
                      setBrushArmed(false);
                      setInteraction({ mode: "none" });
                    } else {
                      setBrushArmed(true);
                      setInteraction({ mode: "retouch-brush", retouchBrush: { ...interaction.retouchBrush, mode: b.mode } });
                    }
                  }}
                  aria-pressed={active}
                  className={`h-7 rounded-full border px-2.5 text-[12px] font-semibold transition ${
                    active ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80"
                  }`}
                  data-testid={`enh-brush-${b.mode}`}
                >
                  {b.label}
                </button>
              );
            })}
          </div>
          {brushArmed && (
            <>
              <GradientSlider
                label="Brush size"
                min={2}
                max={40}
                value={Math.round(interaction.retouchBrush.sizePct * 100)}
                onChange={(v) => setInteraction({ retouchBrush: { ...interaction.retouchBrush, sizePct: v / 100 } })}
                id="enh-brush-size"
              />
              <GradientSlider
                label="Strength"
                min={5}
                max={100}
                value={Math.round(interaction.retouchBrush.strength)}
                onChange={(v) => setInteraction({ retouchBrush: { ...interaction.retouchBrush, strength: v } })}
                id="enh-brush-strength"
              />
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                Paint on the photo — {(retouchStrokes?.length ?? 0) === 0 ? "the touched areas stay local." : `${retouchStrokes?.length} touch${(retouchStrokes?.length ?? 0) > 1 ? "es" : ""} waiting.`}
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => applyRetouchDraft()}
                  disabled={(retouchStrokes?.length ?? 0) === 0}
                  className="h-9 flex-1 rounded-[11px] bg-primary text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-40"
                  data-testid="enh-brush-apply"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => undoRetouchStroke()}
                  disabled={(retouchStrokes?.length ?? 0) === 0}
                  className="h-9 rounded-[11px] border border-border px-3 text-[12.5px] font-semibold text-foreground/80 transition hover:border-primary/40 disabled:opacity-40"
                  data-testid="enh-brush-undo"
                >
                  Undo stroke
                </button>
              </div>
            </>
          )}
        </div>
      </AdvancedDisclosure>
    </>
  );
}

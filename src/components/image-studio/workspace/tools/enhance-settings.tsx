"use client";

/**
 * FreeSeak Image Studio — the Enhance panel (v1.14.0).
 *
 * The real enhance engine's settings (the worker pipeline's own fields
 * — nothing invented): presets from the engine's PRESETS, sliders for
 * every supported adjustment, auto-levels and the 1×/2×/4× upscale.
 * Sliders drive a DRAFT: the preview updates live, Apply commits ONE
 * layer change (section 6.4 — never a layer per slider movement).
 */

import { useStudioDoc } from "@/image-studio/document/document-store";
import { PRESETS, type EnhanceSettings } from "@/lib/enhance-image";
import { DEFAULT_HISTORY_CAP } from "@/lib/history";
import { ApplyRow, GroupHeading, SliderRow, SelectField } from "../controls";
import { GradientSlider } from "@/components/ui/gradient-slider";
import { AdvancedDisclosure } from "../advanced-disclosure";

const NEUTRAL: EnhanceSettings = {
  scale: 1,
  denoise: 0,
  sharpen: 0,
  clarity: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  autoLevels: false,
};

export function EnhanceSettingsPanel() {
  const drafts = useStudioDoc((s) => s.drafts);
  const setDrafts = useStudioDoc((s) => s.setDrafts);
  const clearDrafts = useStudioDoc((s) => s.clearDrafts);
  const applyEnhanceDraft = useStudioDoc((s) => s.applyEnhanceDraft);
  const document = useStudioDoc((s) => s.document);

  const draft = drafts.enhance;
  const committed = document?.layers.find(
    (l): l is Extract<(typeof document.layers)[number], { type: "enhance" }> => l.type === "enhance",
  );
  const settings: EnhanceSettings = draft ?? committed?.settings ?? NEUTRAL;
  const hasLayer = Boolean(committed);

  const patch = (p: Partial<EnhanceSettings>) => setDrafts({ enhance: { ...settings, ...p } });

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-enhance">
      <GroupHeading>Preset</GroupHeading>
      <div className="flex flex-wrap gap-1.5">
        {(["auto", "photo", "portrait", "text"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => patch(PRESETS[key])}
            aria-pressed={
              JSON.stringify({ ...settings, scale: 1 }) === JSON.stringify({ ...PRESETS[key], scale: 1 })
            }
            className="rounded-full border border-border bg-card px-3 py-1 text-[12px] font-semibold text-muted-foreground transition hover:border-primary/50 hover:text-foreground aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          >
            {key === "auto" ? "Auto-tune" : key[0]!.toUpperCase() + key.slice(1)}
          </button>
        ))}
      </div>

      <GroupHeading>Tone</GroupHeading>
      {/* the four basic dials are the master plan's gradient sliders
          (v1.16.04): meaning-coloured tracks over the real native range
          control — Brightness yellow→amber, Contrast cool grey,
          Saturation magenta→blue, Temperature cyan→blue */}
      <GradientSlider id="enh-brightness" label="Brightness" tone="brightness" value={settings.brightness} min={-50} max={50} defaultValue={0} onChange={(v) => patch({ brightness: v })} />
      <GradientSlider id="enh-contrast" label="Contrast" tone="contrast" value={settings.contrast} min={-50} max={50} defaultValue={0} onChange={(v) => patch({ contrast: v })} />
      <GradientSlider id="enh-saturation" label="Saturation" tone="saturation" value={settings.saturation} min={-50} max={50} defaultValue={0} onChange={(v) => patch({ saturation: v })} />
      <GradientSlider id="enh-temperature" label="Temperature" tone="temperature" value={settings.temperature} min={-50} max={50} defaultValue={0} onChange={(v) => patch({ temperature: v })} />
      <SliderRow id="enh-tint" label="Tint" value={settings.tint} min={-50} max={50} defaultValue={0} onChange={(v) => patch({ tint: v })} />

      {/* Advanced: the same controls on every device, COLLAPSED by
          default on mobile and open on desktop (W2's rule) — nothing is
          removed, only re-arranged */}
      <AdvancedDisclosure title="Detail">
        <SliderRow id="enh-denoise" label="Denoise" value={settings.denoise} min={0} max={100} defaultValue={0} onChange={(v) => patch({ denoise: v })} />
        <SliderRow id="enh-sharpen" label="Sharpen" value={settings.sharpen} min={0} max={100} defaultValue={0} onChange={(v) => patch({ sharpen: v })} />
        <SliderRow id="enh-clarity" label="Clarity" value={settings.clarity} min={0} max={100} defaultValue={0} onChange={(v) => patch({ clarity: v })} />
      </AdvancedDisclosure>
      <label className="mt-1 flex items-center gap-2 text-[12px] font-semibold">
        <input
          type="checkbox"
          checked={settings.autoLevels}
          onChange={(e) => patch({ autoLevels: e.target.checked })}
          className="size-3.5 accent-primary"
        />
        Auto levels
      </label>

      <AdvancedDisclosure title="Upscale">
      <GroupHeading>Upscale</GroupHeading>
      <SelectField
        id="enh-scale"
        label="Working resolution"
        value={String(settings.scale)}
        options={[
          { value: "1", label: "1× — keep size" },
          { value: "2", label: "2× — double" },
          { value: "4", label: "4× — quadruple" },
        ]}
        onChange={(v) => patch({ scale: Number(v) as 1 | 2 | 4 })}
      />
      </AdvancedDisclosure>

      <ApplyRow
        onApply={applyEnhanceDraft}
        onReset={() => (hasLayer ? setDrafts({ enhance: NEUTRAL }) : clearDrafts())}
        applyLabel={hasLayer ? "Update Enhance layer" : "Add Enhance layer"}
        note={`Preview updates as you move the controls — Apply commits it as one reversible step. The original pixels are never modified (history keeps ${DEFAULT_HISTORY_CAP} steps).`}
      />
    </div>
  );
}

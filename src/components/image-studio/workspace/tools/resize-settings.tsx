"use client";

/**
 * FreeSeak Image Studio — the Resize panel (v1.15.01, wave V1.19).
 *
 * The shared resize engine's modes — percentage, exact, one-side,
 * fit-within and now the SOCIAL PRESET gallery (the "preset" mode's
 * fields were reserved in the v1.14 document schema; the catalogue and
 * this UI wire them). Preset = exact size + centred cover-crop, exactly
 * what the engine's preset branch does. Apply commits the document's
 * single Resize layer (rank 6).
 */

import { useState } from "react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { computeResizeTarget, type ResizeMode } from "@/image-studio/engines/resize-engine";
import { SOCIAL_PRESETS, socialPresetById } from "@/image-studio/engines/social-presets";
import { planRender } from "@/image-studio/rendering/render-plan";
import type { ResizeSettings } from "@/image-studio/document/document-types";
import { ApplyRow, GroupHeading, NumberField, SelectField } from "../controls";

const DEFAULTS: ResizeSettings = {
  mode: "percentage",
  percent: 100,
  side: "w",
  sidePx: 0,
  exactW: 0,
  exactH: 0,
  keepAspect: true,
  fitW: 0,
  fitH: 0,
  presetW: 0,
  presetH: 0,
  allowEnlarging: false,
};

export function ResizeSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const drafts = useStudioDoc((s) => s.drafts);
  const setDrafts = useStudioDoc((s) => s.setDrafts);
  const applyResizeDraft = useStudioDoc((s) => s.applyResizeDraft);

  const committed = document.layers.find(
    (l): l is Extract<(typeof document.layers)[number], { type: "resize" }> => l.type === "resize",
  );
  const settings: ResizeSettings = drafts.resize ?? committed?.settings ?? DEFAULTS;
  const activePreset = settings.mode === "preset" ? SOCIAL_PRESETS.find((p) => p.w === settings.presetW && p.h === settings.presetH) : undefined;

  const patch = (p: Partial<ResizeSettings>) => {
    setDrafts({ resize: { ...settings, ...p } });
  };

  /* the preset gallery: which platform group is open */
  const [presetId, setPresetId] = useState<string | null>(
    settings.mode === "preset" ? `custom-${settings.presetW}x${settings.presetH}` : null,
  );

  const applyPreset = (id: string) => {
    const preset = socialPresetById(id);
    if (!preset) return;
    setPresetId(id);
    patch({ mode: "preset", presetW: preset.w, presetH: preset.h });
  };

  /* the live target from the CURRENT working size (pre-resize plan dims) */
  const plan = planRender({ ...document, layers: document.layers.filter((l) => l.type !== "resize") });
  const target = computeResizeTarget(plan.outputW, plan.outputH, settings);

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-resize">
      <GroupHeading>Mode</GroupHeading>
      <SelectField
        id="resize-mode"
        label="Resize by"
        value={settings.mode}
        options={[
          { value: "percentage", label: "Percentage" },
          { value: "preset", label: "Social preset" },
          { value: "exact", label: "Exact size" },
          { value: "oneSide", label: "One side" },
          { value: "fit", label: "Fit within" },
        ]}
        onChange={(v) => patch({ mode: v as ResizeMode })}
      />

      {settings.mode === "percentage" && (
        <NumberField id="resize-percent" label="Percent" value={settings.percent} min={1} onChange={(v) => patch({ percent: v })} suffix="%" />
      )}
      {settings.mode === "preset" && (
        <>
          {/* the Enlarge factors (Part 2C): quality resampling through the
          shared engine — the same pipeline the Enhance tool uses */}
      <div className="flex flex-col gap-1.5" data-testid="resize-enlarge">
        <GroupHeading>Enlarge</GroupHeading>
        <div className="flex flex-wrap gap-1.5">
          {[150, 200, 300, 400].map((pct) => {
            const active = settings.mode === "percentage" && settings.percent === pct;
            return (
              <button
                key={pct}
                type="button"
                onClick={() => patch({ mode: "percentage", percent: pct })}
                aria-pressed={active}
                className={`h-8 rounded-[10px] border px-2.5 text-[12px] font-semibold transition ${
                  active ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground/80 hover:border-primary/40"
                }`}
                data-testid={`resize-enlarge-${pct}`}
              >
                {pct / 100}×
              </button>
            );
          })}
        </div>
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Enlarges with the engine's Lanczos resampling and a matching sharpening pass — it cannot invent detail that was not in the photo.
        </p>
      </div>

      <GroupHeading>Platform presets</GroupHeading>
          {activePreset && (
            <p className="text-[12px] leading-relaxed text-muted-foreground" role="status">
              Active: {activePreset.platform} — {activePreset.name} ({activePreset.w} × {activePreset.h}). {activePreset.note}
            </p>
          )}
          {[
            ["Instagram", "ig-square", "ig-portrait", "ig-story", "ig-profile"],
            ["X (Twitter)", "x-post", "x-header", "x-profile"],
            ["YouTube", "yt-thumb", "yt-banner"],
            ["Facebook", "fb-cover", "fb-post"],
            ["LinkedIn", "li-post", "li-cover"],
            ["Pinterest", "pin-pin"],
            ["WhatsApp", "wa-status", "wa-profile"],
          ].map(([platform, ...ids]) => (
            <div key={platform}>
              <p className="mt-1 text-[12px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{platform}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {ids.map((id) => {
                  const preset = socialPresetById(id)!;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyPreset(id)}
                      aria-pressed={presetId === id}
                      className="rounded-full border border-border bg-card px-2.5 py-1 text-[12px] font-semibold text-muted-foreground transition hover:border-primary/50 hover:text-foreground aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
                    >
                      {preset.name} · {preset.w}×{preset.h}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Presets are exact sizes with a centred cover-crop — edges trim, the picture never stretches.
          </p>
        </>
      )}
      {settings.mode === "exact" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <NumberField id="resize-exact-w" label="Width" value={settings.exactW} min={1} onChange={(v) => patch({ exactW: v })} suffix="px" />
            <NumberField id="resize-exact-h" label="Height" value={settings.exactH} min={1} onChange={(v) => patch({ exactH: v })} suffix="px" />
          </div>
          <label className="flex items-center gap-2 text-[12px] font-semibold">
            <input
              type="checkbox"
              checked={settings.keepAspect}
              onChange={(e) => patch({ keepAspect: e.target.checked })}
              className="size-3.5 accent-primary"
            />
            Keep aspect (centre-crop to fit)
          </label>
        </>
      )}
      {settings.mode === "oneSide" && (
        <>
          <SelectField
            id="resize-side"
            label="Which side"
            value={settings.side}
            options={[
              { value: "w", label: "Width" },
              { value: "h", label: "Height" },
            ]}
            onChange={(v) => patch({ side: v as "w" | "h" })}
          />
          <NumberField id="resize-side-px" label={settings.side === "w" ? "Width" : "Height"} value={settings.sidePx} min={1} onChange={(v) => patch({ sidePx: v })} suffix="px" />
        </>
      )}
      {settings.mode === "fit" && (
        <div className="grid grid-cols-2 gap-2">
          <NumberField id="resize-fit-w" label="Max width" value={settings.fitW} min={1} onChange={(v) => patch({ fitW: v })} suffix="px" />
          <NumberField id="resize-fit-h" label="Max height" value={settings.fitH} min={1} onChange={(v) => patch({ fitH: v })} suffix="px" />
        </div>
      )}
      <label className="flex items-center gap-2 text-[12px] font-semibold">
        <input
          type="checkbox"
          checked={settings.allowEnlarging}
          onChange={(e) => patch({ allowEnlarging: e.target.checked })}
          className="size-3.5 accent-primary"
        />
        Allow enlarging
      </label>

      <p className="text-[12px] leading-relaxed text-muted-foreground" role="status" data-testid="resize-target-note">
        {target.note
          ? target.note
          : `Result: ${target.width} × ${target.height} px (from the current ${plan.outputW} × ${plan.outputH}).`}
      </p>

      <ApplyRow
        onApply={applyResizeDraft}
        onReset={() => setDrafts({ resize: undefined })}
        applyLabel="APPLY"
        note="Resize is the document's output-size step — it applies after all composition and appearance layers."
      />
    </div>
  );
}

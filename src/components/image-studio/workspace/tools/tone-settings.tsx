"use client";

/**
 * FreeSeak Image Studio — the Tone panel (v1.15.01, wave V1.16).
 *
 * Levels + curves on a live histogram, driven as a DRAFT: sliders and
 * curve points update the preview through documentWithDrafts, Apply
 * commits ONE Tone layer. The histogram reads the CURRENT PREVIEW's
 * pixels (what you see is what it measures), the Auto button suggests
 * black/white points from the luma percentiles.
 */

import { useMemo, useState } from "react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { applyTone, autoLevelsFromHistogram, computeHistogram, histogramMean, type CurvePoint, type ToneSettings } from "@/lib/tone-engine";
import type { ToneLayer } from "@/image-studio/document/document-types";
import { ApplyRow, GroupHeading, SliderRow } from "../controls";
import { HistogramGraph } from "../histogram";
import { CurveEditor, type CurveChannel } from "../curve-editor";

const NEUTRAL: ToneSettings = {
  mode: "levels",
  levels: { inBlack: 0, inGamma: 1, inWhite: 255, outBlack: 0, outWhite: 255 },
  curve: { master: [], r: [], g: [], b: [] },
};

function readPreviewData(): Uint8ClampedArray | null {
  if (typeof window === "undefined") return null;
  const canvas = window.document.querySelector<HTMLCanvasElement>("[aria-label='Image preview']");
  if (!canvas || canvas.width === 0) return null;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  try {
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    return null;
  }
}

export function ToneSettingsPanel() {
  const drafts = useStudioDoc((s) => s.drafts);
  const setDrafts = useStudioDoc((s) => s.setDrafts);
  const applyToneDraft = useStudioDoc((s) => s.applyToneDraft);
  const clearDrafts = useStudioDoc((s) => s.clearDrafts);
  const document = useStudioDoc((s) => s.document);
  const draftRev = useStudioDoc((s) => s.draftRev);
  const previewSeq = useStudioDoc((s) => s.previewSeq);
  const compare = useStudioDoc((s) => s.compare);

  const committed = document?.layers.find((l): l is ToneLayer => l.type === "tone");
  const settings: ToneSettings = drafts.tone ?? committed?.settings ?? NEUTRAL;
  const hasLayer = Boolean(committed);

  /* the histogram of the current preview, re-read when rendering settles */
  const previewData = useMemo(() => {
    void draftRev;
    void previewSeq;
    if (compare) return null;
    return readPreviewData();
  }, [draftRev, previewSeq, compare]);

  /* the histogram AFTER the current settings — computed on a copy so the
     panel shows the honest outcome of the slider you are moving */
  const previewHist = useMemo(() => {
    if (!previewData) return null;
    const copy = new Uint8ClampedArray(previewData);
    applyTone(copy, copy.length / 4, 1, settings);
    return computeHistogram(copy, copy.length / 4, 1);
  }, [previewData, settings]);

  const patch = (p: Partial<ToneSettings>) =>
    setDrafts({ tone: { ...settings, ...p } });

  const setLevels = (p: Partial<ToneSettings["levels"]>) =>
    patch({ mode: "levels", levels: { ...settings.levels, ...p } });

  const setChannel = (channel: CurveChannel, points: CurvePoint[]) =>
    patch({ mode: "curve", curve: { ...settings.curve, [channel]: points } });

  const [channel, setChannelTab] = useState<CurveChannel>("master");

  const autoLevels = () => {
    if (!previewData) return;
    const hist = computeHistogram(previewData, previewData.length / 4, 1);
    setLevels(autoLevelsFromHistogram(hist));
  };

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-tone">
      <GroupHeading>Histogram</GroupHeading>
      <HistogramGraph data={previewData} />

      <GroupHeading>Mode</GroupHeading>
      <div className="flex gap-1.5">
        {(["levels", "curve"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => patch({ mode: m })}
            aria-pressed={settings.mode === m}
            className="flex-1 rounded-lg border border-border px-3 py-1.5 text-[12px] font-semibold text-muted-foreground transition aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          >
            {m === "levels" ? "Levels" : "Curves"}
          </button>
        ))}
      </div>

      {settings.mode === "levels" ? (
        <>
          <GroupHeading>Input range</GroupHeading>
          <SliderRow id="tone-black" label="Black point" value={settings.levels.inBlack} min={0} max={254} defaultValue={0} onChange={(v) => setLevels({ inBlack: Math.min(v, settings.levels.inWhite - 1) })} />
          <SliderRow id="tone-gamma" label="Gamma" value={Number(settings.levels.inGamma.toFixed(2))} min={0.1} max={3} step={0.05} defaultValue={1} onChange={(v) => setLevels({ inGamma: v })} />
          <SliderRow id="tone-white" label="White point" value={settings.levels.inWhite} min={1} max={255} defaultValue={255} onChange={(v) => setLevels({ inWhite: Math.max(v, settings.levels.inBlack + 1) })} />
          <GroupHeading>Output range</GroupHeading>
          <SliderRow id="tone-out-black" label="Output black" value={settings.levels.outBlack} min={0} max={255} defaultValue={0} onChange={(v) => setLevels({ outBlack: v })} />
          <SliderRow id="tone-out-white" label="Output white" value={settings.levels.outWhite} min={0} max={255} defaultValue={255} onChange={(v) => setLevels({ outWhite: v })} />
          <button
            type="button"
            onClick={autoLevels}
            className="mt-1 w-fit rounded-full border border-primary/40 bg-secondary px-3 py-1 text-[11.5px] font-bold text-secondary-foreground hover:border-primary"
            data-testid="studio-tone-auto"
          >
            Auto from histogram
          </button>
          {previewHist && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Luma mean after settings: {Math.round(histogramMean(previewHist.l, previewHist.total))} / 255.
            </p>
          )}
        </>
      ) : (
        <>
          <GroupHeading>Channel</GroupHeading>
          <div className="flex gap-1.5">
            {(["master", "r", "g", "b"] as CurveChannel[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChannelTab(c)}
                aria-pressed={channel === c}
                className="flex-1 rounded-lg border border-border px-2 py-1 text-[11.5px] font-bold uppercase text-muted-foreground transition aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
              >
                {c === "master" ? "RGB" : c}
              </button>
            ))}
          </div>
          <CurveEditor
            points={settings.curve[channel]}
            channel={channel}
            onChange={(points) => setChannel(channel, points)}
          />
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Click to add a point, drag to bend, double-click a point to remove. Empty curve = no change.
          </p>
        </>
      )}

      <ApplyRow
        onApply={applyToneDraft}
        onReset={() => (hasLayer ? setDrafts({ tone: { ...NEUTRAL } }) : clearDrafts())}
        applyLabel={hasLayer ? "Update Tone layer" : "Add Tone layer"}
        note="Preview updates live — Apply commits it as one reversible step. Switch modes before Apply to combine a levels pass with a curve."
      />
    </div>
  );
}

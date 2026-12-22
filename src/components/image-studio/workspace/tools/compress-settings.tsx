"use client";

/**
 * FreeSeak Image Studio — the Compress panel (v1.14.0).
 *
 * Compression is OUTPUT CONFIGURATION (section 12B): the panel edits
 * the document's export settings — quality or an exact-KB target — and
 * shows an honest estimate from a preview-resolution search, labelled
 * as an estimate (the real search runs on the full export). No visual
 * compression layer exists.
 *
 * v1.16.0 (reliability plan, task 2): the estimate is a job. Leaving
 * the panel stops one still running, the preview pixels go straight
 * back to the budget, and a result that arrives after the settings
 * moved on is dropped.
 */

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { startDocumentRender } from "@/image-studio/document/live-render";
import { exportFailureMessage, resolveExport } from "@/image-studio/export/export-manager";
import { PREVIEW_EDGE } from "@/image-studio/rendering/render-engine";
import { encodeCanvas } from "@/lib/image-pipeline";
import { ApplyRow, GroupHeading, NumberField, SelectField, SliderRow } from "../controls";

export function CompressSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const asset = useStudioDoc((s) => s.asset);
  const updateExportSettings = useStudioDoc((s) => s.updateExportSettings);
  const [estimating, setEstimating] = useState(false);
  const [estimate, setEstimate] = useState<number | null>(null);
  const estimateJob = useRef<{ cancel: (_reason?: string) => void } | null>(null);

  /* leaving the panel stops its estimate — nothing else is affected */
  useEffect(() => () => estimateJob.current?.cancel("panel-closed"), []);

  const s = document.exportSettings;
  const plan = resolveExport(document);
  const originalKB = Math.round(document.asset.fileSize / 1024);

  const runEstimate = async () => {
    if (estimating) return;
    const startedRevision = document.revision;
    setEstimating(true);
    try {
      const ticket = startDocumentRender(
        document,
        asset,
        { label: "Estimating output size", type: "thumbnail", policy: "live-preview", maxEdge: PREVIEW_EDGE },
        async (rendered, signal) => {
          /* the sample is encoded, never kept — the search for the real
             file size runs on the full export */
          const enc = await encodeCanvas(
            rendered.canvas,
            { mime: plan.mime, quality: plan.quality ?? 0.9 },
            signal,
          );
          return enc.blob.size;
        },
      );
      estimateJob.current = ticket;
      const bytes = await ticket.result;
      estimateJob.current = null;
      /* the settings moved on while it ran: that estimate describes a
         document that no longer exists */
      if (useStudioDoc.getState().document?.revision !== startedRevision) return;
      setEstimate(bytes);
    } catch (err) {
      estimateJob.current = null;
      /* cancelled: nothing to explain — the person (or the panel) asked */
      const message = exportFailureMessage(err);
      if (message) toast.error(message);
    } finally {
      setEstimating(false);
    }
  };

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-compress">
      <GroupHeading>Target</GroupHeading>
      <SelectField
        id="compress-format"
        label="Output format"
        value={s.format}
        options={[
          { value: "keep", label: "Keep original" },
          { value: "jpeg", label: "JPG" },
          { value: "webp", label: "WebP" },
          { value: "avif", label: "AVIF" },
          { value: "png", label: "PNG (lossless)" },
        ]}
        onChange={(v) => updateExportSettings({ format: v as typeof s.format, targetKB: v === "png" ? null : s.targetKB })}
      />

      {s.targetKB == null && plan.mime !== "image/png" && (
        <SliderRow
          id="compress-quality"
          label="Quality"
          value={s.qualityPct ?? 90}
          min={40}
          max={100}
          defaultValue={90}
          onChange={(v) => updateExportSettings({ qualityPct: v })}
        />
      )}

      {plan.mime !== "image/png" && (
        <>
          <NumberField
            id="compress-target"
            label="Exact target size"
            value={s.targetKB ?? ("" as const)}
            min={1}
            onChange={(v) => updateExportSettings({ targetKB: v >= 1 ? Math.round(v) : null })}
            suffix="KB"
          />
          {/* v1.16.12 (Part E4): the exact-KB problem chips — 10/20/50/100/200 KB
              answer the "image compressor to 10kb" queries one tap away; each
              chip also deep-links as ?kb=<n> on the tool's own page */}
          <div className="flex flex-wrap gap-1.5" data-testid="compress-kb-chips">
            {[10, 20, 50, 100, 200].map((kb) => (
              <button
                key={kb}
                type="button"
                onClick={() => updateExportSettings({ targetKB: kb })}
                aria-pressed={s.targetKB === kb}
                className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                  s.targetKB === kb
                    ? "border-primary bg-secondary text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40"
                }`}
                data-testid={`compress-kb-${kb}`}
              >
                {kb} KB
              </button>
            ))}
          </div>
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            The engine searches the quality ladder at export — and shrinks the
            dimensions only if even the floor quality can't fit.
          </p>
        </>
      )}

      <GroupHeading>Estimate</GroupHeading>
      <button
        type="button"
        onClick={() => void runEstimate()}
        disabled={estimating || plan.mime === "image/png"}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-primary/50 disabled:opacity-50"
        data-testid="compress-estimate-button"
      >
        {estimating ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
        {estimating ? "Estimating…" : "Estimate output size"}
      </button>
      <p className="text-[12px] leading-relaxed text-muted-foreground" role="status" data-testid="compress-estimate">
        {estimate != null
          ? `≈ ${(estimate / 1024).toFixed(0)} KB from a preview-resolution sample — the export searches the real file.`
          : `Original: ${originalKB} KB${plan.mime === "image/png" ? " · PNG is lossless — quality doesn't apply." : ""}`}
      </p>

      <ApplyRow
        onApply={() => updateExportSettings({})}
        applyLabel="Save as export setting"
        note="These settings drive the Export button in the header. Compression is a file operation — it never becomes a layer."
      />
    </div>
  );
}

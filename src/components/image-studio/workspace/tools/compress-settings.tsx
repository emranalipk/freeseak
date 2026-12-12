"use client";

/**
 * FreeSeak Image Studio — the Compress panel (v1.14.0).
 *
 * Compression is OUTPUT CONFIGURATION (section 12B): the panel edits
 * the document's export settings — quality or an exact-KB target — and
 * shows an honest estimate from a preview-resolution search, labelled
 * as an estimate (the real search runs on the full export). No visual
 * compression layer exists.
 */

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useStudioDoc, studioRenderer } from "@/image-studio/document/document-store";
import { estimateExportBytes, resolveExport } from "@/image-studio/export/export-manager";
import { ApplyRow, GroupHeading, NumberField, SelectField, SliderRow } from "../controls";

export function CompressSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const asset = useStudioDoc((s) => s.asset)!;
  const updateExportSettings = useStudioDoc((s) => s.updateExportSettings);
  const [estimating, setEstimating] = useState(false);
  const [estimate, setEstimate] = useState<number | null>(null);

  const s = document.exportSettings;
  const plan = resolveExport(document);
  const originalKB = Math.round(document.asset.fileSize / 1024);

  const runEstimate = async () => {
    setEstimating(true);
    try {
      const bytes = await estimateExportBytes(document, studioRenderer(), asset.img);
      setEstimate(bytes);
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
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            The engine searches the quality ladder at export — and shrinks the
            dimensions only if even the floor quality can't fit.
          </p>
        </>
      )}

      <GroupHeading>Estimate</GroupHeading>
      <button
        type="button"
        onClick={runEstimate}
        disabled={estimating || plan.mime === "image/png"}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-primary/50 disabled:opacity-50"
      >
        {estimating ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
        Estimate output size
      </button>
      <p className="text-[11.5px] leading-relaxed text-muted-foreground" role="status" data-testid="compress-estimate">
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

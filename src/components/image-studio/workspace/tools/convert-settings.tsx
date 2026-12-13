"use client";

/**
 * FreeSeak Image Studio — the Convert panel (v1.14.0).
 *
 * Format conversion is OUTPUT CONFIGURATION (section 12B): the panel
 * edits the document's export settings; the shared encode pipeline does
 * the work at export. Transparency behaviour is explained honestly —
 * the engine mates a white matte to JPG, PNG/WebP/AVIF keep alpha.
 */

import { useStudioDoc } from "@/image-studio/document/document-store";
import { resolveExport } from "@/image-studio/export/export-manager";
import { ApplyRow, GroupHeading, SelectField, SliderRow } from "../controls";

export function ConvertSettingsPanel() {
  const document = useStudioDoc((s) => s.document)!;
  const updateExportSettings = useStudioDoc((s) => s.updateExportSettings);
  const s = document.exportSettings;
  const plan = resolveExport(document);

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-convert">
      <GroupHeading>Output format</GroupHeading>
      <SelectField
        id="convert-format"
        label="Convert to"
        value={s.format}
        options={[
          { value: "keep", label: "Keep original" },
          { value: "jpeg", label: "JPG" },
          { value: "png", label: "PNG" },
          { value: "webp", label: "WebP" },
          { value: "avif", label: "AVIF" },
        ]}
        /* PNG is lossless: a size target kept from an earlier format
           can't apply to it (the document would refuse the change) */
        onChange={(v) => updateExportSettings({ format: v as typeof s.format, targetKB: v === "png" ? null : s.targetKB })}
      />

      {plan.mime !== "image/png" && s.format !== "png" && (
        <SliderRow
          id="convert-quality"
          label="Quality"
          value={s.qualityPct ?? 90}
          min={40}
          max={100}
          defaultValue={90}
          onChange={(v) => updateExportSettings({ qualityPct: v })}
        />
      )}

      <GroupHeading>Transparency</GroupHeading>
      <p className="text-[11.5px] leading-relaxed text-muted-foreground" role="status">
        {plan.mime === "image/jpeg"
          ? "JPG has no alpha channel — transparent areas export on a white matte."
          : s.format === "keep"
            ? "Keeping the original format: its transparency handling carries over."
            : "PNG, WebP and AVIF keep transparency."}
      </p>
      {plan.fellBack && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200">
          The original format can't be encoded here — exports fall back to PNG.
        </p>
      )}

      <ApplyRow
        onApply={() => updateExportSettings({})}
        applyLabel="Save as export setting"
        note="Conversion belongs to the shared output pipeline — Export applies it to the composed document."
      />
    </div>
  );
}

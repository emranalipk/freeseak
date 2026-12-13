"use client";

/**
 * FreeSeak Image Studio — the Privacy panel (v1.15.01, wave V1.18).
 *
 * The moat, in one panel: (1) the metadata inspector reads the opened
 * file's bytes locally and lists what the photo reveals — GPS, camera,
 * dates; (2) region redaction — blur / pixelate / blackout — draws on
 * the canvas overlay, previews live and commits as a Privacy layer whose
 * pixels the export BAKES IN (no reversible layer in the file); (3) the
 * honest export note: the re-encode strips every metadata payload.
 */

import { useCallback, useEffect, useState } from "react";
import { ScanFace, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { liveSource } from "@/image-studio/assets/asset-manager";
import { inspectImageMetadata, type MetadataReport } from "@/lib/metadata-inspector";
import type { PrivacyKind } from "@/lib/privacy-engine";
import { ApplyRow, GroupHeading, SliderRow } from "../controls";

const KINDS: { kind: PrivacyKind; label: string; hint: string }[] = [
  { kind: "blur", label: "Blur", hint: "Natural-looking cover for faces and backgrounds." },
  { kind: "pixelate", label: "Pixelate", hint: "Unmistakable cover — the classic mosaic." },
  { kind: "blackout", label: "Blackout", hint: "Solid cover for text: names, plates, account numbers." },
];

export function PrivacySettingsPanel() {
  const asset = useStudioDoc((s) => s.asset);
  const drafts = useStudioDoc((s) => s.drafts);
  const addPrivacyRegion = useStudioDoc((s) => s.addPrivacyRegion);
  const removePrivacyRegion = useStudioDoc((s) => s.removePrivacyRegion);
  const applyPrivacyDraft = useStudioDoc((s) => s.applyPrivacyDraft);
  const clearPrivacyDraft = useStudioDoc((s) => s.clearPrivacyDraft);
  const interaction = useStudioDoc((s) => s.interaction);
  const setInteraction = useStudioDoc((s) => s.setInteraction);
  const document = useStudioDoc((s) => s.document);

  const [report, setReport] = useState<MetadataReport | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [faces, setFaces] = useState<{ x: number; y: number; w: number; h: number }[] | null>(null);
  const brush = interaction.privacyBrush;
  const draftRegions = drafts.privacyRegions ?? [];
  const committedRegions = document?.layers
    .filter((l) => l.type === "privacy")
    .reduce((acc, l) => (l.type === "privacy" ? acc + l.regions.length : acc), 0) ?? 0;

  useEffect(() => {
    setInteraction({ mode: "privacy-region" });
    return () => setInteraction({ mode: "none" });
  }, [setInteraction]);

  const inspect = useCallback(() => {
    if (!asset) return;
    setInspecting(true);
    void asset.file
      .arrayBuffer()
      .then((buffer) => {
        setReport(inspectImageMetadata(new Uint8Array(buffer), asset.file.type || "image/png"));
      })
      .catch(() => setReport(null))
      .finally(() => setInspecting(false));
  }, [asset]);

  /* inspect + detect when the panel opens — deferred one tick so the
     state updates never run synchronously inside the effect */
  useEffect(() => {
    const timer = setTimeout(() => {
      inspect();
      /* the decoded pixels, or null once the asset was released */
      const source = liveSource(asset);
      const nav = navigator as Navigator & { FaceDetector?: unknown };
      if (!asset || !source || !nav.FaceDetector || typeof window === "undefined") return;
      try {
        const detector = new (nav.FaceDetector as new (
          _opts?: Record<string, unknown>,
        ) => { detect: (_src: HTMLImageElement) => Promise<{ boundingBox: DOMRectReadOnly }[]> })({ maxDetectedFaces: 8, fastMode: true });
        void detector
          .detect(source)
          .then((found) => {
            setFaces(
              found.map((f) => ({
                x: f.boundingBox.x / asset.width,
                y: f.boundingBox.y / asset.height,
                w: f.boundingBox.width / asset.width,
                h: f.boundingBox.height / asset.height,
              })),
            );
          })
          .catch(() => setFaces(null));
      } catch {
        setFaces(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [inspect, asset]);

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-privacy">
      <GroupHeading>What this photo reveals</GroupHeading>
      {inspecting && <p className="text-[11.5px] text-muted-foreground">Reading the file's bytes locally…</p>}
      {report && (
        <div className="rounded-lg border border-border bg-card p-2.5" data-testid="studio-privacy-report">
          <p className="flex items-start gap-1.5 text-[11.5px] font-semibold leading-relaxed">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            {report.summary}
          </p>
          {report.fields.length > 0 && (
            <ul className="mt-1.5 space-y-1">
              {report.fields.slice(0, 8).map((f, i) => (
                <li key={`${f.label}-${i}`} className="flex items-start justify-between gap-2 text-[11px] leading-relaxed">
                  <span className={f.sensitive ? "font-semibold text-foreground" : "text-muted-foreground"}>{f.label}</span>
                  <span className="min-w-0 truncate text-right text-muted-foreground">{f.value}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
            {report.unreadable
              ? "Container not parsed in-browser — the export still strips metadata by re-encoding from pixels."
              : "Every export re-encodes from pixels on your device: EXIF, GPS and thumbnails do not survive it."}
          </p>
        </div>
      )}
      {!report && !inspecting && (
        <p className="text-[11px] text-muted-foreground">
          The inspector could not parse this container in your browser — the export still removes metadata by re-encoding.
        </p>
      )}

      <GroupHeading>Redaction</GroupHeading>
      <div className="flex gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            onClick={() => setInteraction({ privacyBrush: { ...brush, kind: k.kind } })}
            aria-pressed={brush.kind === k.kind}
            className="flex-1 rounded-lg border border-border px-2 py-1.5 text-[12px] font-semibold text-muted-foreground transition hover:border-primary/50 hover:text-foreground aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          >
            {k.label}
          </button>
        ))}
      </div>
      <p className="text-[11px] leading-relaxed text-muted-foreground">{KINDS.find((k) => k.kind === brush.kind)!.hint}</p>
      <SliderRow id="privacy-strength" label="Strength" value={brush.strength} min={1} max={100} unit="%" defaultValue={60} onChange={(v) => setInteraction({ privacyBrush: { ...brush, strength: v } })} />
      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Drag a rectangle on the picture. Regions preview live and bake into the export pixels — nobody can un-blur the downloaded file.
      </p>
      {faces !== null && (
        <div className="rounded-lg border border-border bg-card p-2.5">
          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold">
            <ScanFace className="size-3.5 text-primary" aria-hidden />
            {faces.length === 0
              ? "On-device face detection found no faces — draw the regions yourself."
              : `On-device face detection found ${faces.length} face${faces.length === 1 ? "" : "s"} (the detection ran on this device):`}
          </p>
          {faces.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {faces.map((f, i) => (
                <Button
                  key={`face-${i}`}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[11px]"
                  onClick={() =>
                    addPrivacyRegion({
                      kind: brush.kind,
                      x: Math.max(0, f.x - f.w * 0.15),
                      y: Math.max(0, f.y - f.h * 0.15),
                      w: Math.min(1, f.w * 1.3),
                      h: Math.min(1, f.h * 1.3),
                      strength: brush.strength,
                    })
                  }
                >
                  Add face {i + 1} region
                </Button>
              ))}
            </div>
          )}
        </div>
      )}

      <GroupHeading>Regions</GroupHeading>
      {draftRegions.length > 0 && (
        <ul className="space-y-1">
          {draftRegions.map((r, i) => (
            <li key={`${r.kind}-${i}`} className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1 text-[11px]">
              <span className="font-semibold">
                {r.kind} · {Math.round(r.w * 100)}% × {Math.round(r.h * 100)}%
              </span>
              <button type="button" className="text-muted-foreground underline-offset-2 hover:underline" onClick={() => removePrivacyRegion(i)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {draftRegions.length === 0 && (
        <p className="text-[11px] text-muted-foreground">
          No uncommitted regions — {committedRegions > 0 ? `${committedRegions} already applied in layers.` : "drag on the picture to add one."}
        </p>
      )}

      <ApplyRow
        onApply={applyPrivacyDraft}
        onReset={clearPrivacyDraft}
        applyLabel="Apply redaction"
        note="Apply bakes the regions into a reversible STUDIO layer — while the exported FILE carries only the altered pixels."
      />
    </div>
  );
}

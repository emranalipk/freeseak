"use client";

/**
 * FreeSeak — Privacy Guard (v1.15.01, the standalone page — the moat).
 *
 * Two halves on one URL: the metadata inspector (reads the file's bytes
 * LOCALLY and lists GPS / camera / dates) and the redaction painter
 * (blur / pixelate / blackout rectangles baked into the export pixels).
 * The download re-encodes from pixels, so the exported file carries no
 * EXIF, no GPS and no thumbnails — privacy by architecture.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Loader2, ScanFace, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageDropZone } from "./image-drop";
import { GroupHeading, SliderRow } from "@/components/image-studio/workspace/controls";
import { inspectImageMetadata, type MetadataReport } from "@/lib/metadata-inspector";
import { applyPrivacyRegions, type PrivacyKind, type PrivacyRegion } from "@/lib/privacy-engine";
import { loadImageFile } from "@/lib/image-pipeline";
import { brandFilename, downloadBlob, outputFilename } from "./image-utils";

const KINDS: { kind: PrivacyKind; label: string }[] = [
  { kind: "blur", label: "Blur" },
  { kind: "pixelate", label: "Pixelate" },
  { kind: "blackout", label: "Blackout" },
];

export function PrivacyGuardTool() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const regionsRef = useRef<PrivacyRegion[]>([]);
  const rectRef = useRef<{ ax: number; ay: number } | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [report, setReport] = useState<MetadataReport | null>(null);
  const [kind, setKind] = useState<PrivacyKind>("blur");
  const [strength, setStrength] = useState(60);
  const [regionCount, setRegionCount] = useState(0);
  const [liveRect, setLiveRect] = useState<PrivacyRegion | null>(null);
  const [faces, setFaces] = useState<{ x: number; y: number; w: number; h: number }[] | null>(null);
  const [busy, setBusy] = useState(false);

  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const all = liveRect ? [...regionsRef.current, liveRect] : regionsRef.current;
    if (all.length > 0) {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyPrivacyRegions(imageData.data, canvas.width, canvas.height, all);
      ctx.putImageData(imageData, 0, 0);
    }
  }, [liveRect]);

  useEffect(() => {
    repaint();
  }, [repaint, ready, regionCount, strength, kind]);

  const onFiles = useCallback((files: File[]) => {
    const file = files.find((f) => f.type.startsWith("image/"));
    if (!file) return;
    setFileName(file.name);
    regionsRef.current = [];
    setRegionCount(0);
    void file
      .arrayBuffer()
      .then((buffer) => setReport(inspectImageMetadata(new Uint8Array(buffer), file.type || "image/png")))
      .catch(() => setReport(null));
    loadImageFile(file)
      .then((res) => {
        imgRef.current = res.img;
        setReady(true);
        /* on-device face suggestions when the browser offers the API */
        const nav = navigator as Navigator & { FaceDetector?: unknown };
        if (nav.FaceDetector) {
          try {
            const detector = new (nav.FaceDetector as new (_o?: Record<string, unknown>) => { detect: (_s: HTMLImageElement) => Promise<{ boundingBox: DOMRectReadOnly }[]> })({ maxDetectedFaces: 8, fastMode: true });
            detector
              .detect(res.img)
              .then((found) =>
                setFaces(
                  found.map((f) => ({
                    x: f.boundingBox.x / res.width,
                    y: f.boundingBox.y / res.height,
                    w: f.boundingBox.width / res.width,
                    h: f.boundingBox.height / res.height,
                  })),
                ),
              )
              .catch(() => setFaces(null));
          } catch {
            setFaces(null);
          }
        } else {
          setFaces(null);
        }
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "That image couldn't be opened."));
  }, []);

  const toNorm = (e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = toNorm(e);
    if (!p) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    rectRef.current = { ax: p.x, ay: p.y };
    setLiveRect({ kind, strength, x: p.x, y: p.y, w: 0, h: 0 });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const anchor = rectRef.current;
    const p = toNorm(e);
    if (!anchor || !p) return;
    setLiveRect({
      kind,
      strength,
      x: Math.min(anchor.ax, p.x),
      y: Math.min(anchor.ay, p.y),
      w: Math.abs(p.x - anchor.ax),
      h: Math.abs(p.y - anchor.ay),
    });
  };

  const onPointerUp = () => {
    const rect = liveRect;
    rectRef.current = null;
    setLiveRect(null);
    if (!rect || rect.w < 0.01 || rect.h < 0.01) return;
    regionsRef.current = [...regionsRef.current, rect];
    setRegionCount(regionsRef.current.length);
  };

  const addFace = (f: { x: number; y: number; w: number; h: number }) => {
    regionsRef.current = [
      ...regionsRef.current,
      { kind, strength, x: Math.max(0, f.x - f.w * 0.15), y: Math.max(0, f.y - f.h * 0.15), w: Math.min(1, f.w * 1.3), h: Math.min(1, f.h * 1.3) },
    ];
    setRegionCount(regionsRef.current.length);
  };

  const clearRegions = () => {
    regionsRef.current = [];
    setRegionCount(0);
    repaint();
  };

  const download = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !fileName) return;
    setBusy(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode-failed"))), "image/jpeg", 0.92),
      );
      downloadBlob(blob, brandFilename(outputFilename(fileName, "-private", "image/jpeg")));
      toast.success("Saved — pixels only: the export carries no EXIF, GPS or thumbnails.");
    } catch {
      toast.error("The download couldn't be built — try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4" data-testid="privacy-tool">
      {!ready && <ImageDropZone onFiles={onFiles} />}

      {ready && (
        <>
          {report && (
            <div className="rounded-2xl border border-border bg-card p-4" data-testid="privacy-report">
              <p className="flex items-start gap-2 text-[13px] font-semibold leading-relaxed">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                {report.summary}
              </p>
              {report.fields.length > 0 && (
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {report.fields.slice(0, 10).map((f, i) => (
                    <li key={`${f.label}-${i}`} className="flex items-start justify-between gap-2 text-[12px] leading-relaxed">
                      <span className={f.sensitive ? "font-semibold" : "text-muted-foreground"}>{f.label}</span>
                      <span className="min-w-0 truncate text-right text-muted-foreground">{f.value}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                {report.unreadable
                  ? "This container can't be parsed in-browser — the export still strips metadata by re-encoding from pixels."
                  : "The list above comes from parsing your file's bytes in this tab. Nothing was uploaded to read it."}
              </p>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
            <figure className="overflow-hidden rounded-2xl border border-border bg-muted/40 p-3">
              <canvas
                ref={canvasRef}
                className="block max-h-[60vh] w-auto max-w-full cursor-crosshair touch-none"
                aria-label="Redaction canvas"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
              />
            </figure>
            <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card p-4">
              <GroupHeading>Redaction kind</GroupHeading>
              <div className="flex gap-1.5">
                {KINDS.map((k) => (
                  <Button key={k.kind} type="button" variant="outline" size="sm" className="flex-1" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}>
                    {k.label}
                  </Button>
                ))}
              </div>
              <SliderRow id="pg-strength" label="Strength" value={strength} min={1} max={100} unit="%" defaultValue={60} onChange={setStrength} />

              {faces !== null && (
                <>
                  <GroupHeading>Detected faces (on-device)</GroupHeading>
                  {faces.length === 0 ? (
                    <p className="text-[11.5px] text-muted-foreground">No faces found — drag regions yourself.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {faces.map((f, i) => (
                        <Button key={`f-${i}`} type="button" variant="secondary" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => addFace(f)}>
                          <ScanFace className="size-3" aria-hidden /> Face {i + 1}
                        </Button>
                      ))}
                    </div>
                  )}
                </>
              )}

              <GroupHeading>Regions</GroupHeading>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[12px] font-bold">{regionCount}</span>
                <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={clearRegions} disabled={regionCount === 0}>
                  <Trash2 className="size-3" aria-hidden /> Clear all
                </Button>
              </div>

              <Button type="button" className="mt-1 gap-1.5" onClick={() => void download()} disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
                Download private JPG
              </Button>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Redaction alters the pixels themselves — there is no layer to switch off in the exported file, and the
                re-encode strips every metadata payload.
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" className="w-fit" onClick={() => { setReady(false); setFileName(null); setReport(null); setFaces(null); imgRef.current = null; regionsRef.current = []; setRegionCount(0); }}>
            Check another photo
          </Button>
        </>
      )}
    </div>
  );
}

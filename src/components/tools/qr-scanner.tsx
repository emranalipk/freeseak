"use client";

/**
 * QR Scanner — decode a QR code on the device. Upload a photo or screenshot
 * of a code, or point the camera at one; jsQR reads the pixels on a canvas
 * and nothing ever leaves the browser. The decoded text is shown with a
 * friendly label (link, Wi-Fi, contact card …) so people can check what a
 * code hides BEFORE scanning it with their phone — QR codes are a common
 * way to disguise links, and this tool reads without opening anything.
 *
 * v1.4.0 adds the QR Doctor: when a photo resists the plain decode, a
 * repair ladder re-reads it at larger scales and with per-pixel contrast
 * restoration and thresholding, and a damaged-but-readable code can be
 * re-encoded into a clean, fresh QR right here. Every decoded link also
 * gets a local safety check — unencrypted http, punycode look-alike
 * domains, "@"-in-address tricks and raw IP hosts — computed from the text
 * alone, no lookups, nothing sent anywhere.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  ScanLine,
  ShieldAlert,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadBlob, imageErrorMessage, loadImageFile } from "./image-utils";
import { classifyQrContent, type QrContentClass } from "@/lib/qr-payloads";
import { DEFAULT_STYLE, renderQrCanvas } from "@/lib/qr-style";
import { buildDesignHref } from "@/lib/qr-design-link";

interface ScanResult {
  raw: string;
  kind: string;
  label: string;
}

interface SafetyNote {
  level: "danger" | "warn";
  text: string;
}

/** decode an ImageData buffer — null when no code is found */
function decodeImageData(
  data: ImageData,
  attempts: "attemptBoth" | "dontInvert",
): string | null {
  const res = jsQR(data.data, data.width, data.height, {
    inversionAttempts: attempts,
  });
  return res?.data ?? null;
}

/* ---- the QR Doctor's repair ladder --------------------------------------- */

/** grayscale → hard threshold; pixels below t go black, the rest white */
function thresholdInPlace(d: Uint8ClampedArray, t: number) {
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    const v = lum < t ? 0 : 255;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
}

/** grayscale → stretch the darkest to black and the brightest to white;
    rescues washed-out photos and faint screenshots */
function stretchInPlace(d: Uint8ClampedArray) {
  let min = 255;
  let max = 0;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  const range = max - min;
  if (range < 8) return; /* already flat — stretching adds nothing */
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    const v = Math.round(((lum - min) / range) * 255);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
}

/**
 * The repair ladder: re-read the image at up to 2.4× its size and through
 * contrast restoration and three hard thresholds — the classic rescues for
 * blurry photos, faint screenshots and low-contrast prints. Returns the
 * decoded text and the strategy that worked, or null when nothing reads.
 */
function repairDecode(
  img: CanvasImageSource,
  width: number,
  height: number,
): { raw: string; strategy: string } | null {
  const base = Math.max(width, height);
  const scales = [1, 1.5, 2.25]
    .map((s) => Math.min(s, 2400 / base))
    .filter((s) => s > 0.99);
  const variants: { label: string; apply: (_d: Uint8ClampedArray) => void }[] = [
    { label: "re-read", apply: () => undefined },
    { label: "contrast restored", apply: (d) => stretchInPlace(d) },
    { label: "thresholded dark", apply: (d) => thresholdInPlace(d, 96) },
    { label: "thresholded mid", apply: (d) => thresholdInPlace(d, 128) },
    { label: "thresholded light", apply: (d) => thresholdInPlace(d, 160) },
  ];
  for (const s of scales) {
    const w = Math.max(1, Math.round(width * s));
    const h = Math.max(1, Math.round(height * s));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = s > 1;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, w, h);
    for (const variant of variants) {
      const imageData = ctx.getImageData(0, 0, w, h);
      variant.apply(imageData.data);
      ctx.putImageData(imageData, 0, 0);
      const raw = decodeImageData(
        ctx.getImageData(0, 0, w, h),
        "attemptBoth",
      );
      if (raw) {
        const scaleLabel = s > 1 ? ` at ${s}× scale` : "";
        return { raw, strategy: `${variant.label}${scaleLabel}` };
      }
    }
  }
  return null;
}

/* ---- the local safety check ----------------------------------------------- */

/**
 * What the decoded text itself reveals — no network, no lookups, just the
 * string on the page. It flags the tricks that matter before a person
 * opens anything: browser-executing schemes, unencrypted links, "@"
 * authority tricks, punycode look-alike domains and raw IP hosts.
 */
function safetyHints(raw: string): SafetyNote[] {
  const v = raw.trim();
  const out: SafetyNote[] = [];
  if (/^(javascript|data|vbscript):/i.test(v)) {
    out.push({
      level: "danger",
      text: "This code runs browser code or opens an embedded blob — not a normal website. Do not open it.",
    });
    return out;
  }
  if (/^http:\/\//i.test(v)) {
    out.push({
      level: "warn",
      text: "Unencrypted link (http://) — anything you read or type on that page travels the network in the open.",
    });
  }
  try {
    const u = new URL(v);
    if (u.protocol === "http:" || u.protocol === "https:") {
      if (u.username || u.password) {
        out.push({
          level: "warn",
          text: `The address carries a “@” trick — browsers open ${u.hostname}, not the text in front of the @. Double-check it.`,
        });
      }
      if (/xn--/i.test(u.hostname)) {
        out.push({
          level: "warn",
          text: "The domain uses punycode (xn--…) — look-alike characters are a classic phishing trick. Read the address character by character.",
        });
      }
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname)) {
        out.push({
          level: "warn",
          text: "The link points at a raw IP address instead of a named domain — common in shady links.",
        });
      }
    }
  } catch {
    /* not a URL — nothing to check */
  }
  return out;
}

export function QrScanner() {
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const [repaired, setRepaired] = useState<string | null>(null);
  const [cleanUrl, setCleanUrl] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  /* leaving the page must release the camera */
  useEffect(() => stopCamera, [stopCamera]);

  const showResult = (raw: string, klass: QrContentClass) => {
    setResult({ raw, kind: klass.kind, label: klass.label });
    setRepaired(null);
    setCleanUrl("");
    setError("");
    toast.success("QR code decoded", {
      description:
        "Read on your device — the code's contents never left your browser.",
    });
  };

  /* decode from an uploaded image, downscaled to ≤1280px for speed */
  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    stopCamera();
    setResult(null);
    setRepaired(null);
    setCleanUrl("");
    setError("");
    try {
      const { img, width, height } = await loadImageFile(file);
      const scale = Math.min(1, 1280 / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("no-canvas");
      ctx.drawImage(img, 0, 0, w, h);
      const raw = decodeImageData(ctx.getImageData(0, 0, w, h), "attemptBoth");
      if (raw) {
        showResult(raw, classifyQrContent(raw));
        return;
      }
      /* the plain read failed — run the repair ladder before giving up */
      const repairedRes = repairDecode(img, w, h);
      if (repairedRes) {
        const klass = classifyQrContent(repairedRes.raw);
        setResult({ raw: repairedRes.raw, kind: klass.kind, label: klass.label });
        setRepaired(repairedRes.strategy);
        setError("");
        toast.success("Recovered a damaged or blurry code", {
          description: `Read after ${repairedRes.strategy} — on your device only.`,
        });
        return;
      }
      setError(
        "No QR code found in that image — try a sharper photo with the code filling more of the frame. The repair ladder already tried larger scales and contrast fixes.",
      );
    } catch (err) {
      setError(imageErrorMessage(err));
    }
  };

  /* decode from the live camera — frames stay on the device */
  const startCamera = async () => {
    setError("");
    setResult(null);
    setRepaired(null);
    setCleanUrl("");
    setManual("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        "This browser can't open the camera here — use the photo upload instead (the camera needs a secure HTTPS page).",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      /* one frame later the <video> exists and the stream can attach */
      setCameraActive(true);
      await new Promise<void>((res) => requestAnimationFrame(() => res()));
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d", { willReadFrequently: true });
      if (!video || !canvas || !ctx) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const tick = () => {
        if (!streamRef.current) return; /* stopped */
        if (video.readyState >= 2 && video.videoWidth > 0) {
          const w = video.videoWidth;
          const h = video.videoHeight;
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(video, 0, 0, w, h);
          const raw = decodeImageData(
            ctx.getImageData(0, 0, w, h),
            "dontInvert",
          );
          if (raw) {
            stopCamera();
            showResult(raw, classifyQrContent(raw));
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setCameraActive(false);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (err instanceof DOMException && err.name === "NotAllowedError") {
        setError(
          "Camera permission was denied — allow it in your browser and try again, or scan from a photo instead.",
        );
      } else {
        setError(
          "Could not open the camera — scan from a photo or screenshot instead.",
        );
      }
    }
  };

  const copyResult = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.raw);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Could not copy — select the text and copy it by hand.");
    }
  };

  /* the QR Doctor's second half: re-encode a damaged-but-readable code into
     a fresh, clean QR that rescans reliably */
  const makeClean = () => {
    if (!result) return;
    try {
      const { canvas } = renderQrCanvas({
        payload: result.raw,
        ecc: "M",
        marginModules: 2,
        sizePx: 512,
        style: { ...DEFAULT_STYLE },
      });
      setCleanUrl(canvas.toDataURL("image/png"));
      toast.success("A clean code is ready", {
        description:
          "Re-encoded fresh from the decoded text — it rescans reliably even if the original was blurry.",
      });
    } catch {
      toast.error("That payload is too long to re-encode — copy the text instead.");
    }
  };

  const downloadClean = () => {
    if (!cleanUrl) return;
    try {
      const base64 = cleanUrl.split(",")[1] ?? "";
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      downloadBlob(
        new Blob([bytes], { type: "image/png" }),
        "freeseak-qr-repaired.png",
      );
      toast.success("Clean code downloaded", {
        description: "Generated on your device — it never left your browser.",
      });
    } catch {
      toast.error("Could not save the PNG — try again.");
    }
  };

  const isLink =
    result &&
    (result.kind === "link" ||
      result.kind === "whatsapp" ||
      result.kind === "telegram" ||
      result.kind === "zoom" ||
      result.kind === "location");

  const hints = result ? safetyHints(result.raw) : [];

  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_1.1fr]">
      {/* result */}
      <div className="flex flex-col gap-2.5">
        <div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-border bg-card p-4">
          <video
            ref={videoRef}
            playsInline
            muted
            className={
              cameraActive
                ? "h-full w-full rounded-lg object-cover"
                : "hidden"
            }
          />
          {!cameraActive && result && (
            <div className="flex h-full w-full flex-col justify-center gap-3">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-mint/45 bg-mint/5 px-3 py-1 text-[11.5px] font-semibold text-mint-deep dark:text-mint">
                <ScanLine className="size-3.5" aria-hidden="true" />
                {result.label}
              </span>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-border bg-background p-3 text-[12.5px] leading-relaxed text-foreground">
                {result.raw}
              </pre>
            </div>
          )}
          {!cameraActive && !result && (
            <div className="flex h-full w-full items-center justify-center rounded-xl border-[1.6px] border-dashed border-border text-center">
              <p className="px-6 text-[13px] font-medium text-muted-foreground">
                {error
                  ? error
                  : "Upload a photo of a QR code — or open the camera — and what it hides appears here."}
              </p>
            </div>
          )}
        </div>
        {repaired && (
          <p className="inline-flex items-start gap-1.5 text-[12px] font-semibold leading-relaxed text-mint-deep dark:text-mint">
            <Wand2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            Recovered by the QR Doctor — read after {repaired}.
          </p>
        )}
        {hints.length > 0 && (
          <div className="flex flex-col gap-1.5">
            {hints.map((h, i) => (
              <p
                key={i}
                className={`inline-flex items-start gap-1.5 text-[12px] font-medium leading-relaxed ${
                  h.level === "danger" ? "text-destructive" : "text-amber-600 dark:text-amber-400"
                }`}
              >
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {h.text}
              </p>
            ))}
          </div>
        )}
        {result && (
          <div className="flex gap-2.5">
            <Button type="button" onClick={copyResult} className="flex-1">
              <Copy className="size-4" aria-hidden="true" />
              Copy text
            </Button>
            {isLink && (
              <a
                href={result.raw}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-input bg-transparent px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-accent"
              >
                <ExternalLink className="size-4" aria-hidden="true" />
                Open link
              </a>
            )}
            <Button type="button" variant="outline" onClick={makeClean} className="flex-1">
              <Wand2 className="size-4" aria-hidden="true" />
              Clean QR
            </Button>
          </div>
        )}
        {result && (
          /* the handoff: the decoded text rides in a design link, so the
             generator opens with it ready to restyle and re-export. v1.6.1:
             the design travels after the # sign — the decoded content of a
             scanned code is never sent to any server in the address. */
          <a
            href={buildDesignHref("/tools/qr-generator", { v: 1, m: "link", d: result.raw })}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-input bg-transparent px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-accent"
          >
            <QrCode className="size-4" aria-hidden="true" />
            Open in Generator — restyle this code
          </a>
        )}
        {cleanUrl && (
          <div className="flex flex-col gap-2 rounded-xl border border-border bg-card/40 p-3">
            <p className="text-[12.5px] font-semibold text-foreground">
              Freshly re-encoded — test-scan it with a phone:
            </p>
            <img
              src={cleanUrl}
              alt="Clean regenerated QR code"
              className="mx-auto size-44 rounded-lg border border-border bg-white p-2"
            />
            <Button type="button" variant="outline" onClick={downloadClean}>
              <Download className="size-4" aria-hidden="true" />
              Download the clean code
            </Button>
          </div>
        )}
        {result && (
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            Check the content before acting on it — QR codes are a common way
            to disguise links. This reader never opens anything itself; the
            safety notes above come from the text alone.
          </p>
        )}
      </div>

      {/* controls */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-scanner-file">Photo of a QR code</Label>
          <Input
            id="qr-scanner-file"
            type="file"
            accept="image/*,.heic,.heif"
            onChange={(e) => void handleFile(e.target.files?.[0])}
            className="text-[12.5px] text-muted-foreground"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-scanner-camera">Or scan with the camera</Label>
          {cameraActive ? (
            <Button
              type="button"
              variant="outline"
              onClick={stopCamera}
              id="qr-scanner-camera"
            >
              <CameraOff className="size-4" aria-hidden="true" />
              Stop camera
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={() => void startCamera()}
              id="qr-scanner-camera"
            >
              <Camera className="size-4" aria-hidden="true" />
              Open camera
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-scanner-manual">
            Or paste encoded text to classify it
          </Label>
          <Input
            id="qr-scanner-manual"
            value={manual}
            onChange={(e) => {
              const v = e.target.value;
              setManual(v);
              stopCamera();
              if (v.trim()) {
                showResult(v, classifyQrContent(v));
              } else {
                setResult(null);
                setRepaired(null);
                setCleanUrl("");
                setError("");
              }
            }}
            placeholder="WIFI:T:WPA;S:… or any encoded text"
            autoComplete="off"
            className="font-mono text-[12.5px]"
          />
        </div>

        <p className="mt-auto text-[12px] leading-relaxed text-muted-foreground">
          Tip: screenshots work great — photograph the code with another device
          or grab a screenshot and upload it here. Blurry or faint codes get
          the QR Doctor's repair ladder automatically. The camera decodes
          frames live on your device; no video ever leaves the browser.
        </p>
      </div>

      {/* scratch canvas for frame decoding — never displayed */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
    </div>
  );
}

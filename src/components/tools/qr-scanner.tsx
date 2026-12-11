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
 *
 * v1.9.0 mobile camera repair. The camera now runs through an explicit
 * state machine (idle → starting → active, with denied / in-use /
 * unsupported / error as first-class states), so the tool never sits on a
 * permanently loading screen. What changed and why:
 *   - The site-wide Permissions-Policy was `camera=()`, which blocked the
 *     camera for OUR OWN pages (the real root cause of "the scanner never
 *     opens the camera"); it is now `camera=(self)` (scripts/seo-mode.mjs).
 *   - The rear camera is requested with an EXACT facingMode first; only if
 *     the device reports no such lens do we fall back — and the fallback is
 *     announced on screen, never silent (a phone with one lens gets told
 *     the selfie camera is in use instead of a mysterious mirror image).
 *   - The <video> gets `muted`/`playsInline` set as DOM properties too
 *     (React's muted prop does not always reach the attribute iOS Safari
 *     checks).
 *   - Permission denial, a camera held by another app and unsupported /
 *     insecure contexts each get their own message with a Retry action and
 *     the photo upload is always offered as the way forward.
 *   - Front/rear switching where the device exposes more than one camera.
 *   - The stream is stopped when scanning ends, when the camera is
 *     switched and on unmount.
 *
 * v1.9.1 (Correction B) — reliable startup. The attach/play sequence moved
 * into src/lib/camera-session.ts (testable, bounded, cancellable). What the
 * component now guarantees:
 *   - `active` is set ONLY after the session confirms real frame readiness
 *     (readyState ≥ 2 with videoWidth/videoHeight > 0) AND video.play()
 *     succeeded — a first play() failure runs the bounded metadata
 *     recovery and retries EXACTLY once; a second failure is a real error
 *     state with full stream cleanup, never silently ignored (the v1.9.0
 *     code swallowed it and could show "Looking for a code" over a dead
 *     video);
 *   - every readiness wait is event-driven with a bounded timeout, so a
 *     missing `loadedmetadata` cannot stall startup forever;
 *   - a generation guard (attemptRef) makes repeated Retry/switch presses
 *     and Stop-during-startup safe: a stale attempt stops its own tracks
 *     and emits nothing, so it can never overwrite a newer attempt;
 *   - the <video> element is mounted from the start and is visible during
 *     `starting`, so attach/play never waits on a render cycle — no
 *     circular dependency between rendering and camera activation.
 *   The startup sequence itself (request → attach → readiness → play →
 *   confirm frames) is documented in src/lib/camera-session.ts.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  QrCode,
  ScanLine,
  ShieldAlert,
  SwitchCamera,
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
import { runCameraStartup } from "@/lib/camera-session";

interface ScanResult {
  raw: string;
  kind: string;
  label: string;
}

interface SafetyNote {
  level: "danger" | "warn";
  text: string;
}

/** every state the camera can be in — each one has its own screen */
type CameraState =
  | "idle" /* no camera started yet */
  | "starting" /* getUserMedia in flight — permission prompt may be up */
  | "active" /* stream attached, frames decoding */
  | "denied" /* permission refused (NotAllowedError) */
  | "inuse" /* camera held by another app/tab (NotReadableError) */
  | "unsupported" /* no getUserMedia, or an insecure (non-HTTPS) page */
  | "error"; /* anything else: NotFoundError, hardware hiccup … */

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

/* ---- camera error mapping --------------------------------------------------
   Moved to src/lib/camera-session.ts in v1.9.1 so the getUserMedia →
   state/message mapping is unit-testable (scripts/test-camera-session.ts);
   the component imports cameraFailure() from there. */

export function QrScanner() {
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const [cameraState, setCameraState] = useState<CameraState>("idle");
  const [cameraError, setCameraError] = useState("");
  const [cameraNotice, setCameraNotice] = useState("");
  const [canSwitch, setCanSwitch] = useState(false);
  const [repaired, setRepaired] = useState<string | null>(null);
  const [cleanUrl, setCleanUrl] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const facingRef = useRef<"environment" | "user">("environment");
  /* v1.9.1: generation guard — bumped by stopCamera and by every new
     beginScan. Any in-flight startup whose generation no longer matches
     is stale: it cleans up its own stream and emits nothing, so a late
     async attempt can never overwrite a newer one (and repeated Retry
     presses can never stack streams). */
  const attemptRef = useRef(0);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    attemptRef.current += 1; /* invalidates any in-flight startup attempt */
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    stopTracks();
    setCameraState("idle");
    setCameraNotice("");
    setCanSwitch(false);
  }, [stopTracks]);

  /* leaving the page must release the camera (and invalidate attempts) */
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

  /**
   * Start (or restart) the camera facing `mode`. The request → attach →
   * readiness → play → confirm sequence lives in camera-session.ts; this
   * wrapper owns the React state, the generation guard and the decode
   * loop. `active` is set only when the session reports a ready, playing,
   * frame-producing video.
   */
  const beginScan = useCallback(
    async (mode: "environment" | "user") => {
      setError("");
      setResult(null);
      setRepaired(null);
      setCleanUrl("");
      setManual("");
      setCameraNotice("");
      setCameraError("");
      facingRef.current = mode;

      const unsupported = (why: string) => {
        setCameraState("unsupported");
        setCameraError(why);
      };

      if (typeof window !== "undefined" && window.isSecureContext === false) {
        unsupported(
          "The camera only works on a secure (HTTPS) page, and this page isn't one. Scan from a photo or screenshot below — it reads the same codes.",
        );
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        unsupported(
          "This browser doesn't offer camera access to web pages (it needs a modern browser on a secure HTTPS page). Scan from a photo or screenshot below — it reads the same codes.",
        );
        return;
      }

      /* fresh attempt: invalidate any in-flight one, then tear down the
         previous capture so repeated Retry never stacks streams */
      attemptRef.current += 1;
      const gen = attemptRef.current;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      stopTracks();
      setCameraState("starting");

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d", { willReadFrequently: true });

      await runCameraStartup({
        mode,
        getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
        video: videoRef.current,
        isCancelled: () => gen !== attemptRef.current,
        enumerateDevices: () => navigator.mediaDevices.enumerateDevices(),
        onEvent: (evt) => {
          if (evt.type === "notice") {
            setCameraNotice(evt.text);
            return;
          }
          if (evt.type === "failure") {
            setCameraState(evt.state);
            setCameraError(evt.message);
            return;
          }
          /* ready — the video is attached, playing and producing frames */
          streamRef.current = evt.stream;
          setCanSwitch(evt.canSwitch);
          setCameraState("active");
          if (!canvas || !ctx) {
            /* preview works; without the scratch canvas there is nothing
               to decode into — stop cleanly instead of half-running */
            stopCamera();
            return;
          }
          const video = videoRef.current;
          const tick = () => {
            if (gen !== attemptRef.current || !streamRef.current) return; /* stopped/stale */
            if (video && video.readyState >= 2 && video.videoWidth > 0) {
              const w = video.videoWidth;
              const h = video.videoHeight;
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);
              const raw = decodeImageData(ctx.getImageData(0, 0, w, h), "dontInvert");
              if (raw) {
                stopCamera();
                showResult(raw, classifyQrContent(raw));
                return;
              }
            }
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        },
      });
    },
    [stopCamera, stopTracks],
  );

  const switchCamera = () => {
    const next = facingRef.current === "environment" ? "user" : "environment";
    void beginScan(next);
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

  const cameraActive = cameraState === "active";
  const cameraBlocked =
    cameraState === "denied" || cameraState === "inuse" || cameraState === "error";

  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_1.1fr]">
      {/* result / camera */}
      <div className="flex flex-col gap-2.5">
        <div className="relative flex aspect-square w-full items-center justify-center rounded-2xl border border-border bg-card p-4">
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label="Live camera preview"
            /* visible from `starting` on: the startup sequence attaches and
               plays the stream while the starting panel is overlaid — no
               render/attach circular dependency (v1.9.1 Correction B-D) */
            className={
              cameraState === "starting" || cameraActive
                ? "h-full w-full rounded-lg object-cover"
                : "hidden"
            }
          />
          {cameraActive && (
            <p className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full border border-navy/20 bg-background/90 px-3 py-1 text-[11.5px] font-semibold text-navy dark:text-secondary-foreground">
              <ScanLine
                className="size-3.5 animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              Looking for a code — hold the camera steady
            </p>
          )}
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
          {!cameraActive && !result && cameraState === "starting" && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl border-[1.6px] border-dashed border-border text-center">
              <Loader2
                className="size-7 animate-spin motion-reduce:animate-none text-muted-foreground"
                aria-hidden="true"
              />
              <p className="px-6 text-[13px] font-medium text-muted-foreground">
                Starting the camera — allow access if your browser asks.
              </p>
            </div>
          )}
          {!cameraActive && !result && cameraBlocked && (
            <div className="flex h-full w-full flex-col justify-center gap-3 rounded-xl border-[1.6px] border-dashed border-border text-center">
              <p className="px-6 text-[12.5px] font-medium leading-relaxed text-muted-foreground">
                {cameraError}
              </p>
            </div>
          )}
          {!cameraActive && !result && cameraState === "unsupported" && (
            <div className="flex h-full w-full flex-col justify-center gap-3 rounded-xl border-[1.6px] border-dashed border-border text-center">
              <p className="px-6 text-[12.5px] font-medium leading-relaxed text-muted-foreground">
                {cameraError}
              </p>
            </div>
          )}
          {!cameraActive && !result && cameraState === "idle" && (
            <div className="flex h-full w-full items-center justify-center rounded-xl border-[1.6px] border-dashed border-border text-center">
              <p className="px-6 text-[13px] font-medium text-muted-foreground">
                {error
                  ? error
                  : "Upload a photo of a QR code — or start the camera — and what it hides appears here."}
              </p>
            </div>
          )}
        </div>
        {cameraNotice && (
          <p className="text-[12px] font-medium leading-relaxed text-amber-600 dark:text-amber-400">
            {cameraNotice}
          </p>
        )}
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
          <div className="flex gap-2.5">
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
                disabled={cameraState === "starting"}
                onClick={() => void beginScan("environment")}
                id="qr-scanner-camera"
              >
                {cameraState === "starting" ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Camera className="size-4" aria-hidden="true" />
                )}
                {cameraState === "starting" ? "Starting…" : cameraBlocked ? "Retry camera" : "Start camera"}
              </Button>
            )}
            {cameraActive && canSwitch && (
              <Button
                type="button"
                variant="outline"
                onClick={switchCamera}
                aria-label="Switch between front and rear camera"
              >
                <SwitchCamera className="size-4" aria-hidden="true" />
                Switch
              </Button>
            )}
          </div>
          {cameraState === "unsupported" && (
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              No camera access here — the photo upload above scans the same codes.
            </p>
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

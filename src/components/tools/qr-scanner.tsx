"use client";

/**
 * QR Scanner — decode a QR code on the device. Upload a photo or screenshot
 * of a code, or point the camera at one; jsQR reads the pixels on a canvas
 * and nothing ever leaves the browser. The decoded text is shown with a
 * friendly label (link, Wi-Fi, contact card …) so people can check what a
 * code hides BEFORE scanning it with their phone — QR codes are a common
 * way to disguise links, and this tool reads without opening anything.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, CameraOff, Copy, ExternalLink, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { imageErrorMessage, loadImageFile } from "./image-utils";
import { classifyQrContent, type QrContentClass } from "@/lib/qr-payloads";

interface ScanResult {
  raw: string;
  kind: string;
  label: string;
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

export function QrScanner() {
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const [manual, setManual] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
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
      const raw = decodeImageData(
        ctx.getImageData(0, 0, w, h),
        "attemptBoth",
      );
      if (raw) {
        showResult(raw, classifyQrContent(raw));
      } else {
        setError(
          "No QR code found in that image — try a sharper photo with the code filling more of the frame.",
        );
      }
    } catch (err) {
      setError(imageErrorMessage(err));
    }
  };

  /* decode from the live camera — frames stay on the device */
  const startCamera = async () => {
    setError("");
    setResult(null);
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

  const isLink =
    result &&
    (result.kind === "link" ||
      result.kind === "whatsapp" ||
      result.kind === "location");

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
          </div>
        )}
        {result && (
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            Check the content before acting on it — QR codes are a common way
            to disguise links. This reader never opens anything for you.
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
          or grab a screenshot and upload it here. The camera decodes frames
          live on your device; no video ever leaves the browser.
        </p>
      </div>

      {/* scratch canvas for frame decoding — never displayed */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
    </div>
  );
}

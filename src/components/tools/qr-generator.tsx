"use client";

/**
 * QR Generator — static QR codes for links/text, Wi-Fi, contact cards,
 * e-mail, SMS, phone calls, WhatsApp chats, map locations, calendar
 * events, crypto payments and UPI payments, with an optional logo baked
 * into the middle (error correction rises to High so the code still
 * scans) and an optional caption drawn under the code in the PNG/JPG
 * exports. Everything is drawn on the device; the `qrcode` library does
 * the encoding, a canvas does the logo and caption.
 */

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Download, ImageDown, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { downloadBlob, imageErrorMessage, loadImageFile } from "./image-utils";
import {
  buildCalendarPayload,
  buildCryptoPayload,
  buildEmailPayload,
  buildLocationPayload,
  buildPhonePayload,
  buildSmsPayload,
  buildUpiPayload,
  buildVCardPayload,
  buildWhatsAppPayload,
  buildWifiPayload,
  contrastVerdict,
} from "@/lib/qr-payloads";

const SIZES = [
  { value: "256", label: "256 × 256 — web" },
  { value: "512", label: "512 × 512 — standard" },
  { value: "1024", label: "1024 × 1024 — print" },
  { value: "2048", label: "2048 × 2048 — print XL" },
];

const ECC = [
  { value: "L", label: "Low — 7% (densest)" },
  { value: "M", label: "Medium — 15% (recommended)" },
  { value: "Q", label: "Quartile — 25%" },
  { value: "H", label: "High — 30% (most robust)" },
];

/* v1.3.0: the quiet zone — the blank border scanners use to frame the code */
const MARGINS = [
  { value: "0", label: "0 — tight edge" },
  { value: "2", label: "2 — standard" },
  { value: "4", label: "4 — roomy" },
  { value: "6", label: "6 — extra roomy" },
];

const MODES = [
  { value: "link", label: "Link or text" },
  { value: "wifi", label: "Wi-Fi network" },
  { value: "vcard", label: "Contact card (vCard)" },
  { value: "email", label: "E-mail" },
  { value: "sms", label: "SMS message" },
  { value: "phone", label: "Phone call" },
  { value: "whatsapp", label: "WhatsApp chat" },
  { value: "location", label: "Map location" },
  { value: "calendar", label: "Calendar event" },
  { value: "crypto", label: "Crypto payment" },
  { value: "upi", label: "UPI payment" },
] as const;

type QrMode = (typeof MODES)[number]["value"];

/** rounded rect helper (ctx.roundRect is missing on older browsers) */
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  if (typeof ctx.roundRect === "function") {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function QrGenerator() {
  const [mode, setMode] = useState<QrMode>("link");
  const [text, setText] = useState("https://freeseak.com");
  const [size, setSize] = useState("512");
  const [margin, setMargin] = useState("2");
  const [ecc, setEcc] = useState("M");
  const [darkColor, setDarkColor] = useState("#173B70");
  const [lightColor, setLightColor] = useState("#FFFFFF");
  const [dataUrl, setDataUrl] = useState("");
  const [error, setError] = useState("");

  /* Wi-Fi fields */
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");
  const [wifiEncryption, setWifiEncryption] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [wifiHidden, setWifiHidden] = useState("no");

  /* vCard fields */
  const [vcName, setVcName] = useState("");
  const [vcOrg, setVcOrg] = useState("");
  const [vcTitle, setVcTitle] = useState("");
  const [vcPhone, setVcPhone] = useState("");
  const [vcEmail, setVcEmail] = useState("");
  const [vcSite, setVcSite] = useState("");

  /* e-mail fields */
  const [emTo, setEmTo] = useState("");
  const [emSubject, setEmSubject] = useState("");
  const [emBody, setEmBody] = useState("");

  /* v1.2.0: SMS / phone / WhatsApp / location fields */
  const [smsPhone, setSmsPhone] = useState("");
  const [smsMessage, setSmsMessage] = useState("");
  const [phPhone, setPhPhone] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const [locLat, setLocLat] = useState("");
  const [locLng, setLocLng] = useState("");
  const [locLabel, setLocLabel] = useState("");

  /* v1.2.0: optional caption drawn into the PNG under the code */
  const [caption, setCaption] = useState("");

  /* v1.3.0: calendar / crypto / UPI fields */
  const [calTitle, setCalTitle] = useState("");
  const [calStartDate, setCalStartDate] = useState("");
  const [calStartTime, setCalStartTime] = useState("");
  const [calEndDate, setCalEndDate] = useState("");
  const [calEndTime, setCalEndTime] = useState("");
  const [calLocation, setCalLocation] = useState("");
  const [calDescription, setCalDescription] = useState("");
  const [cryptoCoin, setCryptoCoin] = useState<"btc" | "eth" | "ltc">("btc");
  const [cryptoAddress, setCryptoAddress] = useState("");
  const [cryptoAmount, setCryptoAmount] = useState("");
  const [cryptoLabel, setCryptoLabel] = useState("");
  const [upiVpa, setUpiVpa] = useState("");
  const [upiName, setUpiName] = useState("");
  const [upiAmount, setUpiAmount] = useState("");
  const [upiNote, setUpiNote] = useState("");

  /* logo */
  const [logo, setLogo] = useState<{
    source: CanvasImageSource;
    width: number;
    height: number;
    name: string;
  } | null>(null);

  /* what gets encoded, per mode — empty when the mode's key field is missing */
  const payload = useMemo(() => {
    if (mode === "link") return text.trim();
    if (mode === "wifi") {
      if (!wifiSsid.trim()) return "";
      return buildWifiPayload({
        ssid: wifiSsid.trim(),
        password: wifiPassword,
        encryption: wifiEncryption,
        hidden: wifiHidden === "yes",
      });
    }
    if (mode === "vcard") {
      if (!vcName.trim()) return "";
      return buildVCardPayload({
        fullName: vcName,
        org: vcOrg,
        title: vcTitle,
        phone: vcPhone,
        email: vcEmail,
        website: vcSite,
      });
    }
    if (mode === "sms") {
      if (!smsPhone.trim()) return "";
      return buildSmsPayload({ phone: smsPhone, message: smsMessage });
    }
    if (mode === "phone") {
      if (!phPhone.trim()) return "";
      return buildPhonePayload(phPhone);
    }
    if (mode === "whatsapp") {
      if (!waPhone.trim()) return "";
      return buildWhatsAppPayload({ phone: waPhone, message: waMessage });
    }
    if (mode === "location") {
      if (!locLat.trim() || !locLng.trim()) return "";
      return buildLocationPayload({ lat: locLat, lng: locLng, label: locLabel });
    }
    if (mode === "calendar") {
      if (!calTitle.trim() || !calStartDate) return "";
      return buildCalendarPayload({
        title: calTitle,
        startDate: calStartDate,
        startTime: calStartTime,
        endDate: calEndDate,
        endTime: calEndTime,
        location: calLocation,
        description: calDescription,
      });
    }
    if (mode === "crypto") {
      if (!cryptoAddress.trim()) return "";
      return buildCryptoPayload({
        coin: cryptoCoin,
        address: cryptoAddress,
        amount: cryptoAmount,
        label: cryptoLabel,
      });
    }
    if (mode === "upi") {
      if (!upiVpa.trim()) return "";
      return buildUpiPayload({
        payeeVpa: upiVpa,
        payeeName: upiName,
        amount: upiAmount,
        note: upiNote,
      });
    }
    if (!emTo.trim()) return "";
    return buildEmailPayload({ to: emTo, subject: emSubject, body: emBody });
  }, [
    mode, text, wifiSsid, wifiPassword, wifiEncryption, wifiHidden,
    vcName, vcOrg, vcTitle, vcPhone, vcEmail, vcSite,
    emTo, emSubject, emBody,
    smsPhone, smsMessage, phPhone, waPhone, waMessage,
    locLat, locLng, locLabel,
    calTitle, calStartDate, calStartTime, calEndDate, calEndTime,
    calLocation, calDescription,
    cryptoCoin, cryptoAddress, cryptoAmount, cryptoLabel,
    upiVpa, upiName, upiAmount, upiNote,
  ]);

  /* a logo eats module area — error correction must be High so it still scans */
  const effectiveEcc = logo ? "H" : ecc;

  const options = useMemo(
    () => ({
      margin: Math.max(0, Math.min(8, parseInt(margin, 10) || 2)),
      errorCorrectionLevel: effectiveEcc as "L" | "M" | "Q" | "H",
      color: { dark: darkColor, light: lightColor },
    }),
    [effectiveEcc, darkColor, lightColor, margin],
  );

  const emptyHint =
    mode === "wifi"
      ? "Type the Wi-Fi name and the code appears here — phones will offer to join the network."
      : mode === "vcard"
        ? "Fill in at least the name and the code appears here — phones will offer to save the contact."
        : mode === "email"
          ? "Type the e-mail address and the code appears here — phones will open a new message."
          : mode === "sms"
            ? "Type the phone number and the code appears here — phones open the SMS app with your draft ready."
            : mode === "phone"
              ? "Type the phone number and the code appears here — phones open the dialer ready to call."
              : mode === "whatsapp"
                ? "Type the number in international format (digits only) and the code appears here — phones open a WhatsApp chat."
                : mode === "location"
                  ? "Enter the coordinates and the code appears here — phones open a map pin at the spot."
                  : mode === "calendar"
                    ? "Give the event a title and a start date and the code appears here — phones offer to save it to the calendar."
                    : mode === "crypto"
                      ? "Paste the wallet address and the code appears here — wallets open a payment pre-filled with the address."
                      : mode === "upi"
                        ? "Type the UPI ID and the code appears here — UPI apps open with the payee already set."
                        : "Type something above and your QR code appears here instantly.";

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      if (!payload) {
        if (!cancelled) {
          setDataUrl("");
          setError("");
        }
        return;
      }
      try {
        const sizePx = parseInt(size, 10);
        const base = await QRCode.toDataURL(payload, {
          width: sizePx,
          ...options,
        });
        const captionText = caption.trim();
        if (!logo && !captionText) {
          if (!cancelled) {
            setDataUrl(base);
            setError("");
          }
          return;
        }
        /* composite on a canvas: the code (optionally with a logo patch),
           then an optional caption band drawn below the code */
        const img = new Image();
        await new Promise<void>((res, rej) => {
          img.onload = () => res();
          img.onerror = () => rej(new Error("qr-image"));
          img.src = base;
        });
        const band = captionText ? Math.round(sizePx * 0.16) : 0;
        const canvas = document.createElement("canvas");
        canvas.width = sizePx;
        canvas.height = sizePx + band;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no-canvas");
        ctx.drawImage(img, 0, 0, sizePx, sizePx);
        if (logo) {
          /* logo sits on a clean patch in the middle */
          const patch = Math.round(sizePx * 0.26);
          const pad = (sizePx - patch) / 2;
          ctx.fillStyle = lightColor;
          roundRect(ctx, pad, pad, patch, patch, patch * 0.18);
          ctx.fill();
          const inner = patch * 0.74;
          const scale = Math.min(inner / logo.width, inner / logo.height);
          const w = logo.width * scale;
          const h = logo.height * scale;
          ctx.drawImage(logo.source, (sizePx - w) / 2, (sizePx - h) / 2, w, h);
        }
        if (captionText && band > 0) {
          ctx.fillStyle = lightColor;
          ctx.fillRect(0, sizePx, sizePx, band);
          const fontPx = Math.max(18, Math.round(sizePx * 0.075));
          ctx.fillStyle = darkColor;
          ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(captionText, sizePx / 2, sizePx + band / 2, sizePx * 0.9);
        }
        if (!cancelled) {
          setDataUrl(canvas.toDataURL("image/png"));
          setError("");
        }
      } catch {
        if (!cancelled) {
          setDataUrl("");
          setError(
            "That content is too long for a QR code — shorten the text or turn the error correction down.",
          );
        }
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [payload, size, options, logo, lightColor, darkColor, caption]);

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { img, width, height } = await loadImageFile(file);
      setLogo({ source: img, width, height, name: file.name });
    } catch (err) {
      toast.error(imageErrorMessage(err));
    }
  };

  const download = (blob: Blob, filename: string) => {
    /* shared helper — keeps the brand marker on every FreeSeak file */
    downloadBlob(blob, filename);
    toast.success("Your QR code is ready", {
      description: "Generated on your device — it never left your browser.",
    });
  };

  const downloadPng = async () => {
    if (!dataUrl) return;
    try {
      download(await (await fetch(dataUrl)).blob(), "freeseak-qr-code.png");
    } catch {
      setError("Could not save the PNG — try again.");
    }
  };

  /* v1.3.0: JPG — JPEG has no transparency, so the canvas is filled white
     first and the composited code (logo, caption and all) is drawn on top */
  const downloadJpg = async () => {
    if (!dataUrl) return;
    try {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("jpg-image"));
        img.src = dataUrl;
      });
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no-canvas");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0);
      download(
        await (await fetch(c.toDataURL("image/jpeg", 0.92))).blob(),
        "freeseak-qr-code.jpg",
      );
    } catch {
      setError("Could not save the JPG — try again.");
    }
  };

  const downloadSvg = async () => {
    if (!payload) return;
    try {
      const svg = await QRCode.toString(payload, { type: "svg", ...options });
      download(new Blob([svg], { type: "image/svg+xml" }), "freeseak-qr-code.svg");
    } catch {
      setError("Could not create the SVG — try again.");
    }
  };

  const verdict = useMemo(
    () => contrastVerdict(darkColor, lightColor),
    [darkColor, lightColor],
  );

  return (
    <div className="grid gap-5 sm:grid-cols-[1fr_1.1fr]">
      {/* preview */}
      <div className="flex flex-col gap-2.5">
        <div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-border bg-card p-4">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt="QR code preview"
              className="h-full w-full rounded-lg object-contain"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-xl border-[1.6px] border-dashed border-border text-center">
              <p className="px-6 text-[13px] font-medium text-muted-foreground">
                {error ? error : emptyHint}
              </p>
            </div>
          )}
        </div>
        <div className="flex gap-2.5">
          <Button
            type="button"
            onClick={downloadPng}
            disabled={!dataUrl}
            className="flex-1"
          >
            <Download className="size-4" aria-hidden="true" />
            PNG
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={downloadJpg}
            disabled={!dataUrl}
            className="flex-1"
          >
            <ImageDown className="size-4" aria-hidden="true" />
            JPG
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={downloadSvg}
            disabled={!payload || !!error}
            className="flex-1"
          >
            <ImageDown className="size-4" aria-hidden="true" />
            SVG
          </Button>
        </div>
        {logo && (
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            The SVG export draws the code only — a code with a logo or a
            caption needs the PNG or JPG download.
          </p>
        )}
      </div>

      {/* controls */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-mode">QR type</Label>
          <Select value={mode} onValueChange={(v) => setMode(v as QrMode)}>
            <SelectTrigger id="qr-mode" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MODES.map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {mode === "link" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-text">Link or text</Label>
            <Textarea
              id="qr-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="https://your-link.com or any text"
              rows={3}
              className="resize-none"
            />
          </div>
        )}

        {mode === "wifi" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-wifi-ssid">Network name (SSID)</Label>
              <Input
                id="qr-wifi-ssid"
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                placeholder="e.g. HomeNet"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-wifi-enc">Security</Label>
                <Select
                  value={wifiEncryption}
                  onValueChange={(v) =>
                    setWifiEncryption(v as "WPA" | "WEP" | "nopass")
                  }
                >
                  <SelectTrigger id="qr-wifi-enc" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WPA">WPA / WPA2 / WPA3</SelectItem>
                    <SelectItem value="WEP">WEP (old routers)</SelectItem>
                    <SelectItem value="nopass">Open — no password</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-wifi-hidden">Hidden network?</Label>
                <Select value={wifiHidden} onValueChange={setWifiHidden}>
                  <SelectTrigger id="qr-wifi-hidden" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="no">No — visible</SelectItem>
                    <SelectItem value="yes">Yes — hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {wifiEncryption !== "nopass" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-wifi-pass">Wi-Fi password</Label>
                <Input
                  id="qr-wifi-pass"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  placeholder="The network password"
                  autoComplete="off"
                />
              </div>
            )}
          </>
        )}

        {mode === "vcard" && (
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="qr-vc-name">Full name</Label>
              <Input
                id="qr-vc-name"
                value={vcName}
                onChange={(e) => setVcName(e.target.value)}
                placeholder="e.g. Ahmed Raza"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-vc-org">Company</Label>
              <Input
                id="qr-vc-org"
                value={vcOrg}
                onChange={(e) => setVcOrg(e.target.value)}
                placeholder="Optional"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-vc-title">Job title</Label>
              <Input
                id="qr-vc-title"
                value={vcTitle}
                onChange={(e) => setVcTitle(e.target.value)}
                placeholder="Optional"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-vc-phone">Phone</Label>
              <Input
                id="qr-vc-phone"
                value={vcPhone}
                onChange={(e) => setVcPhone(e.target.value)}
                placeholder="+92 300 1234567"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-vc-email">E-mail</Label>
              <Input
                id="qr-vc-email"
                value={vcEmail}
                onChange={(e) => setVcEmail(e.target.value)}
                placeholder="name@company.com"
                autoComplete="off"
              />
            </div>
            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="qr-vc-site">Website</Label>
              <Input
                id="qr-vc-site"
                value={vcSite}
                onChange={(e) => setVcSite(e.target.value)}
                placeholder="https://…"
                autoComplete="off"
              />
            </div>
          </div>
        )}

        {mode === "email" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-em-to">To</Label>
              <Input
                id="qr-em-to"
                value={emTo}
                onChange={(e) => setEmTo(e.target.value)}
                placeholder="name@company.com"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-em-subject">Subject</Label>
              <Input
                id="qr-em-subject"
                value={emSubject}
                onChange={(e) => setEmSubject(e.target.value)}
                placeholder="Optional"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-em-body">Message</Label>
              <Textarea
                id="qr-em-body"
                value={emBody}
                onChange={(e) => setEmBody(e.target.value)}
                placeholder="Optional"
                rows={2}
                className="resize-none"
              />
            </div>
          </>
        )}

        {mode === "sms" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-sms-phone">Phone number</Label>
              <Input
                id="qr-sms-phone"
                value={smsPhone}
                onChange={(e) => setSmsPhone(e.target.value)}
                placeholder="+92 300 1234567"
                autoComplete="off"
                inputMode="tel"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-sms-msg">Message (optional)</Label>
              <Textarea
                id="qr-sms-msg"
                value={smsMessage}
                onChange={(e) => setSmsMessage(e.target.value)}
                placeholder="Pre-filled when the message app opens"
                rows={2}
                className="resize-none"
              />
            </div>
          </>
        )}

        {mode === "phone" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-phone">Phone number</Label>
            <Input
              id="qr-phone"
              value={phPhone}
              onChange={(e) => setPhPhone(e.target.value)}
              placeholder="+92 300 1234567"
              autoComplete="off"
              inputMode="tel"
            />
          </div>
        )}

        {mode === "whatsapp" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-wa-phone">WhatsApp number</Label>
              <Input
                id="qr-wa-phone"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="International format, digits only — e.g. 923001234567"
                autoComplete="off"
                inputMode="tel"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-wa-msg">Pre-filled message (optional)</Label>
              <Textarea
                id="qr-wa-msg"
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                placeholder="The chat opens with this text ready to send"
                rows={2}
                className="resize-none"
              />
            </div>
          </>
        )}

        {mode === "location" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-loc-lat">Latitude</Label>
                <Input
                  id="qr-loc-lat"
                  value={locLat}
                  onChange={(e) => setLocLat(e.target.value)}
                  placeholder="e.g. 31.5204"
                  autoComplete="off"
                  inputMode="decimal"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-loc-lng">Longitude</Label>
                <Input
                  id="qr-loc-lng"
                  value={locLng}
                  onChange={(e) => setLocLng(e.target.value)}
                  placeholder="e.g. 74.3587"
                  autoComplete="off"
                  inputMode="decimal"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-loc-label">Pin name (optional)</Label>
              <Input
                id="qr-loc-label"
                value={locLabel}
                onChange={(e) => setLocLabel(e.target.value)}
                placeholder="Shown next to the pin on the map"
                autoComplete="off"
              />
            </div>
          </>
        )}

        {mode === "calendar" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-cal-title">Event title</Label>
              <Input
                id="qr-cal-title"
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="e.g. Team meeting"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-cal-start">Start date</Label>
                <Input
                  id="qr-cal-start"
                  type="date"
                  value={calStartDate}
                  onChange={(e) => setCalStartDate(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-cal-start-time">
                  Start time (blank = all-day)
                </Label>
                <Input
                  id="qr-cal-start-time"
                  type="time"
                  value={calStartTime}
                  onChange={(e) => setCalStartTime(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-cal-end">End date (optional)</Label>
                <Input
                  id="qr-cal-end"
                  type="date"
                  value={calEndDate}
                  onChange={(e) => setCalEndDate(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-cal-end-time">End time (optional)</Label>
                <Input
                  id="qr-cal-end-time"
                  type="time"
                  value={calEndTime}
                  onChange={(e) => setCalEndTime(e.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-cal-location">Location (optional)</Label>
              <Input
                id="qr-cal-location"
                value={calLocation}
                onChange={(e) => setCalLocation(e.target.value)}
                placeholder="e.g. Conference room B"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-cal-desc">Details (optional)</Label>
              <Textarea
                id="qr-cal-desc"
                value={calDescription}
                onChange={(e) => setCalDescription(e.target.value)}
                placeholder="Notes shown with the event"
                rows={2}
                className="resize-none"
              />
            </div>
          </>
        )}

        {mode === "crypto" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-crypto-coin">Coin</Label>
              <Select
                value={cryptoCoin}
                onValueChange={(v) => setCryptoCoin(v as "btc" | "eth" | "ltc")}
              >
                <SelectTrigger id="qr-crypto-coin" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="btc">Bitcoin (BTC)</SelectItem>
                  <SelectItem value="ltc">Litecoin (LTC)</SelectItem>
                  <SelectItem value="eth">Ethereum (ETH)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-crypto-address">Wallet address</Label>
              <Input
                id="qr-crypto-address"
                value={cryptoAddress}
                onChange={(e) => setCryptoAddress(e.target.value)}
                placeholder={
                  cryptoCoin === "eth"
                    ? "0x… 40 hex characters"
                    : "Your wallet address"
                }
                autoComplete="off"
                className="font-mono"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-crypto-amount">Amount (optional)</Label>
              <Input
                id="qr-crypto-amount"
                value={cryptoAmount}
                onChange={(e) => setCryptoAmount(e.target.value)}
                placeholder="Requested amount — the payer can still change it"
                autoComplete="off"
                inputMode="decimal"
              />
            </div>
            {cryptoCoin !== "eth" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-crypto-label">Label (optional)</Label>
                <Input
                  id="qr-crypto-label"
                  value={cryptoLabel}
                  onChange={(e) => setCryptoLabel(e.target.value)}
                  placeholder="e.g. Coffee order"
                  autoComplete="off"
                />
              </div>
            )}
          </>
        )}

        {mode === "upi" && (
          <>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-upi-vpa">UPI ID</Label>
              <Input
                id="qr-upi-vpa"
                value={upiVpa}
                onChange={(e) => setUpiVpa(e.target.value)}
                placeholder="e.g. yourshop@okaxis — must contain @"
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-upi-name">Payee name (optional)</Label>
              <Input
                id="qr-upi-name"
                value={upiName}
                onChange={(e) => setUpiName(e.target.value)}
                placeholder="Shown in the payment screen"
                autoComplete="off"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-upi-amount">Amount in ₹ (optional)</Label>
                <Input
                  id="qr-upi-amount"
                  value={upiAmount}
                  onChange={(e) => setUpiAmount(e.target.value)}
                  placeholder="e.g. 250"
                  autoComplete="off"
                  inputMode="decimal"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-upi-note">Note (optional)</Label>
                <Input
                  id="qr-upi-note"
                  value={upiNote}
                  onChange={(e) => setUpiNote(e.target.value)}
                  placeholder="e.g. Order 12"
                  autoComplete="off"
                />
              </div>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-size">Size</Label>
            <Select value={size} onValueChange={setSize}>
              <SelectTrigger id="qr-size" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SIZES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-ecc">Error correction</Label>
            <Select
              value={effectiveEcc}
              onValueChange={setEcc}
              disabled={!!logo}
            >
              <SelectTrigger id="qr-ecc" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ECC.map((e) => (
                  <SelectItem key={e.value} value={e.value}>
                    {e.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-margin">Quiet zone</Label>
            <Select value={margin} onValueChange={setMargin}>
              <SelectTrigger id="qr-margin" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MARGINS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-dark">Code colour</Label>
            <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
              <input
                id="qr-dark"
                type="color"
                value={darkColor}
                onChange={(e) => setDarkColor(e.target.value)}
                className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                aria-label="QR code colour"
              />
              <span className="font-mono text-[12.5px] uppercase text-muted-foreground">
                {darkColor}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qr-light">Background</Label>
            <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
              <input
                id="qr-light"
                type="color"
                value={lightColor}
                onChange={(e) => setLightColor(e.target.value)}
                className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                aria-label="QR background colour"
              />
              <span className="font-mono text-[12.5px] uppercase text-muted-foreground">
                {lightColor}
              </span>
            </div>
          </div>
        </div>

        {verdict.level !== "ok" && (
          <p
            className={`text-[12.5px] font-medium leading-relaxed ${
              verdict.level === "stop" ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            {verdict.message}
          </p>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-caption">Caption under the code (optional)</Label>
          <Input
            id="qr-caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder='e.g. "Scan me" — drawn into the PNG under the code'
            maxLength={40}
            autoComplete="off"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="qr-logo">Logo in the middle (optional)</Label>
          {logo ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
              <span className="truncate text-[12.5px] text-foreground">
                {logo.name} · error correction raised to High
              </span>
              <button
                type="button"
                onClick={() => setLogo(null)}
                aria-label="Remove the logo"
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <Input
              id="qr-logo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif"
              onChange={(e) => void pickLogo(e.target.files?.[0])}
              className="text-[12.5px] text-muted-foreground"
            />
          )}
        </div>

        <p className="mt-auto text-[12px] leading-relaxed text-muted-foreground">
          Tip: keep the code colour darker than the background — scanners read
          that far more reliably. Wi-Fi, contact, e-mail, SMS, WhatsApp, phone,
          map, calendar, crypto and UPI codes open the matching action on the
          phone instead of showing raw text.
        </p>
      </div>
    </div>
  );
}

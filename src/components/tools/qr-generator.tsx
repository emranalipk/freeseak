"use client";

/**
 * QR Generator — static QR codes for links/text, Wi-Fi, contact cards
 * (vCard and MECARD), e-mail, SMS, phone calls, WhatsApp and Telegram
 * chats, Zoom meetings, map locations, calendar events, crypto and UPI
 * payments — with the v1.4.0 design studio and the v1.5.0 additions on
 * top: module and corner-eye shapes in their own colours, solid or
 * gradient fills over a solid or transparent background, four word/photo
 * art modes, a logo patch, a caption band, an on-device test scan that
 * verifies every code before it is downloaded, PNG/JPG/WebP/SVG exports,
 * animated GIF/APNG export, copy-to-clipboard, an ASCII export, a
 * print-size calculator, an exact physical-size export, A4 label-sheet
 * PDFs, saved presets and recents (this browser only), a shareable
 * design link and a batch mode.
 *
 * Everything is drawn on the device: the `qrcode` library encodes the
 * payload, lib/qr-style.ts renders and verifies the pixels, and nothing
 * ever leaves the browser.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Download,
  Film,
  ImageDown,
  Link2,
  Printer,
  Save,
  ScanLine,
  Trash2,
  X,
} from "lucide-react";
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
import { downloadBlob, imageErrorMessage, loadImageFile, MAX_CANVAS_PIXELS } from "./image-utils";
import { QrBatch } from "./qr-batch";
import {
  buildCalendarPayload,
  buildCryptoPayload,
  buildEmailPayload,
  buildLocationPayload,
  buildMecardPayload,
  buildPhonePayload,
  buildSmsPayload,
  buildTelegramPayload,
  buildUpiPayload,
  buildVCardPayload,
  buildWhatsAppPayload,
  buildWifiPayload,
  buildZoomPayload,
  contrastVerdict,
} from "@/lib/qr-payloads";
import {
  encodeApngFromCanvases,
  encodeGif,
  hueRotate,
  type AnimFrame,
} from "@/lib/qr-animation";
import { buildSheetPdf, SHEET_LAYOUTS, type SheetLayout } from "@/lib/qr-sheets";
import { buildDesignHref, readDesignFromAddress, stripDesignQuery, type QrDesignFields } from "@/lib/qr-design-link";
import {
  ART_MODES,
  asciiQr,
  cmToPixels,
  DOT_STYLES,
  EYE_BALL_STYLES,
  EYE_FRAME_STYLES,
  printSizeHint,
  renderQrCanvas,
  renderQrSvg,
  verifyQrCanvas,
  type ArtMode,
  type DotStyle,
  type EccLevel,
  type EyeBallStyle,
  type EyeFrameStyle,
  type FgMode,
  type QrRender,
  type QrStyle,
} from "@/lib/qr-style";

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

/* the quiet zone — the blank border scanners use to frame the code */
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
  { value: "mecard", label: "Contact card (MECARD — compact)" },
  { value: "email", label: "E-mail" },
  { value: "sms", label: "SMS message" },
  { value: "phone", label: "Phone call" },
  { value: "whatsapp", label: "WhatsApp chat" },
  { value: "telegram", label: "Telegram chat" },
  { value: "zoom", label: "Zoom meeting" },
  { value: "location", label: "Map location" },
  { value: "calendar", label: "Calendar event" },
  { value: "crypto", label: "Crypto payment" },
  { value: "upi", label: "UPI payment" },
] as const;

type QrMode = (typeof MODES)[number]["value"];

const FG_MODES: { value: FgMode; label: string }[] = [
  { value: "solid", label: "Solid colour" },
  { value: "linear", label: "Linear gradient" },
  { value: "radial", label: "Radial gradient" },
];

/* saved designs live in this browser only (rule 5: nothing uploaded) */
const PRESETS_KEY = "freeseak.qr.presets.v1";
const RECENTS_KEY = "freeseak.qr.recent.v1";

interface Verdict {
  ok: boolean;
  message: string | null;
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

  /* v1.4.0 design studio */
  const [dots, setDots] = useState<DotStyle>("square");
  const [eyeFrame, setEyeFrame] = useState<EyeFrameStyle>("square");
  const [eyeBall, setEyeBall] = useState<EyeBallStyle>("square");
  const [fgMode, setFgMode] = useState<FgMode>("solid");
  const [fgTo, setFgTo] = useState("#3E8E5A");
  const [fgAngle, setFgAngle] = useState(45);
  const [bgTransparent, setBgTransparent] = useState(false);
  const [artMode, setArtMode] = useState<ArtMode>("none");
  const [artWord, setArtWord] = useState("");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  /* v1.5.0 studio additions — eye colours, photo halftone, animation,
     label sheets and this-browser presets/recents */
  const [artPhoto, setArtPhoto] = useState<{
    source: CanvasImageSource;
    width: number;
    height: number;
    name: string;
  } | null>(null);
  const [customEyeColors, setCustomEyeColors] = useState(false);
  const [eyeFrameColor, setEyeFrameColor] = useState("#173B70");
  const [eyeBallColor, setEyeBallColor] = useState("#173B70");
  const [animFrames, setAnimFrames] = useState("6");
  const [animDelay, setAnimDelay] = useState(150);
  const [animBusy, setAnimBusy] = useState(false);
  const [sheetLayout, setSheetLayout] = useState<SheetLayout>("3x3");
  const [sheetBusy, setSheetBusy] = useState(false);
  const [presets, setPresets] = useState<{ name: string; data: QrDesignFields }[]>([]);
  const [recents, setRecents] = useState<QrDesignFields[]>([]);
  const [presetName, setPresetName] = useState("");

  /* v1.4.0 print sizing */
  const [scanDistance, setScanDistance] = useState("40");
  const [distanceUnit, setDistanceUnit] = useState<"cm" | "inch">("cm");
  const [printCm, setPrintCm] = useState("4");
  const [printDpi, setPrintDpi] = useState("300");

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

  /* v1.4.0 MECARD fields */
  const [mcName, setMcName] = useState("");
  const [mcPhone, setMcPhone] = useState("");
  const [mcEmail, setMcEmail] = useState("");
  const [mcSite, setMcSite] = useState("");
  const [mcAddress, setMcAddress] = useState("");

  /* e-mail fields */
  const [emTo, setEmTo] = useState("");
  const [emSubject, setEmSubject] = useState("");
  const [emBody, setEmBody] = useState("");

  /* SMS / phone / WhatsApp / Telegram / Zoom / location fields */
  const [smsPhone, setSmsPhone] = useState("");
  const [smsMessage, setSmsMessage] = useState("");
  const [phPhone, setPhPhone] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const [tgUser, setTgUser] = useState("");
  const [zoomId, setZoomId] = useState("");
  const [zoomPass, setZoomPass] = useState("");
  const [locLat, setLocLat] = useState("");
  const [locLng, setLocLng] = useState("");
  const [locLabel, setLocLabel] = useState("");

  /* optional caption drawn into the PNG under the code */
  const [caption, setCaption] = useState("");

  /* calendar / crypto / UPI fields */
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

  const lastRenderRef = useRef<QrRender | null>(null);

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
    if (mode === "mecard") {
      if (!mcName.trim()) return "";
      return buildMecardPayload({
        fullName: mcName,
        phone: mcPhone,
        email: mcEmail,
        website: mcSite,
        address: mcAddress,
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
    if (mode === "telegram") {
      if (!tgUser.trim()) return "";
      return buildTelegramPayload(tgUser);
    }
    if (mode === "zoom") {
      if (!zoomId.trim()) return "";
      return buildZoomPayload({ meetingId: zoomId, passcode: zoomPass });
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
    mcName, mcPhone, mcEmail, mcSite, mcAddress,
    emTo, emSubject, emBody,
    smsPhone, smsMessage, phPhone, waPhone, waMessage,
    tgUser, zoomId, zoomPass,
    locLat, locLng, locLabel,
    calTitle, calStartDate, calStartTime, calEndDate, calEndTime,
    calLocation, calDescription,
    cryptoCoin, cryptoAddress, cryptoAmount, cryptoLabel,
    upiVpa, upiName, upiAmount, upiNote,
  ]);

  /* art and logos eat readable modules — error correction must be High */
  const artActive = artMode !== "none";
  const effectiveEcc: EccLevel = logo || artActive ? "H" : (ecc as EccLevel);

  const styleSpec = useMemo<QrStyle>(
    () => ({
      dots,
      eyeFrame,
      eyeBall,
      fg: { mode: fgMode, color: darkColor, to: fgTo, angle: fgAngle },
      bg: bgTransparent ? "transparent" : lightColor,
      art: {
        mode: artMode,
        word: artWord,
        photo: artPhoto
          ? { img: artPhoto.source, width: artPhoto.width, height: artPhoto.height, name: artPhoto.name }
          : null,
      },
      caption,
      logo: logo
        ? { img: logo.source, width: logo.width, height: logo.height, name: logo.name }
        : null,
      eyeFrameColor: customEyeColors ? eyeFrameColor : null,
      eyeBallColor: customEyeColors ? eyeBallColor : null,
    }),
    [dots, eyeFrame, eyeBall, fgMode, darkColor, fgTo, fgAngle, bgTransparent, lightColor, artMode, artWord, artPhoto, caption, logo, customEyeColors, eyeFrameColor, eyeBallColor],
  );

  const emptyHint =
    mode === "wifi"
      ? "Type the Wi-Fi name and the code appears here — phones will offer to join the network."
      : mode === "vcard"
        ? "Fill in at least the name and the code appears here — phones will offer to save the contact."
        : mode === "mecard"
          ? "Fill in at least the name and the code appears here — phones will offer to save the contact."
          : mode === "email"
            ? "Type the e-mail address and the code appears here — phones will open a new message."
            : mode === "sms"
              ? "Type the phone number and the code appears here — phones open the SMS app with your draft ready."
              : mode === "phone"
                ? "Type the phone number and the code appears here — phones open the dialer ready to call."
                : mode === "whatsapp"
                  ? "Type the number in international format (digits only) and the code appears here — phones open a WhatsApp chat."
                  : mode === "telegram"
                    ? "Type the @handle and the code appears here — phones open the Telegram chat."
                    : mode === "zoom"
                      ? "Enter the meeting ID and the code appears here — phones join the Zoom meeting in a tap."
                      : mode === "location"
                        ? "Enter the coordinates and the code appears here — phones open a map pin at the spot."
                        : mode === "calendar"
                          ? "Give the event a title and a start date and the code appears here — phones offer to save it to the calendar."
                          : mode === "crypto"
                            ? "Paste the wallet address and the code appears here — wallets open a payment pre-filled with the address."
                            : mode === "upi"
                              ? "Type the UPI ID and the code appears here — UPI apps open with the payee already set."
                              : "Type something above and your QR code appears here instantly.";

  /* render + test-scan ladder: the code is drawn as designed first; when
     word art is active and the pixels do not decode back to the payload,
     a roomier quiet zone is tried, then the art is dropped (design kept)
     and the fallback is reported honestly. */
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      if (!payload) {
        if (!cancelled) {
          setDataUrl("");
          setError("");
          setVerdict(null);
          setNotes([]);
          lastRenderRef.current = null;
        }
        return;
      }
      const renderOnce = (over?: { marginModules?: number; style?: QrStyle }) => {
        const render = renderQrCanvas({
          payload,
          ecc: effectiveEcc,
          marginModules:
            over?.marginModules ?? Math.max(0, Math.min(8, parseInt(margin, 10) || 2)),
          sizePx: parseInt(size, 10) || 512,
          style: over?.style ?? styleSpec,
        });
        return { render, decoded: verifyQrCanvas(render.canvas) };
      };
      try {
        const base = renderOnce();
        let chosen = base;
        const collected = [...base.render.notes];
        let degraded: string | null = null;
        if (base.decoded !== payload && artActive) {
          const wider = renderOnce({ marginModules: 4 });
          if (wider.decoded === payload) {
            chosen = wider;
            degraded =
              "The quiet zone was widened to 4 modules so the art scans reliably.";
          }
        }
        if (chosen.decoded !== payload && artActive) {
          const plain = renderOnce({
            style: { ...styleSpec, art: { mode: "none", word: "" } },
          });
          if (plain.decoded === payload) {
            chosen = plain;
            collected.length = 0;
            degraded =
              "Your word could not be made to scan reliably in this pattern, so the art was dropped — every other part of the design is kept.";
          }
        }
        if (cancelled) return;
        lastRenderRef.current = chosen.render;
        setDataUrl(chosen.render.canvas.toDataURL("image/png"));
        setError("");
        setNotes(degraded ? [...collected, degraded] : collected);
        setVerdict(
          chosen.decoded === payload
            ? { ok: true, message: null }
            : {
                ok: false,
                message:
                  "Shown exactly as designed, but the on-device test scan could not read it back — check the contrast, or test it with a phone before printing.",
              },
        );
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
  }, [payload, size, margin, effectiveEcc, styleSpec, artActive]);

  /* apply a design record to the fields — shared by the ?d= link restore,
     the scanner's "Open in Generator" handoff and the saved presets */
  const applyDesign = (j: QrDesignFields) => {
    const st = j.st;
    if (typeof st === "string" && DOT_STYLES.some((s) => s.value === st)) setDots(st as DotStyle);
    const ed = j.ed;
    if (typeof ed === "string" && EYE_FRAME_STYLES.some((s) => s.value === ed))
      setEyeFrame(ed as EyeFrameStyle);
    const eb = j.eb;
    if (typeof eb === "string" && EYE_BALL_STYLES.some((s) => s.value === eb))
      setEyeBall(eb as EyeBallStyle);
    const ef = j.ef;
    const ec = j.ec;
    if (typeof ef === "string" && typeof ec === "string") {
      setCustomEyeColors(true);
      setEyeFrameColor(ef);
      setEyeBallColor(ec);
    }
    const fm = j.fm;
    if (fm === "solid" || fm === "linear" || fm === "radial") setFgMode(fm);
    if (typeof j.fc === "string") setDarkColor(j.fc);
    if (typeof j.ft === "string") setFgTo(j.ft);
    if (typeof j.fa === "number") setFgAngle(j.fa);
    if (j.bt === true) setBgTransparent(true);
    if (typeof j.bl === "string") setLightColor(j.bl);
    const am = j.am;
    if (typeof am === "string" && ART_MODES.some((a) => a.value === am)) setArtMode(am as ArtMode);
    if (typeof j.aw === "string") setArtWord(j.aw);
    if (typeof j.cp === "string") setCaption(j.cp);
    const m = j.m;
    if (typeof m === "string" && MODES.some((x) => x.value === m)) {
      setMode(m as QrMode);
      if (m === "link" && typeof j.d === "string") setText(j.d);
    }
    const e = j.e;
    if (e === "L" || e === "M" || e === "Q" || e === "H") setEcc(e);
    if (typeof j.g === "number") setMargin(String(j.g));
    const s = j.s;
    if (typeof s === "string" && SIZES.some((x) => x.value === s)) setSize(s);
  };

  /* restore a shared design link and load this browser's saved designs
     once on mount. The sets run in a microtask rather than the effect
     body: the page has painted its default state, and this nudges the
     design in before the first debounced render reads the URL. */
  useEffect(() => {
    queueMicrotask(() => {
      try {
        /* v1.6.1: the design rides after the # sign, which the browser never
           sends to any server (RFC 3986 §3.5). An old-style `?d=` link is
           moved into the fragment before anything runs (layout snippet) and
           is still read from the query as a fallback; then the query form is
           cleaned out of the address so no later beacon can see it. */
        const { design, legacy } = readDesignFromAddress();
        if (design) {
          applyDesign(design);
          toast.success("Design restored from the shared link");
        }
        if (legacy) stripDesignQuery();
      } catch {
        /* a broken or foreign parameter is ignored — the page just opens empty */
      }
      try {
        setPresets(JSON.parse(localStorage.getItem(PRESETS_KEY) ?? "[]"));
        setRecents(JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]"));
      } catch {
        /* private-mode localStorage throws — the lists just stay empty */
      }
    });
  }, []);

  const pickLogo = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { img, width, height } = await loadImageFile(file);
      setLogo({ source: img, width, height, name: file.name });
    } catch (err) {
      toast.error(imageErrorMessage(err));
    }
  };

  const pickArtPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { img, width, height } = await loadImageFile(file);
      setArtPhoto({ source: img, width, height, name: file.name });
    } catch (err) {
      toast.error(imageErrorMessage(err));
    }
  };

  /* the current design as a serialisable record — shared by the share
     link, the presets and the recents (logos/photos are binary and stay
     out; a restored design asks you to re-pick them) */
  const designFromState = (): QrDesignFields => ({
    v: 1,
    m: mode,
    d: mode === "link" && text.length <= 800 ? text.trim() : undefined,
    e: ecc,
    g: parseInt(margin, 10) || 2,
    s: size,
    st: dots,
    ed: eyeFrame,
    eb: eyeBall,
    ef: customEyeColors ? eyeFrameColor : null,
    ec: customEyeColors ? eyeBallColor : null,
    fm: fgMode,
    fc: darkColor,
    ft: fgTo,
    fa: fgAngle,
    bt: bgTransparent,
    bl: lightColor,
    am: artMode,
    aw: artWord,
    cp: caption,
  });

  const persistList = (key: string, items: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      /* private mode — the list lives only for this visit */
    }
  };

  const savePreset = () => {
    const name = presetName.trim() || `Design ${presets.length + 1}`;
    const next = [{ name, data: designFromState() }, ...presets].slice(0, 12);
    setPresets(next);
    persistList(PRESETS_KEY, next);
    setPresetName("");
    toast.success(`Saved “${name}”`, {
      description: "Stored in this browser only — never uploaded.",
    });
  };

  const deletePreset = (idx: number) => {
    const next = presets.filter((_, i) => i !== idx);
    setPresets(next);
    persistList(PRESETS_KEY, next);
  };

  /* recents capture the design whenever a file is actually downloaded */
  const pushRecent = () => {
    const current = designFromState();
    const seen = new Set<string>();
    const deduped = [current, ...recents]
      .filter((d) => {
        const k = JSON.stringify(d);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 6);
    setRecents(deduped);
    persistList(RECENTS_KEY, deduped);
  };

  const download = (blob: Blob, filename: string) => {
    /* shared helper — keeps the brand marker on every FreeSeak file */
    downloadBlob(blob, filename);
    pushRecent();
    toast.success("Your QR code is ready", {
      description: "Generated on your device — it never left your browser.",
    });
  };

  const canvasBlob = (canvas: HTMLCanvasElement, mime: string, quality = 0.92) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

  const downloadPng = async () => {
    const canvas = lastRenderRef.current?.canvas;
    if (!canvas) return;
    try {
      const blob = await canvasBlob(canvas, "image/png");
      if (blob) download(blob, "freeseak-qr-code.png");
    } catch {
      setError("Could not save the PNG — try again.");
    }
  };

  const downloadJpg = async () => {
    const source = lastRenderRef.current?.canvas;
    if (!source) return;
    try {
      /* JPEG has no transparency — fill white first, composite on top */
      const c = document.createElement("canvas");
      c.width = source.width;
      c.height = source.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("no-canvas");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(source, 0, 0);
      const blob = await canvasBlob(c, "image/jpeg");
      if (blob) download(blob, "freeseak-qr-code.jpg");
    } catch {
      setError("Could not save the JPG — try again.");
    }
  };

  const downloadWebp = async () => {
    const canvas = lastRenderRef.current?.canvas;
    if (!canvas) return;
    try {
      const blob = await canvasBlob(canvas, "image/webp");
      if (!blob || blob.type !== "image/webp") {
        toast.error("This browser can't encode WebP — the PNG download has the same picture.");
        return;
      }
      download(blob, "freeseak-qr-code.webp");
    } catch {
      toast.error("This browser can't encode WebP — the PNG download has the same picture.");
    }
  };

  /* art, logos and captions are raster effects — SVG stays honest about it */
  const artNeedsRaster = !!logo || artActive || caption.trim().length > 0;

  const downloadSvg = async () => {
    if (!payload || error) return;
    try {
      const svg = renderQrSvg({
        payload,
        ecc: effectiveEcc,
        marginModules: Math.max(0, Math.min(8, parseInt(margin, 10) || 2)),
        style: styleSpec,
      });
      download(new Blob([svg], { type: "image/svg+xml" }), "freeseak-qr-code.svg");
    } catch {
      setError("Could not create the SVG — try again.");
    }
  };

  const copyPng = async () => {
    const canvas = lastRenderRef.current?.canvas;
    if (!canvas) return;
    try {
      if (typeof ClipboardItem === "undefined") throw new Error("no-clipboard-image");
      const blob = await canvasBlob(canvas, "image/png");
      if (!blob) throw new Error("encode");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast.success("Image copied — paste it into any app");
    } catch {
      toast.error("This browser can't copy images — the PNG download works everywhere.");
    }
  };

  const copyAscii = async () => {
    if (!payload) return;
    try {
      const { text: ascii, tooWide } = asciiQr({
        payload,
        ecc: effectiveEcc,
        marginModules: Math.max(1, Math.min(8, parseInt(margin, 10) || 2)),
        style: styleSpec,
      });
      await navigator.clipboard.writeText(ascii);
      toast.success("Text code copied", {
        description: tooWide
          ? "It is wide — paste it in a monospace font."
          : "Paste it in a monospace font (bios, terminals, plain text).",
      });
    } catch {
      toast.error("Could not build the text code — shorten the payload and try again.");
    }
  };

  const copyDesignLink = async () => {
    try {
      /* v1.6.1: the design travels after the # sign — the fragment is never
         sent to any server or analytics service, unlike a query value */
      const url = buildDesignHref(`${window.location.origin}/tools/qr-generator`, designFromState());
      if (url.length > 1900) throw new Error("too-long");
      await navigator.clipboard.writeText(url);
      toast.success("Design link copied", {
        description:
          "Anyone opening it gets this exact design — nothing about you is stored anywhere.",
      });
    } catch {
      toast.error("Could not build the link — the payload may be too long to carry in a URL.");
    }
  };

  /* animated exports: re-render the design with its colours stepped around
     the wheel; the pattern is identical in every frame, and frame one is
     test-scanned before anything is encoded */
  const buildAnimCanvases = (): {
    canvases: HTMLCanvasElement[];
    frames: AnimFrame[];
  } | null => {
    const px = Math.min(parseInt(size, 10) || 512, 512);
    const count = Math.max(2, Math.min(24, parseInt(animFrames, 10) || 6));
    const m = Math.max(0, Math.min(8, parseInt(margin, 10) || 2));
    const canvases: HTMLCanvasElement[] = [];
    const frames: AnimFrame[] = [];
    for (let i = 0; i < count; i++) {
      const deg = Math.round((360 / count) * i);
      const { canvas } = renderQrCanvas({
        payload,
        ecc: effectiveEcc,
        marginModules: m,
        sizePx: px,
        style: {
          ...styleSpec,
          fg: {
            ...styleSpec.fg,
            color: hueRotate(darkColor, deg),
            to: hueRotate(fgTo, deg),
          },
          eyeFrameColor: styleSpec.eyeFrameColor ? hueRotate(styleSpec.eyeFrameColor, deg) : null,
          eyeBallColor: styleSpec.eyeBallColor ? hueRotate(styleSpec.eyeBallColor, deg) : null,
        },
      });
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      canvases.push(canvas);
      frames.push({
        data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        width: canvas.width,
        height: canvas.height,
        delayMs: animDelay,
      });
    }
    return { canvases, frames };
  };

  const downloadGif = async () => {
    if (!payload) return;
    setAnimBusy(true);
    try {
      const built = buildAnimCanvases();
      if (!built) throw new Error("render");
      if (verifyQrCanvas(built.canvases[0]) !== payload) {
        toast.error(
          "The animation failed the test scan — adjust the design until the preview shows “Verified scannable” first.",
        );
        return;
      }
      download(new Blob([Uint8Array.from(encodeGif(built.frames))], { type: "image/gif" }), "freeseak-qr-animated.gif");
    } catch {
      toast.error("Could not encode the GIF — try fewer frames or a smaller size.");
    } finally {
      setAnimBusy(false);
    }
  };

  const downloadAnimApng = async () => {
    if (!payload) return;
    setAnimBusy(true);
    try {
      const built = buildAnimCanvases();
      if (!built) throw new Error("render");
      if (verifyQrCanvas(built.canvases[0]) !== payload) {
        toast.error(
          "The animation failed the test scan — adjust the design until the preview shows “Verified scannable” first.",
        );
        return;
      }
      const blob = await encodeApngFromCanvases(built.canvases, animDelay);
      download(blob, "freeseak-qr-animated.png");
    } catch {
      toast.error("Could not encode the APNG — try fewer frames or a smaller size.");
    } finally {
      setAnimBusy(false);
    }
  };

  const downloadSheet = async () => {
    if (!payload || error) return;
    setSheetBusy(true);
    try {
      const bytes = await buildSheetPdf({
        payload,
        style: styleSpec,
        ecc: effectiveEcc,
        marginModules: Math.max(0, Math.min(8, parseInt(margin, 10) || 2)),
        caption,
        layout: sheetLayout,
      });
      download(new Blob([Uint8Array.from(bytes)], { type: "application/pdf" }), "freeseak-qr-sheet.pdf");
    } catch {
      toast.error("Could not build the sheet — try again.");
    } finally {
      setSheetBusy(false);
    }
  };

  const downloadPrint = async () => {
    if (!payload) return;
    const cm = parseFloat(printCm);
    const dpi = parseFloat(printDpi);
    if (!(cm > 0) || !(dpi > 0)) {
      toast.error("Enter a width in cm and a DPI first.");
      return;
    }
    const px = Math.min(cmToPixels(cm, dpi), 4096);
    if (px * px > MAX_CANVAS_PIXELS) {
      toast.error("That size is beyond what a browser canvas can hold — lower the cm or DPI.");
      return;
    }
    try {
      const { canvas } = renderQrCanvas({
        payload,
        ecc: effectiveEcc,
        marginModules: Math.max(0, Math.min(8, parseInt(margin, 10) || 2)),
        sizePx: px,
        style: styleSpec,
      });
      const blob = await canvasBlob(canvas, "image/png");
      if (blob) {
        download(blob, "freeseak-qr-print.png");
        toast.info(`Exported ${px} × ${px}px — ${cm}cm wide at ${Math.round(dpi)} DPI.`);
      }
    } catch {
      toast.error("Could not render that size — lower the cm or DPI.");
    }
  };

  const verdict2 = useMemo(
    () => contrastVerdict(darkColor, bgTransparent ? "#FFFFFF" : lightColor),
    [darkColor, lightColor, bgTransparent],
  );

  const hint = useMemo(
    () => printSizeHint(parseFloat(scanDistance) || 0, distanceUnit),
    [scanDistance, distanceUnit],
  );

  const unitLabel = distanceUnit === "cm" ? "cm" : "inches";

  return (
    <div className="flex flex-col gap-5">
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

          {verdict && (
            <p
              className={`inline-flex items-start gap-1.5 text-[12px] font-semibold leading-relaxed ${
                verdict.ok ? "text-mint-deep dark:text-mint" : "text-destructive"
              }`}
            >
              <ScanLine className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {verdict.ok
                ? "Verified scannable — test-scanned on this device before you download."
                : verdict.message}
            </p>
          )}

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
              onClick={downloadWebp}
              disabled={!dataUrl}
              className="flex-1"
            >
              <ImageDown className="size-4" aria-hidden="true" />
              WebP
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
          <div className="flex gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={copyPng}
              disabled={!dataUrl}
              className="flex-1"
            >
              <Copy className="size-4" aria-hidden="true" />
              Copy image
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={copyAscii}
              disabled={!payload || !!error}
              className="flex-1"
            >
              <Copy className="size-4" aria-hidden="true" />
              Copy as text
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={copyDesignLink}
              disabled={!payload}
              className="flex-1"
            >
              <Link2 className="size-4" aria-hidden="true" />
              Design link
            </Button>
          </div>
          {artNeedsRaster && (
            <p className="text-[11.5px] leading-relaxed text-muted-foreground">
              The SVG export draws shapes and gradients only — a code with a
              logo, caption or word art needs the PNG, JPG or WebP download.
            </p>
          )}
          {notes.map((n, i) => (
            <p key={i} className="text-[11.5px] leading-relaxed text-muted-foreground">
              {n}
            </p>
          ))}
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

          {mode === "mecard" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 flex flex-col gap-1.5">
                <Label htmlFor="qr-mc-name">Full name</Label>
                <Input
                  id="qr-mc-name"
                  value={mcName}
                  onChange={(e) => setMcName(e.target.value)}
                  placeholder="e.g. Ahmed Raza"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-mc-phone">Phone</Label>
                <Input
                  id="qr-mc-phone"
                  value={mcPhone}
                  onChange={(e) => setMcPhone(e.target.value)}
                  placeholder="Optional"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-mc-email">E-mail</Label>
                <Input
                  id="qr-mc-email"
                  value={mcEmail}
                  onChange={(e) => setMcEmail(e.target.value)}
                  placeholder="Optional"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-mc-site">Website</Label>
                <Input
                  id="qr-mc-site"
                  value={mcSite}
                  onChange={(e) => setMcSite(e.target.value)}
                  placeholder="Optional"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-mc-address">Address</Label>
                <Input
                  id="qr-mc-address"
                  value={mcAddress}
                  onChange={(e) => setMcAddress(e.target.value)}
                  placeholder="Optional"
                  autoComplete="off"
                />
              </div>
              <p className="col-span-2 text-[11.5px] leading-relaxed text-muted-foreground">
                MECARD is the compact contact format — shorter codes than
                vCard, supported by most phone cameras.
              </p>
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

          {mode === "telegram" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-tg-user">Telegram @handle</Label>
              <Input
                id="qr-tg-user"
                value={tgUser}
                onChange={(e) => setTgUser(e.target.value)}
                placeholder="e.g. @freeseak — the @ is optional"
                autoComplete="off"
              />
            </div>
          )}

          {mode === "zoom" && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-zoom-id">Meeting ID</Label>
                <Input
                  id="qr-zoom-id"
                  value={zoomId}
                  onChange={(e) => setZoomId(e.target.value)}
                  placeholder="Digits only — e.g. 912 3456 7890"
                  autoComplete="off"
                  inputMode="numeric"
                  className="font-mono"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-zoom-pass">Passcode (optional)</Label>
                <Input
                  id="qr-zoom-pass"
                  value={zoomPass}
                  onChange={(e) => setZoomPass(e.target.value)}
                  placeholder="Only if the room has one"
                  autoComplete="off"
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
                    cryptoCoin === "eth" ? "0x… 40 hex characters" : "Your wallet address"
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

          {/* ---- design studio ---- */}
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-card/40 p-4">
            <p className="text-sm font-semibold text-foreground">Design</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-dots">Module shape</Label>
                <Select value={dots} onValueChange={(v) => setDots(v as DotStyle)}>
                  <SelectTrigger id="qr-dots" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOT_STYLES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-eye-frame">Corner frame</Label>
                <Select
                  value={eyeFrame}
                  onValueChange={(v) => setEyeFrame(v as EyeFrameStyle)}
                >
                  <SelectTrigger id="qr-eye-frame" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EYE_FRAME_STYLES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-eye-ball">Corner centre</Label>
                <Select
                  value={eyeBall}
                  onValueChange={(v) => setEyeBall(v as EyeBallStyle)}
                >
                  <SelectTrigger id="qr-eye-ball" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EYE_BALL_STYLES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-fg-mode">Fill</Label>
                <Select value={fgMode} onValueChange={(v) => setFgMode(v as FgMode)}>
                  <SelectTrigger id="qr-fg-mode" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FG_MODES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-dark">
                  Code colour{fgMode !== "solid" ? " — from" : ""}
                </Label>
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
              {fgMode !== "solid" ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-fg-to">Gradient — to</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
                    <input
                      id="qr-fg-to"
                      type="color"
                      value={fgTo}
                      onChange={(e) => setFgTo(e.target.value)}
                      className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                      aria-label="Gradient end colour"
                    />
                    <span className="font-mono text-[12.5px] uppercase text-muted-foreground">
                      {fgTo}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-light">Background</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
                    <input
                      id="qr-light"
                      type="color"
                      value={lightColor}
                      onChange={(e) => setLightColor(e.target.value)}
                      disabled={bgTransparent}
                      className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0 disabled:opacity-40"
                      aria-label="QR background colour"
                    />
                    <span className="font-mono text-[12.5px] uppercase text-muted-foreground">
                      {lightColor}
                    </span>
                  </div>
                </div>
              )}
            </div>
            {fgMode === "linear" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-fg-angle">Gradient angle — {fgAngle}°</Label>
                <input
                  id="qr-fg-angle"
                  type="range"
                  min={0}
                  max={359}
                  value={fgAngle}
                  onChange={(e) => setFgAngle(Number(e.target.value))}
                  className="w-full cursor-pointer accent-[var(--primary)]"
                />
              </div>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-foreground">
              <input
                type="checkbox"
                checked={customEyeColors}
                onChange={(e) => setCustomEyeColors(e.target.checked)}
                className="size-4 accent-[var(--primary)]"
              />
              Give the corner eyes their own colours
            </label>
            {customEyeColors && (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-eye-frame-color">Corner frame colour</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
                    <input
                      id="qr-eye-frame-color"
                      type="color"
                      value={eyeFrameColor}
                      onChange={(e) => setEyeFrameColor(e.target.value)}
                      className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                      aria-label="Corner frame colour"
                    />
                    <span className="font-mono text-[12.5px] uppercase text-muted-foreground">
                      {eyeFrameColor}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-eye-ball-color">Corner centre colour</Label>
                  <div className="flex items-center gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
                    <input
                      id="qr-eye-ball-color"
                      type="color"
                      value={eyeBallColor}
                      onChange={(e) => setEyeBallColor(e.target.value)}
                      className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0"
                      aria-label="Corner centre colour"
                    />
                    <span className="font-mono text-[12.5px] uppercase text-muted-foreground">
                      {eyeBallColor}
                    </span>
                  </div>
                </div>
              </div>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-foreground">
              <input
                type="checkbox"
                checked={bgTransparent}
                onChange={(e) => setBgTransparent(e.target.checked)}
                className="size-4 accent-[var(--primary)]"
              />
              Transparent background (PNG and WebP keep it; JPG fills white)
            </label>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="qr-art">Word art</Label>
              <Select value={artMode} onValueChange={(v) => setArtMode(v as ArtMode)}>
                <SelectTrigger id="qr-art" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ART_MODES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {artActive && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-art-word">The word the art is made of</Label>
                  <Input
                    id="qr-art-word"
                    value={artWord}
                    onChange={(e) => setArtWord(e.target.value)}
                    placeholder={
                      artMode === "centerWord" || artMode === "dither"
                        ? "e.g. COFFEE or Order Now"
                        : "e.g. COFFEE — repeated across the dark modules"
                    }
                    maxLength={40}
                    autoComplete="off"
                  />
                </div>
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  {artMode === "wordDots"
                    ? "Every dark module is drawn as a letter of your word. Error correction rises to High, and the test scan below checks the result."
                    : artMode === "centerWord"
                      ? "Your word is set into a clean patch in the middle. Error correction rises to High, and the test scan checks the result."
                      : artMode === "photo"
                        ? "Your picture is laid over the code and every dark module's size follows the brightness beneath it — pictures read like newspaper halftone. Error correction rises to High, and the test scan checks the result."
                        : "Beta: the word is dithered into the middle modules — the pattern itself spells it, like newspaper print. If the test scan fails, the art is dropped and you are told."}
                </p>
              </>
            )}
            {artMode === "photo" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-art-photo">The photo for the halftone</Label>
                {artPhoto ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 py-1.5">
                    <span className="truncate text-[12.5px] text-foreground">
                      {artPhoto.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setArtPhoto(null)}
                      aria-label="Remove the photo"
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <Input
                    id="qr-art-photo"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif"
                    onChange={(e) => void pickArtPhoto(e.target.files?.[0])}
                    className="text-[12.5px] text-muted-foreground"
                  />
                )}
              </div>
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
            {verdict2.level !== "ok" && (
              <p
                className={`text-[12.5px] font-medium leading-relaxed ${
                  verdict2.level === "stop" ? "text-destructive" : "text-muted-foreground"
                }`}
              >
                {verdict2.message}
              </p>
            )}
            <details className="rounded-lg border border-border bg-background/40 p-3">
              <summary className="cursor-pointer text-[12.5px] font-semibold text-foreground">
                Saved designs — presets &amp; recents (this browser only)
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex gap-2">
                  <Input
                    id="qr-preset-name"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name — e.g. Shop brand"
                    /* v1.6.0: a placeholder is not a label (psi-smoke
                       found this one unlabelled) — same fix as the v1.2
                       accessibility sweep */
                    aria-label="Preset name"
                    maxLength={30}
                    autoComplete="off"
                    className="flex-1"
                  />
                  <Button type="button" variant="outline" onClick={savePreset}>
                    <Save className="size-4" aria-hidden="true" />
                    Save
                  </Button>
                </div>
                {presets.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {presets.map((p, i) => (
                      <div
                        key={`${p.name}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-transparent px-2.5 py-1.5"
                      >
                        <span className="truncate text-[12.5px] text-foreground">{p.name}</span>
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => applyDesign(p.data)}
                            className="rounded-md px-2 py-1 text-[11.5px] font-semibold text-[var(--primary)] transition-colors hover:bg-accent"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePreset(i)}
                            aria-label={`Delete ${p.name}`}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {recents.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <p className="text-[11.5px] font-semibold text-muted-foreground">
                      Recent designs
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {recents.map((d, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => applyDesign(d)}
                          className="rounded-full border border-border px-2.5 py-1 text-[11.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          Design {recents.length - i}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                  Presets and recents live in this browser's storage — never
                  uploaded, gone when you clear site data. Logos and photos are
                  not saved; re-pick them after loading a design.
                </p>
              </div>
            </details>
          </div>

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
                disabled={!!logo || artActive}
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

          {/* ---- print sizing ---- */}
          <details className="rounded-xl border border-border bg-card/40 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-foreground">
              Print sizing — how big must it be?
            </summary>
            <div className="mt-4 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-scan-distance">Scanning distance</Label>
                  <Input
                    id="qr-scan-distance"
                    value={scanDistance}
                    onChange={(e) => setScanDistance(e.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-distance-unit">Unit</Label>
                  <Select
                    value={distanceUnit}
                    onValueChange={(v) => setDistanceUnit(v as "cm" | "inch")}
                  >
                    <SelectTrigger id="qr-distance-unit" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cm">Centimetres</SelectItem>
                      <SelectItem value="inch">Inches</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                People will scan it from about {scanDistance || 0} {unitLabel}: make
                the code at least{" "}
                <strong>
                  {hint.min.toFixed(1)} {unitLabel}
                </strong>{" "}
                ({hint.minOther}) wide — ideally{" "}
                <strong>
                  {hint.comfortable.toFixed(1)} {unitLabel}
                </strong>{" "}
                ({hint.comfyOther}). Rule of thumb: distance ÷ 10 minimum.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-print-cm">Exact width in cm</Label>
                  <Input
                    id="qr-print-cm"
                    value={printCm}
                    onChange={(e) => setPrintCm(e.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-print-dpi">DPI</Label>
                  <Input
                    id="qr-print-dpi"
                    value={printDpi}
                    onChange={(e) => setPrintDpi(e.target.value)}
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadPrint()}
                disabled={!payload || !!error}
              >
                <Download className="size-4" aria-hidden="true" />
                Export print-size PNG
              </Button>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                The export is pixel-exact for print: a 4 cm code at 300 DPI comes
                out 472 px wide — tell your print shop the DPI and the physical
                size.
              </p>
            </div>
          </details>

          {/* ---- animated export ---- */}
          <details className="rounded-xl border border-border bg-card/40 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-foreground">
              Animated code — GIF / APNG
            </summary>
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                The code's colours cycle around the wheel while the pattern stays
                identical in every frame — phones read it mid-animation exactly
                like the static preview. GIF for chat apps and social; APNG (a
                .png that animates) for full-colour fidelity.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-anim-frames">Frames</Label>
                  <Select value={animFrames} onValueChange={setAnimFrames}>
                    <SelectTrigger id="qr-anim-frames" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="4">4 — snappy</SelectItem>
                      <SelectItem value="6">6 — smooth</SelectItem>
                      <SelectItem value="8">8 — smoother</SelectItem>
                      <SelectItem value="12">12 — buttery</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="qr-anim-delay">Frame time — {animDelay}ms</Label>
                  <input
                    id="qr-anim-delay"
                    type="range"
                    min={60}
                    max={600}
                    step={10}
                    value={animDelay}
                    onChange={(e) => setAnimDelay(Number(e.target.value))}
                    className="w-full cursor-pointer accent-[var(--primary)]"
                  />
                </div>
              </div>
              <div className="flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void downloadGif()}
                  disabled={!payload || !!error || animBusy}
                  className="flex-1"
                >
                  <Film className="size-4" aria-hidden="true" />
                  GIF
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void downloadAnimApng()}
                  disabled={!payload || !!error || animBusy}
                  className="flex-1"
                >
                  <Film className="size-4" aria-hidden="true" />
                  APNG
                </Button>
              </div>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                Rendered at your chosen size capped at 512px, encoded on this
                device, frame one test-scanned before any file is made.
                Animated WebP stays out on purpose: browser canvas encoders are
                single-frame, and FreeSeak ships no new dependencies for it.
              </p>
            </div>
          </details>

          {/* ---- print label sheets ---- */}
          <details className="rounded-xl border border-border bg-card/40 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-foreground">
              Print label sheets — one code, a whole page
            </summary>
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">
                A print-ready A4 PDF with this code repeated in a label grid —
                cut it apart or peel from there. Same design, same verifier:
                what lands on paper is what passed the test scan.
              </p>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="qr-sheet-layout">Layout</Label>
                <Select
                  value={sheetLayout}
                  onValueChange={(v) => setSheetLayout(v as SheetLayout)}
                >
                  <SelectTrigger id="qr-sheet-layout" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SHEET_LAYOUTS.map((l) => (
                      <SelectItem key={l.value} value={l.value}>
                        {l.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadSheet()}
                disabled={!payload || !!error || sheetBusy}
              >
                <Printer className="size-4" aria-hidden="true" />
                Build the sheet PDF
              </Button>
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                The caption (if set) prints under every label in the built-in
                Noto Sans. Print at 100% / “actual size” for true dimensions.
              </p>
            </div>
          </details>

          <p className="mt-auto text-[12px] leading-relaxed text-muted-foreground">
            Tip: keep the code colour darker than the background — scanners read
            that far more reliably. Wi-Fi, contact, e-mail, SMS, WhatsApp,
            Telegram, Zoom, phone, map, calendar, crypto and UPI codes open the
            matching action on the phone instead of showing raw text.
          </p>
        </div>
      </div>

      {/* batch mode — full width below the two columns */}
      <QrBatch
        style={styleSpec}
        ecc={effectiveEcc}
        marginModules={Math.max(0, Math.min(8, parseInt(margin, 10) || 2))}
        sizePx={parseInt(size, 10) || 512}
      />
    </div>
  );
}

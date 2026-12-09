/* ============================================================================
 * QR payload builders + scannability check — pure string/number functions.
 * ----------------------------------------------------------------------------
 * Wi-Fi / vCard / e-mail / calendar payloads follow the de-facto QR content
 * standards (WIFI:, vCard 3.0, mailto:, iCalendar 2.0) so phone cameras open
 * the right action instead of showing raw text. The contrast check uses the
 * WCAG 2.x relative luminance formula — a QR code is read as a black/white
 * bitmap, so what matters is luminance difference, not hue.
 * ========================================================================== */

/* Wi-Fi field escaping per the WIFI: QR convention: \ ; , : " get a backslash */
function wifiEscape(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

export interface WifiPayloadInput {
  ssid: string;
  password?: string;
  encryption: "WPA" | "WEP" | "nopass";
  hidden?: boolean;
}

/** WIFI:T:WPA;S:MyNetwork;P:secret;H:false;; */
export function buildWifiPayload({
  ssid,
  password,
  encryption,
  hidden,
}: WifiPayloadInput): string {
  const parts = [`T:${encryption}`, `S:${wifiEscape(ssid)}`];
  if (encryption !== "nopass" && password) {
    parts.push(`P:${wifiEscape(password)}`);
  }
  parts.push(`H:${hidden ? "true" : "false"}`);
  return `WIFI:${parts.join(";")};;`;
}

/* vCard values: \ ; , are escaped, newlines become literal \n */
function vcardEscape(value: string): string {
  return value.replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
}

export interface VCardPayloadInput {
  fullName: string;
  org?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
}

/** vCard 3.0 — BEGIN:VCARD … END:VCARD */
export function buildVCardPayload({
  fullName,
  org,
  title,
  phone,
  email,
  website,
}: VCardPayloadInput): string {
  const name = fullName.trim();
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${vcardEscape(name)}`];
  /* N is the structured name — kept identical to FN, which readers accept */
  lines.push(`N:${vcardEscape(name)}`);
  if (org?.trim()) lines.push(`ORG:${vcardEscape(org.trim())}`);
  if (title?.trim()) lines.push(`TITLE:${vcardEscape(title.trim())}`);
  if (phone?.trim()) lines.push(`TEL;TYPE=CELL:${vcardEscape(phone.trim())}`);
  if (email?.trim())
    lines.push(`EMAIL;TYPE=INTERNET:${vcardEscape(email.trim())}`);
  if (website?.trim()) lines.push(`URL:${vcardEscape(website.trim())}`);
  lines.push("END:VCARD");
  return lines.join("\n");
}

export interface EmailPayloadInput {
  to: string;
  subject?: string;
  body?: string;
}

/** mailto: with encoded subject/body — cameras open the compose screen */
export function buildEmailPayload({ to, subject, body }: EmailPayloadInput): string {
  const email = to.trim();
  const params: string[] = [];
  if (subject?.trim())
    params.push(`subject=${encodeURIComponent(subject.trim())}`);
  if (body?.trim()) params.push(`body=${encodeURIComponent(body.trim())}`);
  return params.length > 0
    ? `mailto:${email}?${params.join("&")}`
    : `mailto:${email}`;
}

/* ---- v1.2.0: SMS, phone, WhatsApp and map-location payloads ------------- */

/** keep + and digits only — tel:/SMSTO: parsers want a diallable number */
function dialDigits(value: string): string {
  return value.trim().replace(/[^\d+]/g, "");
}

/** SMSTO:number:message — phones open the SMS app with a pre-filled draft */
export function buildSmsPayload({
  phone,
  message,
}: {
  phone: string;
  message?: string;
}): string {
  const body = message?.trim();
  const number = dialDigits(phone);
  return body ? `SMSTO:${number}:${body}` : `SMSTO:${number}`;
}

/** tel:number — phones open the dialer with the number ready to call */
export function buildPhonePayload(phone: string): string {
  return `tel:${dialDigits(phone)}`;
}

export interface WhatsAppPayloadInput {
  /** international format WITHOUT the leading + — wa.me wants bare digits */
  phone: string;
  message?: string;
}

/** https://wa.me/<digits>?text=… — opens a WhatsApp chat to that number */
export function buildWhatsAppPayload({ phone, message }: WhatsAppPayloadInput): string {
  const digits = phone.trim().replace(/\D/g, "");
  const base = `https://wa.me/${digits}`;
  return message?.trim()
    ? `${base}?text=${encodeURIComponent(message.trim())}`
    : base;
}

export interface LocationPayloadInput {
  lat: string;
  lng: string;
  /** optional pin name — shown next to the coordinates on the map */
  label?: string;
}

/** Google Maps URL with the pin — one link that opens a map on every platform */
export function buildLocationPayload({ lat, lng, label }: LocationPayloadInput): string {
  const q = `${lat.trim()},${lng.trim()}`;
  const name = label?.trim();
  return `https://maps.google.com/?q=${q}${
    name ? `(${encodeURIComponent(name)})` : ""
  }`;
}

/* ---- v1.3.0: calendar-event, crypto-payment and UPI payment payloads ----- */

/** "HH:MM" → minutes since midnight; null when absent or malformed */
function parseHHMM(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = +m[1], min = +m[2];
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** minutes since midnight → iCalendar "HHMMSS" */
function hhmmToICS(mins: number): string {
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
}

/** "YYYY-MM-DD" → { y, m, d }; null when the input is not a plain date */
function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/** y/m/d → compact iCalendar form "YYYYMMDD" */
function icsDate(p: { y: number; m: number; d: number }): string {
  return (
    `${String(p.y).padStart(4, "0")}` +
    `${String(p.m).padStart(2, "0")}${String(p.d).padStart(2, "0")}`
  );
}

/** add n days to a y/m/d triple (Date does the month-length arithmetic) */
function addDays(
  p: { y: number; m: number; d: number },
  n: number,
): { y: number; m: number; d: number } {
  const dt = new Date(Date.UTC(p.y, p.m - 1, p.d + n));
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

export interface CalendarPayloadInput {
  title: string;
  /** "YYYY-MM-DD" (the value <input type="date"> gives) */
  startDate: string;
  /** "HH:MM" — empty means an all-day event */
  startTime?: string;
  /** "YYYY-MM-DD" — omitted: same day (all-day) or start + 1 hour (timed) */
  endDate?: string;
  /** "HH:MM" — an end time at or before the start rolls past midnight */
  endTime?: string;
  location?: string;
  description?: string;
}

/**
 * BEGIN:VCALENDAR … VEVENT — phones offer to save the event to the calendar.
 * Times are "floating" (no timezone suffix): every reader treats them as the
 * phone's own local time, which is what a printed poster or invitation wants
 * — no timezone or DST conversion to get wrong. All-day DTEND is exclusive
 * (RFC 5545), so the chosen last day is stored as the following midnight.
 */
export function buildCalendarPayload({
  title,
  startDate,
  startTime,
  endDate,
  endTime,
  location,
  description,
}: CalendarPayloadInput): string {
  const summary = title.trim();
  const start = parseIsoDate(startDate);
  if (!summary || !start) return "";
  const startMin = parseHHMM(startTime ?? "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FreeSeak//QR Generator//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `SUMMARY:${vcardEscape(summary)}`,
  ];
  if (startMin === null) {
    /* all-day: DATE-valued DTSTART, exclusive DATE-valued DTEND */
    const endIso = parseIsoDate(endDate ?? "") ?? start;
    lines.push(`DTSTART;VALUE=DATE:${icsDate(start)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDate(addDays(endIso, 1))}`);
  } else {
    let endMin = parseHHMM(endTime ?? "");
    if (endMin === null) endMin = startMin + 60; /* default duration: 1 hour */
    if (endMin <= startMin) endMin += 24 * 60; /* rolled past midnight */
    let dayShift = 0;
    while (endMin >= 24 * 60) {
      endMin -= 24 * 60;
      dayShift++;
    }
    const endIso = parseIsoDate(endDate ?? "") ?? start;
    lines.push(`DTSTART:${icsDate(start)}T${hhmmToICS(startMin)}`);
    lines.push(`DTEND:${icsDate(addDays(endIso, dayShift))}T${hhmmToICS(endMin)}`);
  }
  if (location?.trim()) lines.push(`LOCATION:${vcardEscape(location.trim())}`);
  if (description?.trim())
    lines.push(`DESCRIPTION:${vcardEscape(description.trim())}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\n");
}

export type CryptoCoin = "btc" | "eth" | "ltc";

export interface CryptoPayloadInput {
  coin: CryptoCoin;
  address: string;
  /** decimal amount — BTC/LTC ≤ 8 decimals, ETH ≤ 18; invalid amounts are dropped */
  amount?: string;
  /** BIP-21 label — Bitcoin & Litecoin only; ERC-681 has no such param */
  label?: string;
}

/** decimal ETH → integer wei via BigInt (no float rounding); null when unparsable.
    (BigInt constructor form, not 10n literals — the project's TS target predates ES2020) */
const WEI_PER_ETH = BigInt("1000000000000000000"); /* 10^18 */
function ethToWei(value: string): string | null {
  const m = /^(\d+)(?:\.(\d{1,18}))?$/.exec(value.trim());
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(18, "0");
  return (BigInt(m[1]) * WEI_PER_ETH + BigInt(frac)).toString();
}

/**
 * BIP-21 style payment URI (bitcoin:/litecoin:) or ERC-681 (ethereum:) —
 * wallets open a pre-filled send screen. An unparsable amount is dropped
 * rather than guessed: a wrong digit in a payment is worse than no amount.
 */
export function buildCryptoPayload({
  coin,
  address,
  amount,
  label,
}: CryptoPayloadInput): string {
  const addr = address.trim();
  const valid =
    coin === "eth"
      ? /^0x[a-fA-F0-9]{40}$/.test(addr)
      : /^[a-zA-Z0-9]+$/.test(addr); /* base58 or bech32 charset */
  if (!valid) return "";
  const scheme =
    coin === "btc" ? "bitcoin" : coin === "ltc" ? "litecoin" : "ethereum";
  const params: string[] = [];
  if (coin === "eth") {
    const wei = ethToWei(amount ?? "");
    if (wei && wei !== "0") params.push(`value=${wei}`);
  } else {
    const a = amount?.trim();
    if (a && /^\d+(\.\d{1,8})?$/.test(a)) params.push(`amount=${a}`);
    if (label?.trim()) params.push(`label=${encodeURIComponent(label.trim())}`);
  }
  return params.length > 0
    ? `${scheme}:${addr}?${params.join("&")}`
    : `${scheme}:${addr}`;
}

export interface UpiPayloadInput {
  /** UPI ID (VPA) — must contain "@" (e.g. shop@okaxis) */
  payeeVpa: string;
  payeeName?: string;
  /** decimal rupees ≤ 2 decimals — omitted: the payer types the amount */
  amount?: string;
  note?: string;
}

/**
 * upi://pay deep link — the standard every Indian UPI app (GPay, PhonePe,
 * Paytm, BHIM) reads: it opens the app with the payee (and amount) ready.
 */
export function buildUpiPayload({
  payeeVpa,
  payeeName,
  amount,
  note,
}: UpiPayloadInput): string {
  const vpa = payeeVpa.trim();
  if (!vpa.includes("@")) return "";
  const params = [`pa=${encodeURIComponent(vpa)}`];
  if (payeeName?.trim())
    params.push(`pn=${encodeURIComponent(payeeName.trim())}`);
  const a = amount?.trim();
  if (a && /^\d+(\.\d{1,2})?$/.test(a)) params.push(`am=${a}`);
  params.push("cu=INR");
  if (note?.trim()) params.push(`tn=${encodeURIComponent(note.trim())}`);
  return `upi://pay?${params.join("&")}`;
}

/* ---- v1.4.0: Telegram, Zoom and MECARD payloads ---------------------------- */

/** https://t.me/<handle> — opens the Telegram chat or profile for that
    username; the leading @ is optional and stripped */
export function buildTelegramPayload(username: string): string {
  const handle = username.trim().replace(/^@/, "").replace(/\s+/g, "");
  return handle ? `https://t.me/${encodeURIComponent(handle)}` : "";
}

export interface ZoomPayloadInput {
  /** numeric meeting ID — digits only */
  meetingId: string;
  passcode?: string;
}

/** https://zoom.us/j/<id>?pwd=… — one tap into a Zoom meeting; the passcode
    rides along when the room has one */
export function buildZoomPayload({ meetingId, passcode }: ZoomPayloadInput): string {
  const id = meetingId.trim().replace(/\D/g, "");
  if (!id) return "";
  const pwd = passcode?.trim();
  return pwd
    ? `https://zoom.us/j/${id}?pwd=${encodeURIComponent(pwd)}`
    : `https://zoom.us/j/${id}`;
}

export interface MecardPayloadInput {
  fullName: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
}

/** MECARD:N:…;TEL:…;EMAIL:…;URL:…;ADR:…;; — the compact contact format many
    phone readers parse alongside vCard; the name is the one required field */
export function buildMecardPayload({
  fullName,
  phone,
  email,
  website,
  address,
}: MecardPayloadInput): string {
  const esc = (value: string) => value.replace(/([\\;,:"])/g, "\\$1");
  const name = fullName.trim();
  if (!name) return "";
  const parts = [`N:${esc(name)}`];
  if (phone?.trim()) parts.push(`TEL:${esc(phone.trim())}`);
  if (email?.trim()) parts.push(`EMAIL:${esc(email.trim())}`);
  if (website?.trim()) parts.push(`URL:${esc(website.trim())}`);
  if (address?.trim()) parts.push(`ADR:${esc(address.trim())}`);
  return `MECARD:${parts.join(";")};;`;
}

/* ---- scannability: WCAG contrast between code and background ------------- */

/** relative luminance (WCAG 2.x) of a #rgb or #rrggbb colour; 0 when unparsable */
export function relativeLuminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const chan = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

/** WCAG contrast ratio (1 = identical, 21 = black on white) */
export function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ContrastVerdict {
  ratio: number;
  level: "stop" | "weak" | "mild" | "ok";
  /** null when ok — otherwise an honest message for the UI */
  message: string | null;
}

export function contrastVerdict(dark: string, light: string): ContrastVerdict {
  const ratio = contrastRatio(dark, light);
  if (ratio < 1.2) {
    return {
      ratio,
      level: "stop",
      message:
        "The code and background are nearly the same colour — scanners won't read that. Pick two very different colours.",
    };
  }
  if (ratio < 3) {
    return {
      ratio,
      level: "weak",
      message: `Contrast is only ${ratio.toFixed(1)}:1 — many scanners will struggle. Use a much darker code on a much lighter background (aim for 5:1 or better).`,
    };
  }
  if (ratio < 5) {
    return {
      ratio,
      level: "mild",
      message: `Contrast is ${ratio.toFixed(1)}:1 — it should scan, but a darker code on a lighter background is more reliable (aim for 5:1 or better).`,
    };
  }
  return { ratio, level: "ok", message: null };
}

/* ---- v1.3.0: what's inside a scanned code (used by the QR Scanner) ------- */

export type QrContentKind =
  | "link"
  | "wifi"
  | "vcard"
  | "calendar"
  | "email"
  | "sms"
  | "phone"
  | "whatsapp"
  | "telegram"
  | "zoom"
  | "location"
  | "crypto"
  | "upi"
  | "text";

export interface QrContentClass {
  kind: QrContentKind;
  label: string;
}

/** recognise the payload families this project generates — the scanner UI
    shows the label next to the raw content so people know what a code does */
export function classifyQrContent(raw: string): QrContentClass {
  const v = raw.trim();
  const isLink = /^https?:\/\//i.test(v) || /^www\./i.test(v);
  if (/^WIFI:/i.test(v)) return { kind: "wifi", label: "Wi-Fi network" };
  if (/^BEGIN:VCARD/i.test(v)) return { kind: "vcard", label: "Contact card" };
  if (/^MECARD:/i.test(v))
    return { kind: "vcard", label: "Contact card (MECARD)" };
  if (/^BEGIN:VCALENDAR/i.test(v))
    return { kind: "calendar", label: "Calendar event" };
  if (/^mailto:/i.test(v)) return { kind: "email", label: "E-mail draft" };
  if (/^SMSTO:/i.test(v) || /^sms:/i.test(v))
    return { kind: "sms", label: "SMS draft" };
  if (/^tel:/i.test(v)) return { kind: "phone", label: "Phone number" };
  if (/^upi:\/\//i.test(v)) return { kind: "upi", label: "UPI payment" };
  if (/^(bitcoin|ethereum|litecoin|bitcoincash):/i.test(v))
    return { kind: "crypto", label: "Crypto payment" };
  if (/^geo:/i.test(v)) return { kind: "location", label: "Map location" };
  if (isLink && /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(v))
    return { kind: "whatsapp", label: "WhatsApp chat" };
  if (isLink && /^https?:\/\/t\.me\//i.test(v))
    return { kind: "telegram", label: "Telegram chat" };
  if (isLink && /^https?:\/\/(www\.)?zoom\.us\//i.test(v))
    return { kind: "zoom", label: "Zoom meeting" };
  if (
    isLink &&
    (/^https?:\/\/maps\.google\.com\//i.test(v) ||
      /^https?:\/\/(www\.)?google\.[a-z.]+\/maps\//i.test(v))
  )
    return { kind: "location", label: "Map location" };
  if (isLink) return { kind: "link", label: "Website link" };
  return { kind: "text", label: "Plain text" };
}

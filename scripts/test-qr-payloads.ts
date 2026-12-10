/* QR payload + contrast verification — run with: bun scripts/test-qr-payloads.ts */
import {
  buildCalendarPayload,
  buildMecardPayload,
  buildCryptoPayload,
  buildEmailPayload,
  buildLocationPayload,
  buildPhonePayload,
  buildSmsPayload,
  buildTelegramPayload,
  buildUpiPayload,
  buildVCardPayload,
  buildWhatsAppPayload,
  buildWifiPayload,
  buildZoomPayload,
  classifyQrContent,
  contrastRatio,
  contrastVerdict,
} from "../src/lib/qr-payloads";
import {
  buildDesignHref,
  decodeDesign,
  encodeDesign,
  LEGACY_DESIGN_STRIP_SNIPPET,
  moveLegacyDesignQuery,
  parseDesignAddress,
  type QrDesignFields,
} from "../src/lib/qr-design-link";

let failures = 0;
function eq(label: string, got: unknown, want: unknown) {
  const ok = got === want;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`}`);
}

// Wi-Fi payload + escaping
eq("wifi basic", buildWifiPayload({ ssid: "HomeNet", password: "pw12345", encryption: "WPA" }),
  "WIFI:T:WPA;S:HomeNet;P:pw12345;H:false;;");
eq("wifi escapes ; , : \" \\", buildWifiPayload({ ssid: 'a;b,c:d"e\\f', password: "x", encryption: "WPA" }),
  'WIFI:T:WPA;S:a\\;b\\,c\\:d\\"e\\\\f;P:x;H:false;;');
eq("wifi nopass drops P", buildWifiPayload({ ssid: "Cafe", encryption: "nopass", password: "ignored" }),
  "WIFI:T:nopass;S:Cafe;H:false;;");
eq("wifi hidden", buildWifiPayload({ ssid: "N", encryption: "WEP", password: "k", hidden: true }),
  "WIFI:T:WEP;S:N;P:k;H:true;;");

// vCard
const vc = buildVCardPayload({ fullName: "A. B. Smith", org: "Acme, Ltd", title: "CEO", phone: "+92 300 1234567", email: "a@b.pk", website: "https://x.pk" });
eq("vcard begin", vc.startsWith("BEGIN:VCARD\nVERSION:3.0\nFN:A. B. Smith\nN:A. B. Smith\n"), true);
eq("vcard escapes comma in org", vc.includes("ORG:Acme\\, Ltd"), true);
eq("vcard tel", vc.includes("TEL;TYPE=CELL:+92 300 1234567"), true);
eq("vcard end", vc.endsWith("END:VCARD"), true);
eq("vcard skips empties", buildVCardPayload({ fullName: "X" }), "BEGIN:VCARD\nVERSION:3.0\nFN:X\nN:X\nEND:VCARD");

// E-mail
eq("mailto bare", buildEmailPayload({ to: "a@b.pk" }), "mailto:a@b.pk");
eq("mailto encoded", buildEmailPayload({ to: "a@b.pk", subject: "Hi there", body: "Line1&Line 2" }),
  "mailto:a@b.pk?subject=Hi%20there&body=Line1%26Line%202");

// v1.2.0: SMS / phone / WhatsApp / location
eq("sms with message, spaces stripped", buildSmsPayload({ phone: "+92 300 1234567", message: "Salam" }),
  "SMSTO:+923001234567:Salam");
eq("sms without message", buildSmsPayload({ phone: "03001234567" }), "SMSTO:03001234567");
eq("phone payload", buildPhonePayload("+92 300 1234567"), "tel:+923001234567");
eq("whatsapp bare digits", buildWhatsAppPayload({ phone: "+92 300 1234567" }),
  "https://wa.me/923001234567");
eq("whatsapp with message", buildWhatsAppPayload({ phone: "923001234567", message: "Order & hello" }),
  "https://wa.me/923001234567?text=Order%20%26%20hello");
eq("location pin", buildLocationPayload({ lat: "31.5204", lng: "74.3587" }),
  "https://maps.google.com/?q=31.5204,74.3587");
eq("location pin with label", buildLocationPayload({ lat: "31.5204", lng: "74.3587", label: "Lahore office" }),
  "https://maps.google.com/?q=31.5204,74.3587(Lahore%20office)");

// v1.3.0: calendar / crypto / UPI payloads
const cal1 = buildCalendarPayload({ title: "Team meeting", startDate: "2026-12-25" });
eq("calendar all-day DTSTART", cal1.includes("DTSTART;VALUE=DATE:20261225"), true);
eq("calendar all-day exclusive DTEND", cal1.includes("DTEND;VALUE=DATE:20261226"), true);
eq("calendar wraps in VCALENDAR", cal1.startsWith("BEGIN:VCALENDAR") && cal1.endsWith("END:VCALENDAR"), true);
eq("calendar multi-day DTEND", buildCalendarPayload({ title: "Offsite", startDate: "2026-12-25", endDate: "2026-12-27" }).includes("DTEND;VALUE=DATE:20261228"), true);
const cal3 = buildCalendarPayload({ title: "Standup", startDate: "2026-12-25", startTime: "14:30" });
eq("calendar timed DTSTART", cal3.includes("DTSTART:20261225T143000"), true);
eq("calendar default 1h DTEND", cal3.includes("DTEND:20261225T153000"), true);
eq("calendar midnight-crossing DTEND", buildCalendarPayload({ title: "New year eve", startDate: "2026-12-31", startTime: "23:30", endTime: "00:30" }).includes("DTEND:20270101T003000"), true);
eq("calendar escapes comma in title", buildCalendarPayload({ title: "AGM, Q&A", startDate: "2026-12-25" }).includes("SUMMARY:AGM\\, Q&A"), true);
eq("calendar blank title -> empty", buildCalendarPayload({ title: "  ", startDate: "2026-12-25" }), "");
eq("calendar bad date -> empty", buildCalendarPayload({ title: "X", startDate: "25/12/2026" }), "");

eq("crypto btc amount+label", buildCryptoPayload({ coin: "btc", address: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", amount: "0.25", label: "Coffee" }),
  "bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?amount=0.25&label=Coffee");
eq("crypto btc drops bad amount", buildCryptoPayload({ coin: "btc", address: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", amount: "0.123456789" }),
  "bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa");
eq("crypto eth wei conversion", buildCryptoPayload({ coin: "eth", address: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F", amount: "1.5" }),
  "ethereum:0x71C7656EC7ab88b098defB751B7401B5f6d8976F?value=1500000000000000000");
eq("crypto eth bad address -> empty", buildCryptoPayload({ coin: "eth", address: "0x123", amount: "1" }), "");
eq("crypto ltc bare", buildCryptoPayload({ coin: "ltc", address: "ltc1qxyzabc123" }), "litecoin:ltc1qxyzabc123");

eq("upi full", buildUpiPayload({ payeeVpa: "shop@okaxis", payeeName: "Corner Shop", amount: "250", note: "Order 12" }),
  "upi://pay?pa=shop%40okaxis&pn=Corner%20Shop&am=250&cu=INR&tn=Order%2012");
eq("upi missing @ -> empty", buildUpiPayload({ payeeVpa: "shop.okaxis" }), "");
eq("upi drops 3-decimal amount", buildUpiPayload({ payeeVpa: "a@b", amount: "10.555" }),
  "upi://pay?pa=a%40b&cu=INR");

// v1.3.0: classification of scanned content (QR Scanner)
eq("classify wifi", classifyQrContent("WIFI:T:WPA;S:x;;").kind, "wifi");
eq("classify vcard", classifyQrContent("BEGIN:VCARD\nVERSION:3.0").kind, "vcard");
eq("classify calendar", classifyQrContent("BEGIN:VCALENDAR\nVERSION:2.0").kind, "calendar");
eq("classify mailto", classifyQrContent("mailto:a@b.pk").kind, "email");
eq("classify sms", classifyQrContent("SMSTO:+923001234567:Hi").kind, "sms");
eq("classify phone", classifyQrContent("tel:+923001234567").kind, "phone");
eq("classify whatsapp link", classifyQrContent("https://wa.me/923001234567").kind, "whatsapp");
eq("classify maps link", classifyQrContent("https://maps.google.com/?q=31.5,74.3").kind, "location");
eq("classify upi", classifyQrContent("upi://pay?pa=x@y").kind, "upi");
eq("classify crypto", classifyQrContent("bitcoin:1A1zP1").kind, "crypto");
eq("classify link", classifyQrContent("https://example.com").kind, "link");
eq("classify text", classifyQrContent("just words").kind, "text");

// v1.4.0: Telegram, Zoom and MECARD payloads
eq("telegram strips @", buildTelegramPayload("@freeseak"), "https://t.me/freeseak");
eq("telegram plain handle", buildTelegramPayload("freeseak"), "https://t.me/freeseak");
eq("telegram strips spaces", buildTelegramPayload("  free seak "), "https://t.me/freeseak");
eq("telegram empty -> empty", buildTelegramPayload("   "), "");
eq("zoom id only", buildZoomPayload({ meetingId: "912 3456 7890" }), "https://zoom.us/j/91234567890");
eq("zoom id + passcode", buildZoomPayload({ meetingId: "91234567890", passcode: "abc 12" }),
  "https://zoom.us/j/91234567890?pwd=abc%2012");
eq("zoom no digits -> empty", buildZoomPayload({ meetingId: "none" }), "");
eq("mecard full", buildMecardPayload({ fullName: "Ahmed Raza", phone: "+923001234567", email: "a@b.pk" }),
  "MECARD:N:Ahmed Raza;TEL:+923001234567;EMAIL:a@b.pk;;");
eq("mecard escapes ; , :", buildMecardPayload({ fullName: "A;B,C:D" }), "MECARD:N:A\\;B\\,C\\:D;;");
eq("mecard name required", buildMecardPayload({ fullName: "  " }), "");
eq("mecard url + address", buildMecardPayload({ fullName: "X", website: "https://x.pk", address: "Lahore" }),
  "MECARD:N:X;URL:https\\://x.pk;ADR:Lahore;;");

// v1.4.0: classification of the new families
eq("classify telegram", classifyQrContent("https://t.me/freeseak").kind, "telegram");
eq("classify zoom", classifyQrContent("https://zoom.us/j/91234567890?pwd=x").kind, "zoom");
eq("classify mecard", classifyQrContent("MECARD:N:Ahmed;;").kind, "vcard");

// v1.6.1: the design-link codec, the fragment share form and the legacy clean-up
const sampleDesign: QrDesignFields = {
  v: 1, m: "wifi", d: buildWifiPayload({ ssid: "Cafe Free", password: "s3crét&2", encryption: "WPA" }),
  st: "dots", fc: "#173B70", cp: "Scan me",
};
eq("design round-trip", JSON.stringify(decodeDesign(encodeDesign(sampleDesign))), JSON.stringify(sampleDesign));
eq("broken design -> null", decodeDesign("not base64!"), null);
eq("foreign version -> null", decodeDesign(encodeDesign({ v: 9 } as QrDesignFields)), null);
const designHref = buildDesignHref("/tools/qr-generator", sampleDesign);
eq("design link uses the fragment only", designHref.startsWith("/tools/qr-generator#d=") && !designHref.includes("?"), true);
eq("design link restores the design", JSON.stringify(decodeDesign(designHref.slice(designHref.indexOf("#d=") + 3))), JSON.stringify(sampleDesign));
const fromFragment = parseDesignAddress("", "#d=" + encodeDesign(sampleDesign));
eq("fragment read", JSON.stringify(fromFragment.design), JSON.stringify(sampleDesign));
eq("fragment is not the legacy form", fromFragment.legacy, false);
const fromLegacy = parseDesignAddress("?d=" + encodeDesign(sampleDesign), "");
eq("legacy query still restores the design", JSON.stringify(fromLegacy.design), JSON.stringify(sampleDesign));
eq("legacy query is flagged", fromLegacy.legacy, true);
eq("no design in the address", parseDesignAddress("?utm_source=x", "").design, null);
const moved = moveLegacyDesignQuery("?d=abc&keep=1", "");
eq("legacy move keeps other parameters", moved && moved.query, "?keep=1");
eq("legacy move parks the value in the fragment", moved && moved.hash, "#d=abc");
eq("legacy move leaves a non-design hash alone", JSON.stringify(moveLegacyDesignQuery("?d=abc", "#tools")),
  JSON.stringify({ query: "", hash: "#tools" }));
eq("nothing to move", moveLegacyDesignQuery("?keep=1", ""), null);
// the layout's before-anything snippet behaves exactly like moveLegacyDesignQuery
function runSnippet(search: string, hash: string): string | null {
  const fake = { search, hash, pathname: "/tools/qr-generator" };
  let replaced: string | null = null;
  new Function("location", "history", LEGACY_DESIGN_STRIP_SNIPPET)(fake, {
    replaceState: (_a: unknown, _b: unknown, url: string) => { replaced = url; },
  });
  return replaced;
}
eq("strip snippet rewrites an old link", runSnippet("?d=abc&keep=1", ""), "/tools/qr-generator?keep=1#d=abc");
eq("strip snippet is a no-op without a d value", runSnippet("?utm_source=x", ""), null);
eq("strip snippet keeps a design hash that is already there", runSnippet("?d=old", "#d=new"), "/tools/qr-generator#d=new");

// Contrast
eq("contrast black/white = 21", Math.round(contrastRatio("#000000", "#FFFFFF") * 100) / 100, 21);
eq("contrast identical = 1", contrastRatio("#173B70", "#173B70"), 1);
const v1 = contrastVerdict("#173B70", "#FFFFFF");
eq("brand-on-white ok", v1.level === "ok" && v1.message === null, true);
eq("same colours -> stop", contrastVerdict("#123456", "#123456").level, "stop");
eq("mid grey on white -> weak", contrastVerdict("#B0B0B0", "#FFFFFF").level, "weak");
console.log(failures === 0 ? "\nALL QR PAYLOAD TESTS PASSED" : `\n${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

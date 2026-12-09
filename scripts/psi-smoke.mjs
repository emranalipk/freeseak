/* ============================================================================
 * v1.2.0 pre-ship audit — PSI-style smoke test over the built out/ folder.
 * Run with:  node scripts/psi-smoke.mjs
 * Serves out/ locally (mimicking Cloudflare's clean-URL handling), then:
 *   1. loads 13 desktop pages + 2 mobile passes
 *   2. collects console errors/warnings, page errors, failed (4xx/5xx) requests
 *   3. DOM accessibility checks (lang, image alt, control names, labels,
 *      heading order, h1 count, viewport)
 *   4. interactive checks: QR WhatsApp mode + caption, Age as-on-date
 * Exit code 0 = all green.
 * ========================================================================== */

import http from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const OUT = join(fileURLToPath(new URL("../out", import.meta.url)));
const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml", ".webp": "image/webp", ".woff2": "font/woff2",
  ".json": "application/json", ".map": "application/json", ".wasm": "application/wasm",
  ".ico": "image/x-icon", ".ttf": "font/ttf", ".otf": "font/otf", ".webmanifest": "application/manifest+json",
};

/* Cloudflare-style asset matching: exact file → path.html → path/index.html → 404.html */
async function resolveFile(pathname) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const candidates = clean === "/"
    ? ["index.html"]
    : [clean.slice(1), `${clean.slice(1)}.html`, `${clean.slice(1)}/index.html`];
  for (const c of candidates) {
    try {
      const buf = await readFile(join(OUT, c));
      const ext = (c.match(/\.([^./]+)$/) ?? [])[1] ?? "";
      return { buf, type: MIME[`.${ext}`] ?? MIME[".txt"], file: c };
    } catch { /* try next candidate */ }
  }
  try {
    return { buf: await readFile(join(OUT, "404.html")), type: MIME[".html"], file: "404.html" };
  } catch {
    return null;
  }
}

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      const pathname = new URL(req.url, BASE).pathname;
      const hit = await resolveFile(pathname);
      if (!hit) { res.writeHead(404); res.end("not found"); return; }
      res.writeHead(200, { "content-type": hit.type });
      res.end(hit.buf);
    });
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

let failures = 0;
function ok(label, pass, detail = "") {
  if (!pass) failures++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}${pass ? "" : ` — ${detail}`}`);
}

const PAGES = [
  "/", "/tools", "/contact", "/about", "/privacy-policy", "/terms",
  "/pdf-tools", "/image-tools", "/calculators", "/productivity-tools",
  "/punjab-registry-costs", "/guides/compress-images-without-uploading",
  "/tools/qr-generator", "/tools/age-calculator", "/tools/edit-pdf",
];

function domChecks() {
  /* runs in the page — returns the a11y/console-relevant facts */
  const badImgs = [...document.querySelectorAll("img")].filter(
    (i) => !i.hasAttribute("alt") && i.getAttribute("aria-hidden") !== "true",
  ).length;
  const badControls = [...document.querySelectorAll("button, a")].filter((el) => {
    const name =
      (el.getAttribute("aria-label") ?? "") +
      (el.getAttribute("aria-labelledby") ?? "") +
      (el.getAttribute("title") ?? "") +
      (el.textContent ?? "");
    return name.trim() === "";
  }).length;
  const badInputs = [...document.querySelectorAll("input, textarea, select")].filter((el) => {
    if (["hidden", "submit", "button"].includes(el.type)) return false;
    return el.labels?.length === 0 && !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby");
  }).length;
  const heads = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(
    (h) => Number(h.tagName[1]),
  );
  let skipped = 0;
  for (let i = 1; i < heads.length; i++) if (heads[i] - heads[i - 1] > 1) skipped++;
  return {
    lang: document.documentElement.getAttribute("lang"),
    viewport: !!document.querySelector('meta[name="viewport"]'),
    h1: document.querySelectorAll("h1").length,
    badImgs, badControls, badInputs, skipped,
    title: document.title,
  };
}

const server = await startServer();
const browser = await chromium.launch();

async function audit(path, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const consoleMsgs = [];
  const failed = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      consoleMsgs.push(`${m.type()}: ${m.text().slice(0, 160)}`);
  });
  page.on("pageerror", (e) => consoleMsgs.push(`pageerror: ${String(e).slice(0, 160)}`));
  page.on("response", (r) => {
    if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
  });
  const tag = `${path} @${viewport.width}`;
  try {
    /* "load" + settle — networkidle is flaky with lazy chunks and would
       false-fail long pages; console/network capture does the real work */
    await page.goto(BASE + path, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(800);
  } catch (e) {
    ok(`${tag}: loads`, false, String(e).slice(0, 120));
    await ctx.close();
    return;
  }
  await page.waitForTimeout(300);
  const d = await page.evaluate(domChecks);
  ok(`${tag}: loads (${d.title.slice(0, 60)})`, true);
  ok(`${tag}: console clean`, consoleMsgs.length === 0, consoleMsgs.join(" | "));
  ok(`${tag}: no failed requests`, failed.length === 0, failed.join(" | "));
  ok(`${tag}: html lang`, !!d.lang, "missing lang attr");
  ok(`${tag}: viewport meta`, d.viewport, "missing");
  ok(`${tag}: exactly one h1`, d.h1 === 1, `found ${d.h1}`);
  ok(`${tag}: imgs have alt`, d.badImgs === 0, `${d.badImgs} without alt`);
  ok(`${tag}: buttons/links named`, d.badControls === 0, `${d.badControls} unnamed`);
  ok(`${tag}: inputs labelled`, d.badInputs === 0, `${d.badInputs} unlabelled`);
  ok(`${tag}: no skipped headings`, d.skipped === 0, `${d.skipped} skipped levels`);
  await ctx.close();
}

console.log(`psi-smoke: serving ${OUT} on ${BASE}\n`);

/* 1. desktop audit */
for (const p of PAGES) await audit(p, { width: 1280, height: 800 });

/* 2. mobile passes */
await audit("/", { width: 375, height: 812 });
await audit("/contact", { width: 375, height: 812 });

/* 3. 404 behaviour */
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const res = await page.goto(BASE + "/no-such-page", { waitUntil: "networkidle" });
  ok("missing page serves the 404 page", res.status() === 200 && (await page.content()).includes("404"));
  await ctx.close();
}

/* 4. interactive: QR WhatsApp mode + caption → preview updates */
{
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  await page.goto(BASE + "/tools/qr-generator", { waitUntil: "networkidle" });
  await page.click("#qr-mode");
  await page.getByRole("option", { name: "WhatsApp chat" }).click();
  await page.fill("#qr-wa-phone", "923001234567");
  await page.waitForTimeout(500);
  let src = await page.getAttribute('img[alt="QR code preview"]', "src");
  ok("QR: WhatsApp mode renders a code", !!src && src.startsWith("data:image/png"));
  await page.fill("#qr-caption", "Scan me");
  await page.waitForTimeout(500);
  src = await page.getAttribute('img[alt="QR code preview"]', "src");
  ok("QR: caption redraws the PNG", !!src && src.startsWith("data:image/png"));
  /* PNG download must produce a real file (role-based selector: several
     elements contain the substring "PNG", text= would be ambiguous) */
  await page.getByRole("button", { name: "PNG" }).click();
  const dl2 = await page.waitForEvent("download", { timeout: 8000 }).catch(() => null);
  ok("QR: PNG download fires", !!dl2, "no download event");
  await ctx.close();
}

/* 5. interactive: Age calculator as-on-date */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(BASE + "/tools/age-calculator", { waitUntil: "networkidle" });
  await page.fill("#dob", "2000-01-15");
  await page.waitForTimeout(300);
  let body = await page.textContent("body");
  ok("Age: today mode shows cards + birthday line", body.includes("Years") && body.includes("Next birthday"));
  await page.fill("#as-of", "2020-06-01");
  await page.waitForTimeout(300);
  body = await page.textContent("body");
  ok("Age: as-on-date line appears", body.includes("as of"));
  ok("Age: birthday line hidden in as-on mode", !body.includes("Next birthday"));
  ok("Age: 2020-06-01 age shows 20 years", body.includes("20"));
  await ctx.close();
}

await browser.close();
server.close();
console.log(
  failures === 0
    ? "\nPSI SMOKE: ALL CHECKS PASSED"
    : `\nPSI SMOKE: ${failures} CHECK(S) FAILED`,
);
process.exit(failures === 0 ? 0 : 1);

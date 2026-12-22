#!/usr/bin/env node
/* V1.16.15 FIX 1 probe — the Enhance preview pipeline, pixel-diff asserted.
 * Every step the owner demanded: sliders, presets, Auto Tune, APPLY, Undo,
 * Download — each must MOVE PIXELS, desktop and 360px, zero console errors. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { execSync } from "node:child_process";

const OUT = join(process.cwd(), "out");
const BASE = "/home/z/my-project/work/v11612";
const SHOTS = join(BASE, "fix-shots");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(join(BASE, "fix-downloads"), { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".ico": "image/x-icon", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(OUT, p);
  if (existsSync(file + ".html")) file += ".html";
  else if (existsSync(join(file, "index.html"))) file = join(file, "index.html");
  if (!existsSync(file) || !extname(file)) file = join(OUT, "404.html");
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4670, r));

const results = [];
const record = (step, ok, detail = "") => {
  results.push({ step, ok, detail: String(detail).slice(0, 200) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? ` — ${String(detail).slice(0, 130)}` : ""}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
let consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message.slice(0, 160)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 160)); });

/* preview canvas stats: mean luma + a pixel-diff hash against a snapshot */
const stats = () => page.evaluate(() => {
  const c = document.querySelector('[aria-label="Image preview"]');
  if (!c) return null;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const w = c.width, h = c.height;
  const d = ctx.getImageData(0, 0, w, h).data;
  let sum = 0, chroma = 0, n = 0;
  for (let i = 0; i < d.length; i += 4 * 97) {
    sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    chroma += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
    n++;
  }
  let sq = 0, bias = 0;
  for (let i = 0; i < d.length; i += 4 * 97) {
    const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    sq += (l - sum / n) * (l - sum / n);
    bias += d[i] - d[i + 2];
  }
  return { luma: sum / n, chroma: chroma / n, std: Math.sqrt(sq / n), bias: bias / n, w, h };
});
const moved = (a, b, min = 1.5) => a && b && (Math.abs(a.luma - b.luma) >= min || Math.abs((a.chroma ?? 0) - (b.chroma ?? 0)) >= min || Math.abs((a.std ?? 0) - (b.std ?? 0)) >= min || Math.abs((a.bias ?? 0) - (b.bias ?? 0)) >= min);
async function nudge(id, times) {
  const r = page.locator(`#${id}`).first();
  await r.scrollIntoViewIfNeeded();
  /* the sliders disable while a render is in flight — wait for the
     control to be live, otherwise the keystrokes land nowhere */
  await page.waitForFunction((elId) => {
    const el = document.getElementById(elId);
    return el != null && el.disabled !== true;
  }, id, { timeout: 30000 }).catch(() => {});
  const before = await r.inputValue();
  await r.focus();
  await page.waitForTimeout(120);
  for (let i = 0; i < times; i++) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(200);
  const after = await r.inputValue();
  if (after === before) {
    /* focus was stolen (a re-render races the focus) — click, then retry */
    await r.click({ force: true });
    await r.focus();
    for (let i = 0; i < times; i++) await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(1300);
}
async function downloadTo(tag) {
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    page.locator('[data-testid="panel-download"]:visible').click(),
  ]);
  const path = join(BASE, "fix-downloads", `${tag}${extname(await dl.suggestedFilename()) || ".jpg"}`);
  await dl.saveAs(path);
  return path;
}
const fileLuma = (p) => Number(execSync(`python3 -c "
from PIL import Image
im = Image.open('${p}').convert('L')
w,h = im.size
px = im.load()
s=0; n=0
for y in range(0,h,9):
  for x in range(0,w,9): s += px[x,y]; n += 1
print(s/n)
"`).toString().trim());

/* ---------- the pipeline, desktop ---------- */
await page.goto("http://localhost:4670/tools/enhance-image", { waitUntil: "load" });
await page.waitForSelector('[data-testid="standalone-tool"]', { timeout: 30000 });
await page.locator('input[type="file"]').first().setInputFiles(join(BASE, "test-gradient.png"));
await page.waitForSelector('[data-testid="standalone-stage-controls"]', { timeout: 45000 });
await page.waitForTimeout(1500);
const s0 = await stats();
record("baseline preview renders", Boolean(s0), s0 ? `${s0.w}x${s0.h} luma ${s0.luma.toFixed(1)}` : "no canvas");

await nudge("studio-enhance-brightness", 25);
const sB = await stats();
record("brightness raises mean luma", moved(s0, sB, 3), `${s0?.luma.toFixed(1)} → ${sB?.luma.toFixed(1)}`);

await nudge("studio-enhance-contrast", 20);
const sC = await stats();
record("contrast moves pixels", moved(sB, sC), `${sB?.luma.toFixed(1)} → ${sC?.luma.toFixed(1)}`);

await nudge("studio-enhance-saturation", 30);
const sS = await stats();
record("saturation moves pixels", moved(sC, sS), `${sC?.luma.toFixed(1)} → ${sS?.luma.toFixed(1)}`);

await nudge("studio-enhance-temperature", 30);
const sT = await stats();
record("temperature moves pixels", moved(sS, sT), `${sS?.luma.toFixed(1)} → ${sT?.luma.toFixed(1)}`);

/* a look preset */
if (!(await page.locator('[data-testid="enh-look-faded-film"]').first().isVisible().catch(() => false))) {
  await page.locator('[data-testid="studio-advanced-toggle"]:visible').filter({ hasText: "Looks" }).first().click();
  await page.waitForTimeout(350);
}
await page.evaluate(() => document.querySelector('[data-testid="enh-look-faded-film"]')?.click());
await page.waitForTimeout(1300);
const sP = await stats();
record("the Faded Film look changes pixels", moved(sT, sP, 1.2), `${sT?.luma.toFixed(1)} → ${sP?.luma.toFixed(1)}`);

/* Auto Tune */
await page.locator('[data-testid="studio-autotune-button"]').click();
await page.waitForTimeout(1800);
const sA = await stats();
record("Auto Tune changes pixels", moved(sP, sA, 0.8), `${sP?.luma.toFixed(1)} → ${sA?.luma.toFixed(1)}`);
await page.screenshot({ path: join(SHOTS, "enhance-desktop-adjusted.png") });

/* Download carries the PENDING adjustments first */
const dlPath0 = await downloadTo("enhance-pending");
const dlLuma0 = fileLuma(dlPath0);
const origLuma0 = fileLuma(join(BASE, "test-gradient.png"));
record("the downloaded file carries the pending adjustments", Math.abs(dlLuma0 - origLuma0) > 3, `file luma ${origLuma0.toFixed(1)} → ${dlLuma0.toFixed(1)}`);

/* APPLY commits; Undo restores */
const beforeApply = sA;
await page.evaluate(() => document.querySelector('[data-testid="studio-enhance-apply"]')?.click());
await page.waitForTimeout(1500);
const sApply = await stats();
record("APPLY keeps the adjusted pixels (no flash back to original)", sApply && beforeApply && Math.abs(sApply.luma - beforeApply.luma) < 3, `${beforeApply?.luma.toFixed(1)} → ${sApply?.luma.toFixed(1)}`);
await page.keyboard.press("Control+z");
await page.waitForTimeout(1500);
const sUndo = await stats();
record("Undo steps the apply back (luma moves again)", sUndo && sApply && Math.abs(sUndo.luma - sApply.luma) > 0.5, `${sApply?.luma.toFixed(1)} → ${sUndo?.luma.toFixed(1)}`);

record("desktop: zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");

/* ---------- 360px ---------- */
consoleErrors = [];
await page.setViewportSize({ width: 360, height: 780 });
await page.waitForTimeout(900);
const sMob0 = await stats();
await nudge("studio-enhance-brightness", 4);
const sMob1 = await stats();
record("360px: brightness still moves the preview", moved(sMob0, sMob1, 2), `${sMob0?.luma.toFixed(1)} → ${sMob1?.luma.toFixed(1)}`);
await page.screenshot({ path: join(SHOTS, "enhance-360-adjusted.png") });
record("360px: zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");

/* ---------- the split view labels (the real Before/After) ---------- */
await page.setViewportSize({ width: 1366, height: 768 });
await page.goto("http://localhost:4670/tools/enhance-image", { waitUntil: "load" });
await page.locator('input[type="file"]').first().setInputFiles(join(BASE, "test-gradient.png"));
await page.waitForSelector('[data-testid="standalone-stage-controls"]', { timeout: 45000 });
await page.waitForTimeout(1200);
const splitLabels = await page.evaluate(() => ({
  original: Boolean(document.querySelector('[data-testid="studio-split-original"]')),
  divider: Boolean(document.querySelector('[data-testid="studio-split-divider"]')),
  compareOff: document.querySelector('[data-testid="studio-compare-toggle"]')?.getAttribute("aria-pressed") === "false",
}));
record("Before/After split view opens by default (Original|Current + divider), Compare bypass OFF", splitLabels.original && splitLabels.divider && splitLabels.compareOff, JSON.stringify(splitLabels));

await browser.close();
server.close();
writeFileSync(join(SHOTS, "fix1-results.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`\nFIX 1 ACCEPTANCE: ${results.length - bad.length}/${results.length} checks passed${bad.length ? ` — ${bad.length} FAILED` : ""}`);
process.exit(bad.length ? 1 : 0);

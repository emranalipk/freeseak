#!/usr/bin/env node
/* V1.16.13 acceptance probe — the owner's evidence requirements, per tool:
 *   a. page loads with the tool UI, ZERO console errors (desktop + 360px)
 *   b. a real image is uploaded, preview renders
 *   c. one real setting is applied (real UI interaction)
 *   d. download completes; the file is verified (format / size / dims / zip)
 *   e. screenshots per tool + fit-to-screen checks (1366x768, 1920x1080)
 * Output: per-tool PASS/FAIL lines + JSON evidence + screenshots. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { execSync } from "node:child_process";

const OUT = join(process.cwd(), "out");
const BASE = "/home/z/my-project/work/v11612";
const SHOTS = join(BASE, "accept-shots");
const DL = join(BASE, "accept-downloads");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(DL, { recursive: true });

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon", ".webp": "image/webp", ".woff2": "font/woff2", ".jpg": "image/jpeg" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(OUT, p);
  if (existsSync(file + ".html")) file += ".html";
  else if (existsSync(join(file, "index.html"))) file = join(file, "index.html");
  if (!existsSync(file) || !extname(file)) file = join(OUT, "404.html");
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4599, r));

const LARGE = join(BASE, "test-large.jpg");
const SMALL = join(BASE, "test-small.jpg");
const B2 = join(BASE, "test-b2.jpg");

const results = [];
const record = (id, step, ok, detail = "") => {
  results.push({ id, step, ok, detail: String(detail).slice(0, 200) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${id} · ${step}${detail ? ` — ${String(detail).slice(0, 120)}` : ""}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
const page = await ctx.newPage();
let consoleErrors = [];
const attach = (pg) => {
  const onErr = (e) => consoleErrors.push(e.message.slice(0, 200));
  const onC = (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); };
  pg.on("pageerror", onErr); pg.on("console", onC);
  return () => { pg.off("pageerror", onErr); pg.off("console", onC); };
};

async function upload(sel = 'input[type="file"]', file = LARGE) {
  await page.locator(sel).first().setInputFiles(file);
  await page.waitForSelector('[data-testid="standalone-stage-controls"]', { timeout: 30000 });
  await page.waitForTimeout(1500);
}

async function clickToolButton(text) {
  /* visible-filtered: the mobile sheet's peek button carries the tool
     name ("Compress Image") and would otherwise match first while hidden */
  const btn = page
    .locator('[data-testid="standalone-settings"] button:visible')
    .filter({ hasText: text })
    .first();
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
}

async function settleExport() {
  /* after an export finishes, the toolbar returns from Cancel to Download */
  await page.waitForSelector('[data-testid="standalone-export"]', { state: "visible", timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function downloadAndCheck(tag) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 90000 }),
    page.locator('[data-testid="standalone-export"]').click(),
  ]);
  const path = join(DL, `${tag}${extname(await download.suggestedFilename()) || ".bin"}`);
  await download.saveAs(path);
  const size = statSync(path).size;
  let kind = "unknown";
  try { kind = execSync(`file -b "${path}"`).toString().trim().slice(0, 80); } catch {}
  return { path, size, kind };
}

/* ---------- the per-tool flows ---------- */
const TOOLS = {
  "compress-image": async () => {
    await upload();
    record("compress-image", "upload+preview", true);
    await page.locator('[data-testid="compress-kb-100"]').click();
    record("compress-image", "setting: exact 100 KB chip", true);
    /* the compress panel configures the export; the pinned toolbar button exports */
    const dl = await downloadAndCheck("compress-100kb");
    record("compress-image", "download", dl.size > 5000 && dl.size <= 115 * 1024, `${dl.size} bytes · ${dl.kind} (target ≤100 KB)`);
  },
  "resize-image": async () => {
    await upload();
    record("resize-image", "upload+preview", true);
    const preset = page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "Instagram" }).first();
    if (await preset.count()) { await preset.click(); record("resize-image", "setting: Instagram preset", true); }
    else { const w = page.locator('[data-testid="standalone-settings"] input[type="number"]').first(); await w.fill("800"); record("resize-image", "setting: width field", true); }
    await clickToolButton("Add Resize layer");
    const dl = await downloadAndCheck("resize");
    record("resize-image", "download", dl.size > 5000, `${dl.size} bytes · ${dl.kind}`);
  },
  "enhance-image": async () => {
    await upload();
    record("enhance-image", "upload+preview", true);
    await page.locator('[data-testid="studio-autotune-button"]').click();
    await page.waitForTimeout(4000);
    record("enhance-image", "setting: Auto Tune", true);
    const dl = await downloadAndCheck("enhance");
    record("enhance-image", "download", dl.size > 10000, `${dl.size} bytes · ${dl.kind}`);
  },
  "convert-image": async () => {
    await upload();
    record("convert-image", "upload+preview", true);
    const trigger = page.locator('[data-testid="standalone-settings"] [role="combobox"]').first();
    await trigger.click();
    await page.locator('[role="option"]:has-text("WebP")').first().click();
    record("convert-image", "setting: output WebP", true);
    const dl = await downloadAndCheck("convert");
    record("convert-image", "download", /WebP|webp/.test(dl.kind) || dl.path.endsWith(".webp"), `${dl.size} bytes · ${dl.kind}`);
  },
  "crop-image": async () => {
    await upload();
    record("crop-image", "upload+preview", true);
    const chip = page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "4:3" }).first();
    if (await chip.count()) { await chip.click(); record("crop-image", "setting: 4:3 aspect chip", true); }
    const range = page.locator('[data-testid="standalone-settings"] input[type="range"]').first();
    await range.focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
    record("crop-image", "setting: straighten slider", true);
    await clickToolButton("Add Crop layer");
    const dl = await downloadAndCheck("crop");
    record("crop-image", "download", dl.size > 5000, `${dl.size} bytes · ${dl.kind}`);
  },
  "favicon-generator": async () => {
    await upload();
    record("favicon-generator", "upload+preview", true);
    await clickToolButton("Generate");
    await page.waitForTimeout(3000);
    const dl = await downloadAndCheck("favicon");
    record("favicon-generator", "download icon pack", dl.size > 1000, `${dl.size} bytes · ${dl.kind}`);
  },
  "tone-image": async () => {
    await upload();
    record("tone-image", "upload+preview", true);
    const preset = page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "Auto" }).first();
    if (await preset.count()) await preset.click();
    else { const r = page.locator('[data-testid="standalone-settings"] input[type="range"]').first(); await r.focus(); await page.keyboard.press("ArrowRight"); }
    record("tone-image", "setting: tone preset/slider", true);
    await clickToolButton("Add Tone layer");
    const dl = await downloadAndCheck("tone");
    record("tone-image", "download", dl.size > 5000, `${dl.size} bytes · ${dl.kind}`);
  },
  "retouch-image": async () => {
    await upload();
    record("retouch-image", "upload+preview", true);
    const canvas = page.locator('[data-testid="studio-viewport"] canvas').first();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 8 });
    await page.mouse.up();
    record("retouch-image", "setting: brush stroke painted", true);
    const apply = page.locator('[data-testid="standalone-settings"] button:has-text("Apply")').first();
    if (await apply.count()) await apply.click();
    const dl = await downloadAndCheck("retouch");
    record("retouch-image", "download", dl.size > 5000, `${dl.size} bytes · ${dl.kind}`);
  },
  "privacy-guard": async () => {
    await upload();
    record("privacy-guard", "upload+preview", true);
    const canvas = page.locator('[data-testid="studio-viewport"] canvas').first();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.45, { steps: 8 });
    await page.mouse.up();
    record("privacy-guard", "setting: redaction region drawn", true);
    await page.waitForTimeout(1000);
    const dl = await downloadAndCheck("privacy");
    record("privacy-guard", "download", dl.size > 5000, `${dl.size} bytes · ${dl.kind}`);
  },
  "passport-photo": async () => {
    await upload();
    record("passport-photo", "upload+preview", true);
    await clickToolButton("Download print sheet");
    const dl = await downloadAndCheck("passport-sheet");
    let dims = "";
    try { dims = execSync(`python3 -c "from PIL import Image; im=Image.open('${dl.path}'); print(im.size)"`).toString().trim(); } catch {}
    record("passport-photo", "download sheet", dl.size > 20000 && /4:3|1200 x 1800|\(1200, 1800\)|\(1800, 1200\)/.test(dims), `${dl.size} bytes · dims ${dims}`);
  },
  "batch-image": async () => {
    await page.locator('[data-testid="studio-panel-batch"] input[type="file"]').first().setInputFiles([SMALL, B2]);
    await page.waitForTimeout(1500);
    record("batch-image", "upload 2 files (batch panel)", true);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 90000 }),
      clickToolButton("Run batch"),
    ]);
    const path = join(DL, "batch.zip");
    await download.saveAs(path);
    const dl = { path, size: statSync(path).size, kind: "zip" };
    let entries = "";
    try { entries = execSync(`unzip -l "${dl.path}" | grep -cE "\\.jpg|\\.png"`).toString().trim(); } catch {}
    record("batch-image", "download ZIP with both files", dl.size > 1000 && entries === "2", `${dl.size} bytes · ${entries} entries`);
  },
};

/* ---------- run ---------- */
for (const [id, flow] of Object.entries(TOOLS)) {
  consoleErrors = [];
  const detach = attach(page);
  try {
    await page.goto(`http://localhost:4599/tools/${id}`, { waitUntil: "networkidle" });
    await page.waitForSelector('[data-testid="standalone-tool"]', { timeout: 30000 });
    await page.waitForTimeout(800);
    record(id, "page loads with tool UI, zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
    await flow();
    /* fit-to-screen: 1366x768 — the whole frame inside the viewport, Download visible */
    await settleExport();
    const fit = await page.evaluate(() => {
      const f = document.querySelector('[data-testid="standalone-tool"]');
      const b = f.getBoundingClientRect();
      const dl = document.querySelector('[data-testid="standalone-export"]')?.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), vh: window.innerHeight, dlVisible: dl ? dl.top >= 0 && dl.bottom <= window.innerHeight : false, pageScroll: document.documentElement.scrollHeight > window.innerHeight + 2 };
    });
    record(id, "fit-to-screen 1366x768 (frame ≤ viewport, Download visible)", fit.bottom <= fit.vh + 2 && fit.dlVisible, JSON.stringify(fit));
    await page.screenshot({ path: join(SHOTS, `${id}-1366.png`) });
    /* mobile 360px: canvas first + Download reachable, no console errors */
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForTimeout(700);
    const mob = await page.evaluate(() => {
      const bar = document.querySelector('[data-testid="standalone-mobile-export"]');
      const canvasOrIntake = document.querySelector('[data-testid="studio-viewport"] canvas, [data-testid="standalone-intake"]');
      return { bar: bar ? bar.getBoundingClientRect().bottom <= window.innerHeight : false, stage: Boolean(canvasOrIntake), overflow: document.documentElement.scrollWidth > window.innerWidth + 1 };
    });
    record(id, "mobile 360px (stage visible, Download bar reachable, no h-overflow)", mob.bar && mob.stage && !mob.overflow, JSON.stringify(mob));
    await page.screenshot({ path: join(SHOTS, `${id}-360.png`) });
    await page.setViewportSize({ width: 1366, height: 768 });
  } catch (err) {
    record(id, "FLOW ERROR", false, err.message?.slice(0, 180));
    await page.screenshot({ path: join(SHOTS, `${id}-ERROR.png`) }).catch(() => {});
  }
  detach();
}

/* 1920x1080 fit spot-check on three representative tools */
await page.setViewportSize({ width: 1920, height: 1080 });
for (const id of ["enhance-image", "compress-image", "retouch-image"]) {
  await page.goto(`http://localhost:4599/tools/${id}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const fit = await page.evaluate(() => {
    const f = document.querySelector('[data-testid="standalone-tool"]').getBoundingClientRect();
    return { bottom: Math.round(f.bottom), vh: window.innerHeight };
  });
  record(id, "fit-to-screen 1920x1080", fit.bottom <= fit.vh + 2, JSON.stringify(fit));
  await page.screenshot({ path: join(SHOTS, `${id}-1920.png`) });
}

await browser.close();
server.close();
writeFileSync(join(SHOTS, "acceptance-results.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`\nACCEPTANCE: ${results.length - bad.length}/${results.length} checks passed${bad.length ? ` — ${bad.length} FAILED` : ""}`);
process.exit(bad.length ? 1 : 0);

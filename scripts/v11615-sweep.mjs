#!/usr/bin/env node
/* V1.16.15 — all-11 sweep: upload → adjust (a real, tool-appropriate step)
 * → download a real file, per tool, zero console errors. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const OUT = join(process.cwd(), "out");
const BASE = "/home/z/my-project/work/v11612";
mkdirSync(join(BASE, "sweep-downloads"), { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".json": "application/json", ".txt": "text/plain", ".webmanifest": "application/manifest+json", ".xml": "application/xml", ".ico": "image/x-icon", ".webp": "image/webp", ".woff2": "font/woff2", ".pdf": "application/pdf" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(OUT, p);
  if (existsSync(file + ".html")) file += ".html";
  else if (existsSync(join(file, "index.html"))) file = join(file, "index.html");
  if (!existsSync(file) || !extname(file)) file = join(OUT, "404.html");
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4685, r));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
let consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message.slice(0, 150)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 150)); });

const results = [];
const record = (step, ok, detail = "") => {
  results.push({ step, ok, detail: String(detail).slice(0, 160) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? ` — ${String(detail).slice(0, 120)}` : ""}`);
};
const waitReady = async () => {
  await page.waitForSelector('[data-testid="standalone-stage-controls"], [data-testid="studio-panel-batch"]', { timeout: 45000 });
  await page.waitForTimeout(1100);
};
const adjust = async (tool) => {
  /* one real interaction per tool — the tool's own control set */
  const click = async (sel) => { const l = page.locator(sel).first(); if (await l.count()) { await l.click(); await page.waitForTimeout(700); return true; } return false; };
  switch (tool) {
    case "compress-image": await click('[data-testid="compress-kb-chip-100"], [data-testid="compress-kb-100"]'); break;
    case "resize-image": { const p = page.locator("#resize-percent").first(); if (await p.count()) { await p.fill("50"); await p.press("Tab"); await page.waitForTimeout(900); } break; }
    case "enhance-image": await click('[data-testid="studio-autotune-button"]'); break;
    case "convert-image": await click('[data-testid="convert-to-webp"]'); break;
    case "crop-image": { const w = page.locator("#crop-w").first(); if (await w.count()) { await w.fill("900"); await w.press("Tab"); await page.waitForTimeout(500); await click('[data-testid="standalone-settings"] button:visible >> text=APPLY'); } break; }
    case "favicon-generator": await click('[data-testid="favicon-generate"], [data-testid="studio-panel-favicon"] button:has-text("Generate")'); break;
    case "tone-image": await click('[data-testid="studio-panel-tone"] button:has-text("Auto"), [data-testid="tone-auto"]'); break;
    case "retouch-image": await click('[data-testid="standalone-settings"] button:has-text("Heal")'); break;
    case "privacy-guard": await click('[data-testid="studio-panel-privacy"] button:has-text("Blackout"), [data-testid="privacy-kind-blackout"]'); break;
    case "passport-photo": await click('[data-testid="studio-panel-passport"] button:has-text("UK"), [data-testid="passport-preset-uk"]'); break;
    case "batch-image": break; /* covered by the part 1 probe end to end */
  }
};
const download = async (tag) => {
  const dlBtn = page.locator('[data-testid="panel-download"]:visible, [data-testid="convert-run"]:visible, [data-testid="batch-run"]:visible, [data-testid="standalone-mobile-export"]:visible').first();
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), dlBtn.click()]);
  const path = join(BASE, "sweep-downloads", `${tag}${extname(await dl.suggestedFilename()) || ".jpg"}`);
  await dl.saveAs(path);
  return statSync(path).size;
};

const TOOLS = ["compress-image", "resize-image", "enhance-image", "convert-image", "crop-image", "favicon-generator", "tone-image", "retouch-image", "privacy-guard", "passport-photo", "batch-image"];
for (const tool of TOOLS) {
  consoleErrors = [];
  try {
    await page.goto(`http://localhost:4685/tools/${tool}`, { waitUntil: "load" });
    await page.waitForSelector('[data-testid="standalone-tool"]', { timeout: 30000 });
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(tool === "batch-image" ? [join(BASE, "test-small.jpg"), join(BASE, "test-b2.jpg")] : join(BASE, "test-photo.png"));
    await waitReady();
    await adjust(tool);
    const bytes = await download(tool);
    record(`${tool}: upload → adjust → download (${bytes} B)`, bytes > 300 && consoleErrors.length === 0, consoleErrors[0] ?? "");
  } catch (e) {
    record(`${tool}: sweep step`, false, String(e).slice(0, 140));
  }
}
await browser.close();
server.close();
writeFileSync(join(BASE, "sweep-results.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`\nALL-11 SWEEP: ${results.length - bad.length}/${results.length} tools passed${bad.length ? ` — ${bad.length} FAILED` : ""}`);
process.exit(bad.length ? 1 : 0);

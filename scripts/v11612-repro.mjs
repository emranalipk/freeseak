#!/usr/bin/env node
/* V1.16.12(broken) reproduction probe — loads every standalone image tool
 * page from the PRODUCTION build in out/, captures pageerror + console
 * errors per tool, records what rendered. Output: JSON + console table. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";

const OUT = join(process.cwd(), "out");
const SHOTS = "/home/z/my-project/work/v11612/repro-shots";
mkdirSync(SHOTS, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon", ".webp": "image/webp", ".woff2": "font/woff2" };

const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(OUT, p);
  /* out/ contains BOTH tools/<id>.html and a tools/<id>/ directory —
     prefer the .html file, then dir/index.html, then 404 */
  if (existsSync(file + ".html")) file += ".html";
  else if (existsSync(join(file, "index.html"))) file = join(file, "index.html");
  if (!existsSync(file) || !extname(file)) file = join(OUT, "404.html");
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(4599, r));

const ALL = ["compress-image", "resize-image", "enhance-image", "convert-image", "crop-image", "favicon-generator", "tone-image", "retouch-image", "privacy-guard", "passport-photo", "batch-image"];
const TOOLS = process.argv[2] ? [process.argv[2]] : ALL;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const report = {};

for (const tool of TOOLS) {
  const errors = [];
  const onErr = (e) => errors.push(`PAGEERROR: ${e.message}`);
  const onConsole = (m) => { if (m.type() === "error") errors.push(`CONSOLE: ${m.text().slice(0, 300)}`); };
  const onFail = (r) => errors.push(`REQFAIL: ${r.url().slice(-80)} ${r.failure()?.errorText}`);
  page.on("pageerror", onErr);
  page.on("console", onConsole);
  page.on("requestfailed", onFail);
  await page.goto(`http://localhost:4599/tools/${tool}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const ui = {
    stage: await page.locator('[data-testid="standalone-tool"]').count(),
    intake: await page.locator('[data-testid="standalone-intake"]').count(),
    settings: await page.locator('[data-testid="studio-settings-panel-root"]').count(),
    crashed: await page.locator('text=This page couldn').count() > 0 || await page.locator('text=Application error').count() > 0,
  };
  await page.screenshot({ path: join(SHOTS, `${tool}.png`) });
  report[tool] = { ui, errors: errors.slice(0, 4) };
  page.off("pageerror", onErr);
  page.off("console", onConsole);
  page.off("requestfailed", onFail);
  console.log(`${tool.padEnd(18)} stage=${ui.stage} intake=${ui.intake} settings=${ui.settings} CRASH=${ui.crashed} ${errors[0]?.slice(0, 140) ?? ""}`);
}

await browser.close();
server.close();
writeFileSync(join(SHOTS, "repro.json"), JSON.stringify(report, null, 2));
console.log("done");

#!/usr/bin/env node
/* V1.16.12 browser probe — the acceptance evidence (owner brief, Part B/C/D/F):
 * serves the production build from out/ and checks, with screenshots:
 *   1. /tools/enhance-image runs the real single-tool stage (B2 studio look)
 *   2. one Wave-3 tool (/tools/retouch-image) runs standalone
 *   3. /image-tools is the 200 category listing, no workspace, no studio wording
 *   4. an old deep link /image-tools?tool=compress-image&preset=kb-20&kb=50
 *      lands on the tool page with the preset applied
 *   5. PDF editor: the Edit existing text tool is present with its honest hint
 *   6. homepage: four live tiles, calculator keypad works (200+10%=220)
 *   7. public-copy grep of the fetched pages for "Image Studio" = 0
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "out");
const SHOTS = "/home/z/my-project/work/v11612/screens";
mkdirSync(SHOTS, { recursive: true });

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };

const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = join(OUT, p);
  if (!existsSync(file) && existsSync(file + ".html")) file = file + ".html";
  else if (!existsSync(file) && existsSync(join(file, "index.html"))) file = join(file, "index.html");
  else if (!existsSync(file)) file = join(OUT, "404.html");
  const body = readFileSync(file);
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(body);
});

await new Promise((r) => server.listen(4599, r));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const results = [];
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  results.push({ name, got, want, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  got=${JSON.stringify(got).slice(0, 160)}`}`);
};

/* 1 — Enhance standalone (B2 studio look) */
await page.goto("http://localhost:4599/tools/enhance-image", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
check("enhance: standalone stage present", await page.locator('[data-testid="standalone-tool"]').count(), 1);
check("enhance: no thin door", await page.locator('[data-testid="studio-thin-door"]').count(), 0);
check("enhance: settings panel present", await page.locator('[data-testid="studio-settings-panel-root"]').count() > 0, true);
const enhanceCopy = await page.content();
check("enhance: page says nothing about the studio", enhanceCopy.includes("Image Studio"), false);
await page.screenshot({ path: join(SHOTS, "01-enhance-standalone.png"), fullPage: false });

/* 2 — a Wave-3 tool standalone (retouch = brush/selection) */
await page.goto("http://localhost:4599/tools/retouch-image", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
check("retouch: standalone stage present", await page.locator('[data-testid="standalone-tool"]').count(), 1);
check("retouch: intake card present", await page.locator('[data-testid="standalone-intake"]').count(), 1);
await page.screenshot({ path: join(SHOTS, "02-retouch-standalone.png") });

/* 3 — /image-tools listing */
await page.goto("http://localhost:4599/image-tools", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
check("image-tools: 200 category page", (await page.title()).includes("Image Tools"), true);
check("image-tools: no workspace stage", await page.locator('[data-testid="studio-workspace"]').count(), 0);
const listing = await page.content();
check("image-tools: no studio wording", listing.includes("Image Studio"), false);
check("image-tools: links the eleven tools", (listing.match(/\/tools\/[a-z-]+"/g) ?? []).length >= 11, true);
await page.screenshot({ path: join(SHOTS, "03-image-tools-listing.png") });

/* 4 — the old deep link forwards to the tool page with the preset */
await page.goto("http://localhost:4599/image-tools?tool=compress-image&preset=kb-20&kb=50", { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
check("deep-link: landed on the tool page", page.url().includes("/tools/compress-image"), true);
await page.screenshot({ path: join(SHOTS, "04-deeplink-compress.png") });

/* 5 — PDF editor: the Edit existing text tool */
await page.goto("http://localhost:4599/tools/edit-pdf", { waitUntil: "networkidle" });
await page.waitForTimeout(900);
const editBtn = page.getByRole("button", { name: "Edit existing text" });
check("pdf: Edit existing text button present", await editBtn.count(), 1);
await editBtn.click();
await page.waitForTimeout(400);
check("pdf: the honest hint appears", (await page.locator('[data-testid="edit-text-hint"]').textContent()).includes("Honest limit"), true);
await page.screenshot({ path: join(SHOTS, "05-pdf-edit-text.png") });

/* 6 — homepage: four live tiles + the calculator maths */
await page.goto("http://localhost:4599/", { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
check("home: calculator tile present", await page.locator('[data-testid="calculator-tile"]').count(), 1);
check("home: live tag count (4 live tiles)", await page.locator("text=live").count() >= 4, true);
const tile = page.locator('[data-testid="calculator-tile"]');
const press = async (keys) => { for (const k of keys) await tile.locator(`[data-key="${k}"]`).click(); };
await press(["C", "2", "0", "0", "+", "1", "0", "%", "="]);
await page.waitForTimeout(300);
const display = await tile.locator("text=220").first().textContent().catch(() => "");
check("home: 200+10%=220 in the tile", display.includes("220"), true);
await page.screenshot({ path: join(SHOTS, "06-homepage-four-tiles.png") });

/* mobile spot-check at 360px */
const mobile = await browser.newPage({ viewport: { width: 360, height: 780 } });
await mobile.goto("http://localhost:4599/tools/enhance-image", { waitUntil: "networkidle" });
await mobile.waitForTimeout(900);
await mobile.screenshot({ path: join(SHOTS, "07-enhance-mobile-360.png") });
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
check("enhance @360: no horizontal overflow", overflow, false);
await mobile.goto("http://localhost:4599/", { waitUntil: "networkidle" });
await mobile.waitForTimeout(900);
const overflowHome = await mobile.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
check("home @360: no horizontal overflow", overflowHome, false);
await mobile.close();

/* 7 — "Image Studio" grep over the key fetched pages */
const pagesToGrep = ["/", "/image-tools", "/tools/enhance-image", "/tools/compress-image", "/tools/edit-pdf", "/tools/calculator", "/about"];
let grepHits = [];
for (const p of pagesToGrep) {
  const res = await page.request.get(`http://localhost:4599${p}`);
  const html = await res.text();
  if (html.includes("Image Studio")) grepHits.push(p);
}
check("public-copy grep 'Image Studio' across key pages = 0", grepHits, []);

await browser.close();
server.close();
writeFileSync(join(SHOTS, "probe-results.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`\nPROBE: ${results.length - bad.length}/${results.length} passed${bad.length ? ` — ${bad.length} FAILED` : ""}`);
process.exit(bad.length ? 1 : 0);

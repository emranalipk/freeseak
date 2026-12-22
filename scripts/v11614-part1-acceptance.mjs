#!/usr/bin/env node
/* V1.16.14 PART 1 acceptance probe — crop, session, batch.
 * Crop: the owner's exact case — marked quadrants, top-right quadrant crop
 *   → exported file is exactly that quadrant (dims + PIXELS), off-centre,
 *   1:1 in a corner, rotate+crop, straighten+crop, undo, re-crop.
 * Session: close returns to start card; open-new replaces; Crop → Compress
 *   (SPA navigation) starts clean.
 * Batch: 5 images, filmstrip, prev/next, stage preview info, remove one,
 *   ZIP contains the rest. Zero console errors everywhere. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { execSync } from "node:child_process";

const OUT = join(process.cwd(), "out");
const BASE = "/home/z/my-project/work/v11612";
const SHOTS = join(BASE, "part1-shots");
const DL = join(BASE, "part1-downloads");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(DL, { recursive: true });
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
await new Promise((r) => server.listen(4630, r));

const results = [];
const record = (step, ok, detail = "") => {
  results.push({ step, ok, detail: String(detail).slice(0, 220) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? ` — ${String(detail).slice(0, 150)}` : ""}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
let consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message.slice(0, 160)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 160)); });
const cleanErrors = () => { consoleErrors = []; };

async function uploadTo(sel, file) {
  await page.locator(sel).first().setInputFiles(file);
  await page.waitForSelector('[data-testid="standalone-stage-controls"]', { timeout: 45000 });
  await page.waitForTimeout(1200);
}
async function panelButton(text) {
  const btn = page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: text }).first();
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
}
async function setNumber(id, value) {
  const field = page.locator(`#${id}`);
  await field.fill(String(value));
  await field.press("Tab");
  await page.waitForTimeout(150);
}
async function applyCrop() {
  /* a crop layer may already exist — then the button reads "Update" */
  const upd = page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "APPLY" });
  if (await upd.count()) await upd.first().click();
  else await panelButton("APPLY");
}
async function downloadAs(tag) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 90000 }),
    page.locator('[data-testid="panel-download"]:visible').click(),
  ]);
  const path = join(DL, `${tag}${extname(await download.suggestedFilename()) || ".png"}`);
  await download.saveAs(path);
  return path;
}
const dims = (p) => execSync(`python3 -c "from PIL import Image; print(Image.open('${p}').size)"`).toString().trim().replace(/[()]/g, "");

/* ================= CROP — the owner's quadrant case ================= */
cleanErrors();
await page.goto("http://localhost:4630/tools/crop-image", { waitUntil: "load" });
await page.waitForSelector('[data-testid="standalone-tool"]', { timeout: 30000 });
await uploadTo('input[type="file"]', join(BASE, "test-quadrants.png"));
record("crop: upload marked quadrants (2000x1500), zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
await page.screenshot({ path: join(SHOTS, "crop-before.png") });

/* top-right quadrant via the numeric fields: W=1000 H=750 first (the
   clamp needs the size to fit before the position), then X=1000 Y=0 */
await setNumber("crop-w", 1000);
await setNumber("crop-h", 750);
await setNumber("crop-x", 1000);
await setNumber("crop-y", 0);
await applyCrop();
await page.waitForTimeout(1500);
await page.screenshot({ path: join(SHOTS, "crop-after-preview.png") });
const out1 = await downloadAs("crop-topright");
const [w1, h1] = dims(out1).split(",").map((v) => parseInt(v, 10));
const px = JSON.parse(execSync(`python3 -c "
from PIL import Image
im = Image.open('${out1}').convert('RGB')
w,h = im.size
import json
print(json.dumps([im.getpixel((5,5)), im.getpixel((w-5,5)), im.getpixel((5,h-5)), im.getpixel((w-5,h-5))]))
"`).toString());
const blueish = px.every(([r, g, b]) => b > 150 && b > r && b > g);
record("crop: top-right quadrant export = exactly 1000x750 blue pixels", w1 === 1000 && h1 === 750 && blueish, `dims ${w1}x${h1}, corners ${JSON.stringify(px)}`);

/* off-centre free crop: bottom-left region X=100 Y=900 W=800 H=500 */
await setNumber("crop-w", 800);
await setNumber("crop-h", 500);
await setNumber("crop-x", 100);
await setNumber("crop-y", 900);
await applyCrop();
await page.waitForTimeout(1200);
const out2 = await downloadAs("crop-bottomleft");
const [w2, h2] = dims(out2).split(",").map((v) => parseInt(v, 10));
const px2 = JSON.parse(execSync(`python3 -c "
from PIL import Image
im = Image.open('${out2}').convert('RGB')
w,h = im.size
import json
print(json.dumps([im.getpixel((5,5)), im.getpixel((w-5,h-5))]))
"`).toString());
/* the rect y=900..1400, x=100..900 sits in the BOTTOM-LEFT quadrant (green) */
const greenish = px2.every(([r, g, b]) => g > 120 && g > r && g > b);
record("crop: off-centre rect lands where it was drawn (green bottom-left)", w2 === 800 && h2 === 500 && greenish, `dims ${w2}x${h2}, corners ${JSON.stringify(px2)}`);

/* 1:1 preset moved to a corner: square 750x750, top-right */
await panelButton("1:1");
await setNumber("crop-w", 750);
await setNumber("crop-h", 750);
await setNumber("crop-x", 1250);
await setNumber("crop-y", 0);
await applyCrop();
await page.waitForTimeout(1200);
const out3 = await downloadAs("crop-1to1-corner");
const [w3, h3] = dims(out3).split(",").map((v) => parseInt(v, 10));
const px3 = JSON.parse(execSync(`python3 -c "
from PIL import Image
im = Image.open('${out3}').convert('RGB')
import json
print(json.dumps(im.getpixel((5,5))))
"`).toString());
const blueish3 = px3[2] > 150 && px3[2] > px3[0] && px3[2] > px3[1];
record("crop: 1:1 preset moved to the top-right corner cuts blue", w3 === h3 && blueish3, `dims ${w3}x${h3}, corner ${JSON.stringify(px3)}`);

/* undo restores the pre-crop picture */
await page.keyboard.press("Control+z");
await page.waitForTimeout(1200);
const undone = await page.evaluate(() => Boolean(document.querySelector('[data-testid="studio-crop-overlay"]')));
record("crop: undo restores the un-cropped framing (overlay back on the full picture)", undone);

/* re-crop after undo works */
await setNumber("crop-w", 1000);
await setNumber("crop-h", 750);
await setNumber("crop-x", 0);
await setNumber("crop-y", 750);
await applyCrop();
await page.waitForTimeout(1200);
const out4 = await downloadAs("crop-recrop");
const [w4, h4] = dims(out4).split(",").map((v) => parseInt(v, 10));
const px4 = JSON.parse(execSync(`python3 -c "
from PIL import Image
im = Image.open('${out4}').convert('RGB')
import json
print(json.dumps(im.getpixel((5,5))))
"`).toString());
const greenish4 = px4[1] > 120 && px4[1] > px4[0] && px4[1] > px4[2];
record("crop: re-crop after undo cuts the new region (bottom-left green)", w4 === 1000 && h4 === 750 && greenish4, `dims ${w4}x${h4}, corner ${JSON.stringify(px4)}`);

/* rotate + crop compose: rotate right (dims swap), crop half */
await panelButton("Right");
await page.waitForTimeout(800);
await setNumber("crop-w", 750);
await setNumber("crop-h", 750);
await setNumber("crop-x", 0);
await setNumber("crop-y", 0);
await applyCrop();
await page.waitForTimeout(1200);
const out5 = await downloadAs("crop-rotate");
const [w5, h5] = dims(out5).split(",").map((v) => parseInt(v, 10));
record("crop: rotate right then crop half gives 750x750", w5 === 750 && h5 === 750, `dims ${w5}x${h5}`);

/* straighten + crop compose */
await page.goto("http://localhost:4630/tools/crop-image", { waitUntil: "load" });
await uploadTo('input[type="file"]', join(BASE, "test-quadrants.png"));
const range = page.locator('[data-testid="standalone-settings"] input[type="range"]').first();
if (await range.count()) {
  await range.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight");
  await setNumber("crop-w", 900);
  await setNumber("crop-h", 900);
  await applyCrop();
  await page.waitForTimeout(1500);
  const out6 = await downloadAs("crop-straighten");
  const [w6, h6] = dims(out6).split(",").map((v) => parseInt(v, 10));
  record("crop: straighten + crop composes (900x900 cut inside the tightened area)", w6 === 900 && h6 === 900, `dims ${w6}x${h6}`);
} else {
  record("crop: straighten slider present", false, "no range input found");
}
record("crop: zero console errors across the whole flow", consoleErrors.length === 0, consoleErrors[0] ?? "");

/* ================= SESSION (Part 1A) ================= */
cleanErrors();
/* close returns to the start card */
await page.goto("http://localhost:4630/tools/crop-image", { waitUntil: "load" });
await uploadTo('input[type="file"]', join(BASE, "test-quadrants.png"));
await page.locator('[data-testid="standalone-close-image"]').click();
await page.waitForSelector('[data-testid="standalone-intake"]', { timeout: 10000 });
record("session: Close image returns to the upload start card", true);
/* open new replaces */
await uploadTo('input[type="file"]', join(BASE, "test-small.jpg"));
await page.locator('[data-testid="standalone-open-new"]').click();
await page.locator('[data-testid="standalone-open-new-input"]').setInputFiles(join(BASE, "test-quadrants.png"));
await page.waitForTimeout(2500);
const dimsShown = await page.locator('[data-testid="studio-status-bar"], [data-testid="standalone-tool"]').first().innerText();
record("session: Open new image replaces the current one", dimsShown.includes("2000"), dimsShown.slice(0, 80).replace(/\n/g, " "));
/* SPA navigation to another tool starts clean */
await page.locator('[data-testid="standalone-settings"] a:visible, main a:visible').filter({ hasText: "Compress" }).first().click();
await page.waitForTimeout(2500);
const compressUrl = page.url().includes("/tools/compress-image");
const intake = await page.locator('[data-testid="standalone-intake"]').count();
const noCanvas = await page.locator('[data-testid="studio-viewport"] canvas').count();
record("session: Crop → Compress (same-page navigation) starts empty", compressUrl && intake === 1 && noCanvas === 0, `url ok=${compressUrl} intake=${intake} canvas=${noCanvas}`);
record("session: zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");

/* ================= BATCH (Part 1B) ================= */
cleanErrors();
await page.goto("http://localhost:4630/tools/batch-image", { waitUntil: "load" });
const BATCH = [join(BASE, "test-small.jpg"), join(BASE, "test-b2.jpg"), join(BASE, "test-quadrants.png"), join(BASE, "test-large.jpg"), join(BASE, "test-photo.png")];
await page.locator('[data-testid="studio-panel-batch"] input[type="file"]').first().setInputFiles(BATCH.slice(0, 3));
await page.waitForSelector('[data-testid="batch-filmstrip"]', { timeout: 20000 });
/* add more (the + tile) */
await page.locator('[data-testid="batch-add-more"]').setInputFiles(BATCH.slice(3));
await page.waitForTimeout(1500);
const thumbs = await page.locator('[data-testid="batch-filmstrip"] button[aria-label^="Preview"]').count();
record("batch: 5 images on the filmstrip", thumbs === 5, `thumbs=${thumbs}`);
await page.waitForSelector('[data-testid="batch-stage-canvas"]', { timeout: 30000 });
const info1 = await page.locator('[data-testid="batch-stage-info"]').innerText();
/* navigate with the arrows */
await page.locator('[data-testid="batch-stage-next"]').click();
await page.waitForTimeout(900);
const info2 = await page.locator('[data-testid="batch-stage-info"]').innerText();
record("batch: Next arrow switches the previewed image", info1 !== info2, `${info1.slice(0, 40)} → ${info2.slice(0, 40)}`);
/* keyboard */
await page.keyboard.press("ArrowLeft");
await page.waitForTimeout(700);
const info3 = await page.locator('[data-testid="batch-stage-info"]').innerText();
record("batch: keyboard ← returns to the previous image", info3 === info1, info3.slice(0, 50));
/* thumbnail click */
await page.locator('[data-testid="batch-thumb-4"]').click();
await page.waitForTimeout(900);
const sel = await page.locator('[data-testid="batch-thumb-4"]').getAttribute("aria-current");
record("batch: clicking a thumbnail selects it", sel === "true");
/* settings preview live: switch size to exact 800x800 and see the info change */
await page.locator("#batch-resize").click();
await page.locator('[role="option"]:has-text("Exact size")').first().click();
await page.locator("#batch-exact-w").fill("800");
await page.locator("#batch-exact-h").fill("800");
await page.waitForTimeout(1500);
const info4 = await page.locator('[data-testid="batch-stage-info"]').innerText();
record("batch: stage preview reflects the recipe (exact 800x800)", info4.includes("800×800"), info4.slice(0, 90));
/* remove one */
await page.locator('[data-testid="batch-remove-0"]').click();
await page.waitForTimeout(500);
const thumbsAfter = await page.locator('[data-testid="batch-filmstrip"] button[aria-label^="Preview"]').count();
record("batch: remove one leaves 4 on the strip", thumbsAfter === 4, `thumbs=${thumbsAfter}`);
/* run → ZIP with the remaining 4 */
const [download] = await Promise.all([
  page.waitForEvent("download", { timeout: 120000 }),
  page.locator('[data-testid="batch-run"]').click(),
]);
const zipPath = join(DL, "part1-batch.zip");
await download.saveAs(zipPath);
const zipEntries = execSync(`unzip -l "${zipPath}" | grep -cE "\\.jpg|\\.png"`).toString().trim();
const zipSize = statSync(zipPath).size;
record("batch: ZIP contains exactly the 4 remaining processed images", zipSize > 1000 && zipEntries === "4", `${zipSize} bytes, ${zipEntries} entries`);
record("batch: zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");

await page.screenshot({ path: join(SHOTS, "part1-final.png") });
await browser.close();
server.close();
writeFileSync(join(SHOTS, "part1-results.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`\nPART 1 ACCEPTANCE: ${results.length - bad.length}/${results.length} checks passed${bad.length ? ` — ${bad.length} FAILED` : ""}`);
process.exit(bad.length ? 1 : 0);

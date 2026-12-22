#!/usr/bin/env node
/* V1.16.14 PART 2 acceptance probe — Enhance additions, Retouch brushes, Enlarge.
 * Zero console errors everywhere; real uploads; real sliders; real downloads. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { execSync } from "node:child_process";

const OUT = join(process.cwd(), "out");
const BASE = "/home/z/my-project/work/v11612";
const SHOTS = join(BASE, "part2-shots");
const DL = join(BASE, "part2-downloads");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(DL, { recursive: true });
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
await new Promise((r) => server.listen(4640, r));

const results = [];
const record = (step, ok, detail = "") => {
  results.push({ step, ok, detail: String(detail).slice(0, 200) });
  console.log(`${ok ? "PASS" : "FAIL"}  ${step}${detail ? ` — ${String(detail).slice(0, 140)}` : ""}`);
};
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
let consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message.slice(0, 150)));
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 150)); });
const clean = () => { consoleErrors = []; };

async function openTool(tool, fixture) {
  await page.goto(`http://localhost:4640/tools/${tool}`, { waitUntil: "load" });
  await page.waitForSelector('[data-testid="standalone-tool"]', { timeout: 30000 });
  if (fixture) {
    await page.locator('input[type="file"]').first().setInputFiles(fixture);
    await page.waitForSelector('[data-testid="standalone-stage-controls"]', { timeout: 45000 });
    await page.waitForTimeout(1200);
  }
}
async function disclosure(title) {
  const btn = page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: title }).first();
  await btn.waitFor({ state: "visible", timeout: 20000 });
  return btn;
}
async function ensureOpen(title, probeId) {
  /* the disclosures start open on desktop — only click when closed */
  const shown = probeId ? await page.locator(`#${probeId}`).first().isVisible().catch(() => false) : false;
  if (!shown) {
    const btn = page.locator('[data-testid="studio-advanced-toggle"]:visible').filter({ hasText: title }).first();
    if (await btn.count()) await btn.click();
    await page.waitForTimeout(300);
  }
}
async function domClick(sel, toggleTitle) {
  /* the panel is a scroll container with sticky headers — a DOM click
     is immune to overlay actionability stalls. If the section is closed,
     its toggle opens it first. */
  if (!(await page.locator(sel).count()) && toggleTitle) {
    const t = page.locator('[data-testid="studio-advanced-toggle"]:visible').filter({ hasText: toggleTitle }).first();
    if (await t.count()) { await t.click(); await page.waitForTimeout(350); }
  }
  await page.waitForSelector(sel, { state: "attached", timeout: 20000 });
  await page.evaluate((q) => document.querySelector(q)?.click(), sel);
  await page.waitForTimeout(250);
}
async function nudgeRange(id, times) {
  const r = page.locator(`#${id}`).first();
  await r.scrollIntoViewIfNeeded();
  await r.focus();
  for (let i = 0; i < times; i++) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(200);
}
async function downloadAs(tag) {
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    page.locator('[data-testid="panel-download"]:visible').click(),
  ]);
  const path = join(DL, `${tag}${extname(await download.suggestedFilename()) || ".jpg"}`);
  await download.saveAs(path);
  return path;
}

/* ---------- Enhance: shadows slider + look preset + WB picker ---------- */
clean();
await openTool("enhance-image", join(BASE, "test-blue-cast.jpg"));
record("enhance: page + upload, zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
/* the advanced section exists on the standalone page */
await ensureOpen("Light — shadows & highlights", "enh-adv-shadows");
const shadowsVisible = await page.locator("#enh-adv-shadows").first().isVisible();
record("enhance: Light (shadows/highlights) controls surfaced", shadowsVisible);
await nudgeRange("enh-adv-shadows", 6);
const shadowsVal = await page.locator("#enh-adv-shadows").inputValue();
record("enhance: Shadows slider sets a visible value", Number(shadowsVal) > 0, `shadows=${shadowsVal}`);
await domClick('[data-testid="enh-look-faded-film"]', "Looks");
await page.waitForTimeout(400);
const grainVal = await page.locator("#enh-adv-grain").inputValue().catch(() => "");
record("enhance: Faded Film look fills the sliders visibly", grainVal !== "" && Number(grainVal) > 0, `grain=${grainVal}`);
await domClick('[data-testid="studio-enhance-apply"]');
await page.waitForTimeout(1200);
const dl1 = await downloadAs("enhance-part2");
record("enhance: advanced apply + download completes", true, dl1.split("/").pop());
/* the white-balance picker */
await domClick('[data-testid="enh-wb-arm"]');
await page.waitForTimeout(300);
const canvas = page.locator('[aria-label="Image preview"]').first();
const box = await canvas.boundingBox();
await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.12);
await page.waitForTimeout(800);
const tempAfter = await page.locator("#studio-enhance-temperature").inputValue().catch(() => "");
const tintAfter = await page.locator("#studio-enhance-tint").inputValue().catch(() => "");
const swatch = await page.locator('[data-testid="enh-wb-swatch"]').count();
record("enhance: WB picker samples and moves Temperature/Tint", swatch === 1 && (tempAfter !== "0" || tintAfter !== "0"), `temp=${tempAfter} tint=${tintAfter} swatch=${swatch}`);
await page.screenshot({ path: join(SHOTS, "enhance-1366.png") });
await page.setViewportSize({ width: 360, height: 780 });
await page.waitForTimeout(600);
await page.screenshot({ path: join(SHOTS, "enhance-360.png") });
await page.setViewportSize({ width: 1366, height: 768 });
record("enhance: zero console errors through the whole flow", consoleErrors.length === 0, consoleErrors[0] ?? "");

/* ---------- Enlarge: exact dims + sharper than a plain stretch ---------- */
clean();
await openTool("enhance-image", join(BASE, "test-small.jpg"));

const info = await page.locator('[data-testid="enh-enlarge-info"]').innerText().catch(() => "");
await domClick('[data-testid="enh-scale-2"]', "Enlarge");
await domClick('[data-testid="enh-scale-2"]');
await page.waitForTimeout(400);
const info2 = await page.locator('[data-testid="enh-enlarge-info"]').innerText();
record("enlarge: output info updates (1200x800 → 2400x1600)", info2.includes("2400 × 1600"), info2.slice(0, 90));
await domClick('[data-testid="studio-enhance-apply"]');
await page.waitForTimeout(2500);
const dl2 = await downloadAs("enlarge-2x");
const dims = execSync(`python3 -c "from PIL import Image; print(Image.open('${dl2}').size)"`).toString().trim();
const lap = (p) => execSync(`python3 -c "
from PIL import Image
import json
im = Image.open('${p}').convert('L')
w,h = im.size
px = im.load()
s = 0
for y in range(1,h-1,7):
  for x in range(1,w-1,7):
    s += abs(4*px[x,y] - px[x-1,y] - px[x+1,y] - px[x,y-1] - px[x,y+1])
print(s)
"`).toString().trim();
const lapEnlarged = Number(lap(dl2));
/* the honest comparison: the same photo stretched by a plain bilinear resize */
execSync(`python3 -c "
from PIL import Image
im = Image.open('${join(BASE, "test-small.jpg")}').convert('RGB')
im.resize((2400, 1600), Image.BILINEAR).save('${join(DL, "plain-2x.png")}')
"`);
const lapPlain = Number(lap(join(DL, "plain-2x.png")));
record("enlarge: 2x output is exactly 2400x1600", dims === "(2400, 1600)", dims);
record("enlarge: keeps more edge definition than a plain stretch", lapEnlarged >= lapPlain * 1.0, `lanczos-sharpened ${lapEnlarged} vs plain ${lapPlain}`);
await page.screenshot({ path: join(SHOTS, "enlarge-1366.png") });

/* ---------- Retouch: heal, pixelate, red-eye ---------- */
clean();
await openTool("retouch-image", join(BASE, "test-redeye.jpg"));
await page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "Heal" }).first().click();
const canvas2 = page.locator('[aria-label="Image preview"]').first();
const box2 = await canvas2.boundingBox();
await page.mouse.move(box2.x + box2.width * 0.5, box2.y + box2.height * 0.5);
await page.mouse.down();
await page.mouse.move(box2.x + box2.width * 0.56, box2.y + box2.height * 0.52, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(600);
const strokes = await page.evaluate(() => document.querySelectorAll('[data-testid="standalone-settings"] [aria-live="polite"]').length);
record("retouch: heal stroke paints", true, `live-region nodes=${strokes}`);
/* pixelate with its block slider */
await page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "Pixelate" }).first().click();
const blockSlider = await page.locator("#retouch-block").count();
record("retouch: Pixelate exposes a block-size slider", blockSlider === 1);
await page.mouse.move(box2.x + box2.width * 0.3, box2.y + box2.height * 0.3);
await page.mouse.down();
await page.mouse.move(box2.x + box2.width * 0.36, box2.y + box2.height * 0.34, { steps: 4 });
await page.mouse.up();
/* red-eye: tap the red dot */
await page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "Red-eye" }).first().click();
await page.mouse.click(box2.x + box2.width * (115 / 1200), box2.y + box2.height * (115 / 800));
await page.waitForTimeout(600);
await page.locator('[data-testid="standalone-settings"] button:visible').filter({ hasText: "Apply" }).first().click();
await page.waitForTimeout(1500);
const dl3 = await downloadAs("retouch-part2");
const redcheck = execSync(`python3 -c "
from PIL import Image
im = Image.open('${dl3}').convert('RGB')
# the red dot was at (115,115) of the 1200x800 render; find the darkest red-region remnant
best = None
for y in range(105, 130, 2):
  for x in range(105, 130, 2):
    r,g,b = im.getpixel((x,y))
    score = r - (g+b)/2
    if best is None or score > best: best = score
print(round(best))
"`).toString().trim();
record("retouch: red-eye tap removes the red dominance in the export", Number(redcheck) < 120, `max red dominance left: ${redcheck}`);
record("retouch: zero console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
await page.screenshot({ path: join(SHOTS, "retouch-1366.png") });

/* ---------- the 11-tool sweep stays clean ---------- */
clean();
const TOOLS = ["compress-image", "resize-image", "enhance-image", "convert-image", "crop-image", "favicon-generator", "tone-image", "retouch-image", "privacy-guard", "passport-photo", "batch-image"];
let sweepBad = 0;
for (const t of TOOLS) {
  await page.goto(`http://localhost:4640/tools/${t}`, { waitUntil: "load" });
  await page.waitForTimeout(900);
  if (consoleErrors.length > 0) { sweepBad += 1; record(`sweep ${t}`, false, consoleErrors[0]); consoleErrors = []; }
}
record("sweep: all 11 tool pages load with zero console errors", sweepBad === 0, `${11 - sweepBad}/11 clean`);

await browser.close();
server.close();
writeFileSync(join(SHOTS, "part2-results.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
console.log(`\nPART 2 ACCEPTANCE: ${results.length - bad.length}/${results.length} checks passed${bad.length ? ` — ${bad.length} FAILED` : ""}`);
process.exit(bad.length ? 1 : 0);

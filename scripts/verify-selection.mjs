/* verify-selection.mjs — the release self-check: open a document, make a
 * rectangle selection, verify the ants + chip + settings, re-check "?". */
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join, extname } from "node:path";
import { chromium } from "playwright";

const outDir = join(process.cwd(), "out");
const shotDir = "/home/z/my-project/work/verify-11605";
mkdirSync(shotDir, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".webp": "image/webp" };
function serve(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = join(outDir, p);
  if (!existsSync(f) || extname(f) === "") {
    if (existsSync(join(f, "index.html"))) f = join(f, "index.html");
    else if (existsSync(`${f}.html`)) f = `${f}.html`;
    else if (existsSync(join(outDir, "index.html")) && !extname(p)) f = join(outDir, "index.html");
  }
  try { res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" }); res.end(readFileSync(f)); }
  catch { res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); }
}
const server = createServer(serve);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const errors = [];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 300)}`));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`); });

await page.goto(`${base}/image-tools`, { waitUntil: "networkidle" });
await page.waitForTimeout(2200);
const welcome = page.locator('[data-testid="studio-welcome-dialog"]');
if (await welcome.count()) await welcome.locator("button").last().click().catch(() => page.keyboard.press("Escape"));
await page.waitForTimeout(600);

/* new document */
await page.locator('[data-testid="studio-home-new"], button:has-text("New document")').first().click().catch(async (e) => {
  console.log("new-doc click failed:", String(e).slice(0, 120));
});
await page.waitForTimeout(900);
/* the new-document dialog: pick a preset and confirm */
const createBtn = page.locator('button:has-text("Create"), button:has-text("New document"):not(:has-text("replaces"))').last();
if (await createBtn.count()) {
  await createBtn.click().catch((e) => console.log("create click failed:", String(e).slice(0, 120)));
  await page.waitForTimeout(1400);
}
console.log("doc open:", await page.locator('[data-testid="studio-status-dims"]').innerText().catch(() => "?"));

/* the Edit tab, then Rectangle Select */
await page.locator('[role="tab"]:has-text("Edit"), button:has-text("Edit")').first().click().catch((e) => console.log("edit tab:", String(e).slice(0, 120)));
await page.waitForTimeout(600);
const rectTool = page.locator('button:has-text("Rectangle Select")').first();
console.log("rect tool visible:", await rectTool.count());
await rectTool.click().catch((e) => console.log("rect select:", String(e).slice(0, 120)));
await page.waitForTimeout(700);

/* drag a rectangle on the canvas */
const canvas = page.locator('[data-testid="studio-canvas"], canvas[aria-label="Image preview"]').first();
const box = await canvas.boundingBox();
console.log("canvas box:", JSON.stringify(box));
if (box) {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx - 80, cy - 60);
  await page.mouse.down();
  await page.mouse.move(cx + 90, cy + 50, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(700);
}
await page.screenshot({ path: `${shotDir}/01-selection.png` });

const chip = await page.locator('[data-testid="studio-status-selection"]').innerText().catch(() => "NO CHIP");
console.log("status chip:", JSON.stringify(chip));
const settings = await page.locator('[data-testid="studio-selection-status"]').innerText().catch(() => "NO SETTINGS PANEL");
console.log("settings status:", JSON.stringify(settings.slice(0, 160)));

/* feather + invert through the panel */
await page.locator('[data-testid="studio-selection-invert"]').click().catch((e) => console.log("invert:", String(e).slice(0, 120)));
await page.waitForTimeout(500);
await page.screenshot({ path: `${shotDir}/02-inverted.png` });
const chip2 = await page.locator('[data-testid="studio-status-selection"]').innerText().catch(() => "NO CHIP");
console.log("chip after invert:", JSON.stringify(chip2));

/* the ? button still opens */
await page.locator('[data-testid="studio-help"]').click().catch((e) => console.log("help:", String(e).slice(0, 120)));
await page.waitForTimeout(1200);
console.log("help center:", await page.locator('[data-testid="help-center"]').count());
await page.screenshot({ path: `${shotDir}/03-help.png` });

console.log("--- page errors ---", errors.length ? errors.slice(0, 6) : "none");
await browser.close();
server.close();
process.exit(0);

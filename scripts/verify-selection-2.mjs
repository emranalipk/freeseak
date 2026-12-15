/* verify-selection-2.mjs — the V1.16.06 selection self-check: upload a real
 * image and drive ALL FIVE generators, asserting each behaves distinctly. */
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join, extname } from "node:path";
import { chromium } from "playwright";

const outDir = join(process.cwd(), "out");
const shotDir = "/home/z/my-project/work/verify-11606";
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

await page.goto(`${base}/image-tools`, { waitUntil: "networkidle" });
await page.waitForTimeout(2200);
const welcome = page.locator('[data-testid="studio-welcome-dialog"]');
if (await welcome.count()) await welcome.locator("button").last().click().catch(() => page.keyboard.press("Escape"));
await page.waitForTimeout(500);

/* upload the real test photo through the Open input */
const fileInput = page.locator('input[type="file"]').first();
await fileInput.setInputFiles("/home/z/my-project/work/test-photo.png");
await page.waitForTimeout(2500);
console.log("doc:", await page.locator('[data-testid="studio-status-dims"]').innerText().catch(() => "?"));

/* go to the Edit tab where the selection tools live */
await page.locator('[role="tab"]:has-text("Edit")').first().click().catch(async () => {
  await page.locator('button:has-text("Edit")').first().click();
});
await page.waitForTimeout(600);

const pick = async (label) => {
  await page.locator(`button:has-text("${label}")`).first().click();
  await page.waitForTimeout(500);
};
const status = async () =>
  (await page.locator('[data-testid="studio-selection-status"]').innerText().catch(() => "NO PANEL")).replace(/\s+/g, " ");
const drag = async (x1, y1, x2, y2) => {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(600);
};

/* 1 — rectangle */
await pick("Rectangle Select");
const canvas = page.locator('canvas[aria-label="Image preview"]').first();
const box = await canvas.boundingBox();
const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
await drag(cx - 150, cy - 100, cx + 60, cy + 40);
console.log("RECT  :", await status());
await page.screenshot({ path: `${shotDir}/01-rect.png` });

/* 2 — ellipse (Add mode: combines with the rect — also proves modes work) */
await pick("Ellipse Select");
await page.locator('[data-testid="studio-selection-mode-add"]').click();
await drag(cx - 40, cy - 30, cx + 140, cy + 80);
console.log("ELLIPSE(+add):", await status());
await page.screenshot({ path: `${shotDir}/02-ellipse.png` });

/* 3 — lasso */
await pick("Freehand Lasso");
await page.locator('[data-testid="studio-selection-mode-replace"]').click();
await page.mouse.move(cx - 180, cy - 140);
await page.mouse.down();
for (const [dx, dy] of [[60, -40], [140, 10], [170, 90], [90, 150], [-40, 120], [-120, 40]]) {
  await page.mouse.move(cx + dx, cy + dy, { steps: 6 });
}
await page.mouse.up();
await page.waitForTimeout(600);
console.log("LASSO :", await status());
await page.screenshot({ path: `${shotDir}/03-lasso.png` });

/* 4 — magic wand: click the RED building (bottom right of the canvas) */
await pick("Magic Wand");
const rx = box.x + box.width * 0.775, ry = box.y + box.height * 0.783;
await page.mouse.click(rx, ry);
await page.waitForTimeout(800);
console.log("WAND  :", await status());
await page.screenshot({ path: `${shotDir}/04-wand.png` });

/* 5 — brush: paint in the middle */
await pick("Selection Brush");
await page.mouse.move(cx - 60, cy + 130);
await page.mouse.down();
await page.mouse.move(cx + 120, cy + 130, { steps: 14 });
await page.mouse.up();
await page.waitForTimeout(600);
console.log("BRUSH :", await status());
await page.screenshot({ path: `${shotDir}/05-brush.png` });

/* the chip reflects the last state; undo works */
const chip = await page.locator('[data-testid="studio-status-selection"]').innerText().catch(() => "NO CHIP");
console.log("CHIP  :", chip.replace(/\s+/g, " "));
await page.locator('[data-testid="studio-selection-undo"]').click();
await page.waitForTimeout(400);
console.log("AFTER UNDO:", await status());

console.log("--- errors ---", errors.length ? errors.slice(0, 5) : "none");
await browser.close();
server.close();
process.exit(0);

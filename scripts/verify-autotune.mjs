/* verify-autotune.mjs — the V1.16.06 self-check: the Auto Tune panel end
 * to end (one-click, master intensity, recipe preset, door preset) plus
 * the new door landing page and the F8 tab strip. */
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
page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 240)}`));

/* 1 — the enhance door landing page */
await page.goto(`${base}/doors/enhance-photo`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
const h1 = await page.locator("h1").first().innerText().catch(() => "NO H1");
console.log("door landing h1:", JSON.stringify(h1.slice(0, 60)));
const ogOk = existsSync("public/doors/enhance-photo.png");
console.log("og image on disk:", ogOk);
await page.screenshot({ path: `${shotDir}/06-door-landing.png` });

/* 2 — the studio with the door preset: the Fix Dark draft should be pre-applied */
await page.goto(`${base}/image-tools?tool=enhance-image&preset=enhance-fix-dark`, { waitUntil: "networkidle" });
await page.waitForTimeout(2200);
const welcome = page.locator('[data-testid="studio-welcome-dialog"]');
if (await welcome.count()) await welcome.locator("button").last().click().catch(() => page.keyboard.press("Escape"));
await page.waitForTimeout(600);
const fileInput = page.locator('input[type="file"]').first();
await fileInput.setInputFiles("/home/z/my-project/work/test-photo.png");
await page.waitForTimeout(2400);
console.log("doc:", await page.locator('[data-testid="studio-status-dims"]').innerText().catch(() => "?"));
console.log("tabs:", JSON.stringify(await page.locator('[role="tab"], [data-testid*="tab"]').allInnerTexts().catch(() => []).then(a => a.slice(0, 8))));

/* the enhance tool is selected by the door — open it from the left panel */
await page.locator('button:has-text("Enhance")').first().click().catch((e) => console.log("enhance pick:", String(e).slice(0, 100)));
await page.waitForTimeout(800);
console.log("autotune button:", await page.locator('[data-testid="studio-autotune-button"]').count());

/* 3 — the one click on the test photo */
await page.locator('[data-testid="studio-autotune-button"]').click();
await page.waitForTimeout(1400);
const receipt = await page.evaluate(() => document.body.innerText.match(/Auto Tune[^.]*\./)?.[0] ?? "no receipt").catch(() => "?");
console.log("receipt:", JSON.stringify(receipt?.slice(0, 110)));
await page.screenshot({ path: `${shotDir}/07-autotune.png` });

/* 4 — the master intensity moves and the preview re-renders */
const slider = page.locator('[data-testid="studio-autotune-intensity-row"] input[type="range"], [id^="studio-autotune-intensity"]').first();
if (await slider.count()) {
  await slider.fill("20").catch(async () => { await slider.evaluate((el) => { el.value = 20; el.dispatchEvent(new Event("input", { bubbles: true })); }); });
  await page.waitForTimeout(900);
  console.log("intensity moved to 20 — no errors so far:", errors.length === 0);
}

/* 5 — a recipe chip: Night Denoise */
await page.locator('[data-testid="studio-recipe-night-denoise"]').click().catch((e) => console.log("recipe:", String(e).slice(0, 100)));
await page.waitForTimeout(900);
await page.screenshot({ path: `${shotDir}/08-recipe.png` });
const perEffect = await page.locator('[data-testid="studio-autotune-effects-toggle"]').count();
console.log("per-effect toggle present:", perEffect);
await page.locator('[data-testid="studio-autotune-effects-toggle"]').click().catch(() => {});
await page.waitForTimeout(500);
console.log("effect sliders:", await page.locator('[id^="studio-effect-"]').count());

console.log("--- errors ---", errors.length ? errors.slice(0, 6) : "none");
await browser.close();
server.close();
process.exit(0);

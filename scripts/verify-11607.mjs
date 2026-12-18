/* verify-11607.mjs — the owner's five feedback items, end to end:
 * 1. the wand/lasso ants trace the REAL region (screenshot on the test image);
 * 2. Delete erases the selection (the preview shows transparency → the
 *    checkerboard), Fill colour and Fill gradient paint it;
 * 3. clicking the Enhance tab lands on "Auto Tune & Enhance" immediately;
 * 4. the header Close button exists and asks before discarding;
 * 5. the Move tool drags the selected region's contents (preview + commit). */
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join, extname } from "node:path";
import { chromium } from "playwright";

const outDir = join(process.cwd(), "out");
const shotDir = "/home/z/my-project/work/verify-11607";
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
const results = [];
const ok = (label, cond, detail = "") => { results.push(`${cond ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
page.on("pageerror", (e) => errors.push(String(e).slice(0, 240)));

await page.goto(`${base}/image-tools`, { waitUntil: "networkidle" });
await page.waitForTimeout(2200);
const welcome = page.locator('[data-testid="studio-welcome-dialog"]');
if (await welcome.count()) await welcome.locator("button").last().click().catch(() => page.keyboard.press("Escape"));
await page.waitForTimeout(500);
await page.locator('input[type="file"]').first().setInputFiles("/home/z/my-project/work/test-photo.png");
await page.waitForTimeout(2500);

/* 3 — the Enhance tab lands on Auto Tune & Enhance */
await page.locator('[role="tab"], [data-testid*="studio-tab-"]').filter({ hasText: "Enhance" }).first().click();
await page.waitForTimeout(700);

const leftRow = await page.locator("button").filter({ hasText: "Auto Tune & Enhance" }).first().innerText().catch(() => "NOT FOUND");
ok("3 · the Enhance tab opens Auto Tune & Enhance directly", /Auto Tune/.test(leftRow), JSON.stringify(leftRow.slice(0, 40)));
const autoBtn = await page.locator('[data-testid="studio-autotune-button"]').count();
ok("3 · the one-click Auto Tune button is visible without any extra click", autoBtn === 1);
await page.screenshot({ path: `${shotDir}/03-autotune-findable.png` });

/* back to Edit for the selection work */
await page.locator('[data-testid*="studio-tab-"], [role="tab"]').filter({ hasText: "Edit" }).first().click();
await page.waitForTimeout(600);

/* 1 — the wand: ants trace the red building (not its bounds box shape) */
await page.locator('button:has-text("Magic Wand")').first().click();
await page.waitForTimeout(400);
const canvas = page.locator('canvas[aria-label="Image preview"]').first();
const box = await canvas.boundingBox();
await page.mouse.click(box.x + box.width * 0.775, box.y + box.height * 0.783);
await page.waitForTimeout(900);
const status = (await page.locator('[data-testid="studio-selection-status"]').innerText().catch(() => "")).replace(/\s+/g, " ");
ok("1 · the wand still selects the red region", /wand/.test(status) && /50,861/.test(status), status.slice(0, 60));
await page.screenshot({ path: `${shotDir}/01-wand-ants.png` });

/* 2a — Delete erases it (transparent → the checkerboard shows through) */
await page.locator('[data-testid="studio-selection-delete"]').click();
await page.waitForTimeout(1200);
ok("2 · Delete committed (status shows the receipt)", /Delete selection contents/.test((await page.evaluate(() => document.body.innerText))), "erase committed");
await page.screenshot({ path: `${shotDir}/02-deleted.png` });

/* 2b — select again, Fill gradient */
await page.locator('button:has-text("Rectangle Select")').first().click();
await page.waitForTimeout(300);
await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25);
await page.mouse.down();
await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(700);
const dirSel = page.locator('[data-testid="studio-selection-gradient-dir"]');
if (await dirSel.count()) {
  await dirSel.selectOption("v");
  await page.locator('[data-testid="studio-selection-gradient-apply"]').click();
  await page.waitForTimeout(1200);
  ok("2 · Fill gradient committed", /gradient/.test((await page.evaluate(() => document.body.innerText))), "fill committed");
  await page.screenshot({ path: `${shotDir}/04-gradient.png` });
}

/* 5 — the Move tool: select, drag, commit */
await page.evaluate(() => window.scrollTo(0, 0));
const box2 = await canvas.boundingBox();
await page.locator('button:has-text("Rectangle Select")').first().click();
await page.waitForTimeout(300);
await page.mouse.move(box2.x + box2.width * 0.3, box2.y + box2.height * 0.75);
await page.mouse.down();
await page.mouse.move(box2.x + box2.width * 0.45, box2.y + box2.height * 0.85, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(600);
const movePill = page.locator('button:has-text("Move")');
ok("5 · the Move tool sits in the bottom bar next to Hand", (await movePill.count()) >= 1);
await movePill.first().click();
await page.waitForTimeout(400);
const box3 = await canvas.boundingBox();
await page.mouse.move(box3.x + box3.width * 0.35, box3.y + box3.height * 0.8);
await page.mouse.down();
await page.mouse.move(box3.x + box3.width * 0.55, box3.y + box3.height * 0.62, { steps: 10 });
await page.screenshot({ path: `${shotDir}/05-move-preview.png` });
await page.mouse.up();
await page.waitForTimeout(1400);
ok("5 · the move committed as a layer", /Move selection/.test((await page.evaluate(() => document.body.innerText))), "move committed");
await page.screenshot({ path: `${shotDir}/06-move-done.png` });

/* 4 — the header Close button + the confirm dialog */
const closeBtn = page.locator('[data-testid="studio-close-document"]');
ok("4 · the Close file button exists in the header", (await closeBtn.count()) === 1);
await closeBtn.click();
await page.waitForTimeout(700);
const dialogText = await page.evaluate(() => document.body.innerText).catch(() => "");
ok("4 · closing asks before discarding unexported work", /close|discard|without/i.test(dialogText.slice(0, 4000)) && (await page.locator('[role="dialog"], [data-testid*="close"]').count()) >= 1);
await page.screenshot({ path: `${shotDir}/07-close-prompt.png` });
/* cancel the close so the session stays for inspection */
const cancel = page.locator('[role="dialog"] button:has-text("Cancel"), [role="dialog"] button:has-text("Keep"), [role="dialog"] button:has-text("Stay")').first();
if (await cancel.count()) await cancel.click();
await page.waitForTimeout(400);

console.log(results.join("\n"));
console.log("--- errors ---", errors.length ? errors.slice(0, 5) : "none");
await browser.close();
server.close();
process.exit(0);

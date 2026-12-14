/* studio-repro.mjs — reproduce the V1.16.04 right-panel blank box and the
 * "?" help-button failure on the shipped build (out/), screenshots + logs. */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, extname, relative } from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const outDir = join(root, "out");
const shotDir = "/home/z/my-project/work/repro-11605";
mkdirSync(shotDir, { recursive: true });

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".webp": "image/webp", ".jpg": "image/jpeg" };

function serve(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = join(outDir, p);
  if (!existsSync(f) || extname(f) === "") {
    if (existsSync(join(f, "index.html"))) f = join(f, "index.html");
    else if (existsSync(`${f}.html`)) f = `${f}.html`;
    else if (existsSync(join(outDir, "index.html")) && !extname(p)) f = join(outDir, "index.html");
  }
  try {
    const body = readFileSync(f);
    res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
}
const server = createServer(serve);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
console.log(`repro: serving ${relative(root, outDir)} on ${base}`);

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 300)}`); });
page.on("pageerror", (e) => errors.push(`pageerror: ${String(e?.stack ?? e).slice(0, 3000)}`));

await page.goto(`${base}/image-tools`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
/* the first-visit welcome dialog must go before anything else is clickable */
const welcome = page.locator('[data-testid="studio-welcome-dialog"]');
if (await welcome.count()) {
  console.log("welcome dialog shown — dismissing");
  const startBtn = welcome.locator("button").last();
  await startBtn.click().catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(900);
}
await page.screenshot({ path: `${shotDir}/01-studio-loaded.png` });

/* the "?" help button */
const helpBtn = page.locator('[data-testid="studio-help"]');
console.log("help button count:", await helpBtn.count());
if (await helpBtn.count()) {
  await helpBtn.first().click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${shotDir}/02-help-open.png` });
  const bodyText = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 1200);
  writeFileSync(`${shotDir}/02-help-text.txt`, bodyText);
  const helpEl = page.locator('[data-testid="help-center"], [role="dialog"]').first();
  if (await helpEl.count()) {
    console.log("help overlay text:", (await helpEl.innerText().catch(() => "(innerText failed)")).replace(/\s+/g, " ").slice(0, 600));
  }
} else {
  console.log("NO studio-help button found — dump buttons:");
  const btns = await page.locator("button").allInnerTexts();
  console.log(btns.slice(0, 30).join(" | "));
}

/* dump the right panel's actual DOM */
const ov = page.locator('[data-testid="studio-home-overview"]');
console.log("overview count:", await ov.count());
if (await ov.count()) {
  console.log("overview innerText:", JSON.stringify((await ov.innerText()).slice(0, 400)));
  console.log("docinfo count:", await page.locator('[data-testid="studio-home-docinfo"]').count());
  console.log("overview childElementCount:", await ov.evaluate((el) => el.childElementCount), "height:", await ov.evaluate((el) => el.getBoundingClientRect().height));
}

/* try to open a document so the workspace + right panel render */
const docButtons = await page.locator("button, a").evaluateAll((els) =>
  els.map((e) => e.textContent?.trim()).filter((t) => t && /open|try|sample|start|new|studio|create/i.test(t)).slice(0, 10));
console.log("doc-entry candidates:", JSON.stringify(docButtons));
for (const t of ["Try a sample image", "Open the studio", "New document", "Start editing", "Open Studio"]) {
  const b = page.locator(`button:has-text("${t}"), a:has-text("${t}")`).first();
  if (await b.count()) {
    console.log("clicking:", t);
    await b.click().catch((e) => console.log("click failed:", String(e).slice(0, 120)));
    await page.waitForTimeout(2200);
    break;
  }
}
await page.screenshot({ path: `${shotDir}/03-workspace.png` });
const wpText = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 1500);
writeFileSync(`${shotDir}/03-workspace-text.txt`, wpText);

console.log("--- errors ---");
for (const e of errors.slice(0, 12)) console.log(e);
await browser.close();
server.close();
process.exit(0);

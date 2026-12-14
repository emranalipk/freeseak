/* dev-repro.mjs — click "?" on the dev server and capture the FULL error. */
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://127.0.0.1:3177";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
const logs = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warn") logs.push(`[${m.type()}] ${m.text().slice(0, 800)}`); });
page.on("pageerror", (e) => logs.push(`PAGEERROR: ${String(e).slice(0, 2400)}`));

await page.goto(`${base}/image-tools`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(6000);
const welcome = page.locator('[data-testid="studio-welcome-dialog"]');
if (await welcome.count()) {
  await welcome.locator("button").last().click().catch(() => page.keyboard.press("Escape"));
  await page.waitForTimeout(800);
}
const helpBtn = page.locator('[data-testid="studio-help"]');
if (await helpBtn.count()) {
  await helpBtn.first().click({ force: true }).catch((e) => logs.push(`click failed: ${String(e).slice(0, 200)}`));
  await page.waitForTimeout(2500);
}
console.log("--- captured ---");
for (const l of logs.slice(0, 14)) console.log(l.slice(0, 1200));
await browser.close();
process.exit(0);

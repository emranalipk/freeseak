/* Visual evidence for the V1.14.0 handoff — /image-tools intake + workspace
   states at desktop + mobile widths. Run: node scripts/handoff-screenshots.mjs */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

const root = process.cwd();
const out = process.argv[2] ?? "/tmp/shots";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".txt": "text/plain", ".xml": "text/xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  let path = req.url.split("?")[0];
  if (path.endsWith("/")) path += "index.html";
  const candidates = [path, `${path}.html`, path.replace(/\/$/, "").replace(/\/.*/, "/index.html")];
  for (const candidate of candidates) {
    try {
      const data = await readFile(join(root, "out", candidate));
      res.writeHead(200, { "content-type": types[extname(candidate)] ?? "application/octet-stream" });
      res.end(data);
      return;
    } catch {}
  }
  res.writeHead(404); res.end("nope");
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;
const browser = await chromium.launch();

async function shot(width, height, url, name, actions) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`http://127.0.0.1:${port}${url}`, { waitUntil: "load" });
  await page.waitForTimeout(1200);
  if (actions) {
    try { await actions(page); } catch { console.log("  (action skipped:", name, ")"); }
  }
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: false });
  await page.close();
  console.log("shot", name);
}

await shot(1440, 1000, "/image-tools", "image-tools-desktop-full");
await shot(1440, 1000, "/image-tools", "image-tools-desktop-workspace", async (page) => {
  await page.evaluate(() => {
    const el = document.getElementById("image-studio-workspace");
    if (el) el.scrollIntoView({ block: "start" });
  });
  await page.waitForTimeout(600);
});
await shot(390, 844, "/image-tools", "image-tools-mobile", async (page) => {
  await page.evaluate(() => {
    const el = document.getElementById("image-studio-workspace");
    if (el) el.scrollIntoView({ block: "start" });
  });
  await page.waitForTimeout(600);
});
await browser.close();
server.close();

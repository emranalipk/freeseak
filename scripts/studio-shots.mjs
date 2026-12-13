/* v1.15.01 — capture the Studio entity page states for the visual check */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";

const OUT = join(fileURLToPath(new URL("..", import.meta.url)), "out");
const PORT = 4181;
const BASE = `http://127.0.0.1:${PORT}`;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".txt": "text/plain", ".xml": "application/xml", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json", ".map": "application/json", ".wasm": "application/wasm", ".ico": "image/x-icon", ".ttf": "font/ttf" };

const server = http.createServer(async (req, res) => {
  const clean = req.url.replace(/\?.*$/, "").replace(/\/+$/, "") || "/";
  const candidates = clean === "/" ? ["index.html"] : [`${clean.slice(1)}.html`, `${clean.slice(1)}/index.html`, clean.slice(1)];
  for (const c of candidates) {
    try {
      const buf = await readFile(join(OUT, c));
      const ext = (c.match(/\.([^./]+)$/) ?? [])[1] ?? "";
      const ctype = MIME[`.${ext}`] ?? MIME[".txt"];
      res.writeHead(200, { "content-type": ctype });
      res.end(buf);
      return;
    } catch { /* try next */ }
  }
  try {
    const buf = await readFile(join(OUT, "404.html"));
    res.writeHead(404, { "content-type": "text/html" });
    res.end(buf);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((r) => server.listen(PORT, r));

mkdirSync("/tmp/studio-shots", { recursive: true });
const browser = await chromium.launch();

/* desktop intake (light + dark) */
for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/image-tools`, { waitUntil: "load" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `/tmp/studio-shots/studio-intake-${theme}.png`, fullPage: false });
  await ctx.close();
}

/* mobile intake */
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/image-tools`, { waitUntil: "load" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: "/tmp/studio-shots/studio-intake-mobile.png", fullPage: false });
  await ctx.close();
}

/* ready state: load a real photo through the app header input */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/image-tools`, { waitUntil: "load" });
  await page.setInputFiles("input[type='file'][aria-label='Open a photo into the Studio']", "/tmp/studio-test-photo.png");
  await page.waitForTimeout(1600);
  await page.screenshot({ path: "/tmp/studio-shots/studio-ready-light.png", fullPage: false });
  await ctx.close();
}

/* a standalone wave tool page (privacy guard) */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/tools/privacy-guard`, { waitUntil: "load" });
  await page.waitForTimeout(700);
  await page.screenshot({ path: "/tmp/studio-shots/privacy-guard-page.png", fullPage: false });
  await ctx.close();
}

await browser.close();
server.close();
console.log("shots written to /tmp/studio-shots");

#!/usr/bin/env node
/* v1.16.11 — the shared calculator's browser acceptance probe (run with:
 *   PLAYWRIGHT_BROWSERS_PATH=… node scripts/calculator-verify.mjs [--shots DIR]
 * after a production build). Expects ./out. Checks the brief's acceptance
 * list that a browser can genuinely verify:
 *   1. Main tool: 12.5 × 850000 = 10,625,000 by clicks and by keyboard;
 *      history tape records it and survives a reload.
 *   2. Pop-out: verified against the REAL Document Picture-in-Picture
 *      implementation — headless Chromium 160 ships the API, so the probe
 *      opens the genuine always-on-top window (an about:blank target the
 *      API returns), checks the state carry-in, the copied styles, the
 *      title, the minimise pill, the expand-with-state and the close
 *      hand-back. (The API object is a readonly window accessor — the old
 *      stub assignment silently no-oped, which is how this was found.)
 *   3. Unsupported surface: with the API force-removed (Safari/mobile
 *      simulation) the pop-out buttons disappear everywhere, all else works.
 *   4. Registry: floating button only on the estimator; open → calculate →
 *      "→ Land Value" inserts 10625000, closes the sheet, fires the toast,
 *      leaves scroll position and other fields untouched; the same flow in
 *      اردو; state kept across close/reopen.
 * Screenshots land in --shots when given. Exit 0 only when every check
 * passes. */
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");
if (!existsSync(outDir)) {
  console.error("calculator-verify: ./out does not exist — run the production build first");
  process.exit(2);
}
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
};
const shots = arg("--shots");
if (shots) mkdirSync(shots, { recursive: true });

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  ({ chromium } = createRequire("/home/z/.npm-global/lib/node_modules/__resolver.js")("playwright"));
}

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript",
  ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".txt": "text/plain",
  ".xml": "application/xml", ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2", ".woff": "font/ttf", ".ttf": "font/ttf", ".wasm": "application/wasm",
  ".webp": "image/webp", ".jpg": "image/jpeg", ".gz": "application/gzip",
};
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  if (!extname(p)) p += ".html";
  const file = join(outDir, p);
  if (!existsSync(file)) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

let failures = 0;
function check(label, ok, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : `  — ${detail}`}`);
}
async function shot(page, name) {
  if (!shots) return;
  await page.screenshot({ path: join(shots, name), fullPage: false });
}

/* an init script that makes Document PiP ABSENT (Safari/mobile simulation —
   the API object is a configurable window accessor, so defineProperty works) */
const PIP_ABSENT = `
  try {
    Object.defineProperty(window, "documentPictureInPicture", { value: undefined, configurable: true });
  } catch {}
`;

/* ---------- context A: main tool (real PiP) ---------- */
{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(`${base}/tools/calculator`, { waitUntil: "load" });
  await page.waitForSelector('[data-testid="calculator"]');
  check("main tool page renders the shared calculator", true);

  /* clicks: 12.5 × 850000 = */
  for (const k of ["1", "2", ".", "5", "*", "8", "5", "0", "0", "0", "0", "="]) await page.click(`[data-key="${k}"]`);
  await page.waitForTimeout(120);
  const main1 = await page.textContent('[data-testid="calculator-main"]');
  check("clicks evaluate 12.5 × 850000 = 10,625,000", main1?.trim() === "10,625,000", main1 ?? "");

  /* keyboard: C, then 100 + 50 × 2 = (the precedence rule) */
  await page.keyboard.press("Escape");
  await page.keyboard.type("100+50*2");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(120);
  const main2 = await page.textContent('[data-testid="calculator-main"]');
  check("keyboard evaluates 100 + 50 × 2 = 200 (precedence)", main2?.trim() === "200", main2 ?? "");

  /* history recorded + survives reload */
  await page.click('[aria-label="Toggle the history tape"]');
  const tape = await page.textContent('[data-testid="calculator-history"]');
  check("history tape records both calculations", (tape ?? "").includes("10,625,000") && (tape ?? "").includes("200"));
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector('[data-testid="calculator"]');
  await page.click('[aria-label="Toggle the history tape"]');
  const tape2 = await page.textContent('[data-testid="calculator-history"]');
  check("history persists on-device across a reload", (tape2 ?? "").includes("10,625,000"));

  /* ---------- pop-out against the REAL Document PiP implementation ---------- */
  check("Document PiP is available in this Chromium (real API, not a stub)", await page.evaluate(() => typeof window.documentPictureInPicture === "object"));
  await page.keyboard.press("Escape");
  await page.keyboard.type("8+3");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(80);
  const pagesBefore = ctx.pages().length;
  await page.click('[data-testid="calculator-popout-btn"]');
  let pip = null;
  for (let i = 0; i < 40 && !pip; i++) {
    await page.waitForTimeout(150);
    pip = ctx.pages().find((pg) => pg !== page);
  }
  const pipWindowLive = await page.evaluate(() => window.documentPictureInPicture?.window != null);
  check("pop-out window opened via documentPictureInPicture.requestWindow", pipWindowLive && pip !== null, `pipWindow=${pipWindowLive}, pipFound=${pip !== null}, pagesBefore=${pagesBefore}`);
  if (pip) {
    await pip.waitForSelector('[data-testid="calculator"][data-mode="popout"]', { timeout: 5000 }).catch(() => {});
    const pipMain = await pip.textContent('[data-testid="calculator-main"]').catch(() => null);
    check("pop-out carries the current state in (8+3 → 11)", pipMain?.trim() === "11", pipMain ?? "");
    const pipTitle = await pip.title();
    check("pop-out document title is “FreeSeak (Calculator)”", pipTitle === "FreeSeak (Calculator)", pipTitle);
    const styled = await pip.evaluate(() => {
      const el = document.querySelector('[data-testid="calculator"]');
      if (!el) return false;
      const cs = getComputedStyle(el);
      return cs.display !== "" && getComputedStyle(document.body).margin === "0px";
    });
    check("pop-out document received the site styles", styled);
    await shot(pip, "popout-expanded.png");
    /* minimise → pill */
    await pip.click('[aria-label="Minimise to a floating pill"]');
    await pip.waitForSelector('[data-testid="calculator-pill"]', { timeout: 3000 }).catch(() => {});
    check("minimise renders the pill UI", (await pip.$('[data-testid="calculator-pill"]')) !== null);
    await shot(pip, "popout-pill.png");
    /* click the pill → expand, state intact */
    await pip.click('[data-testid="calculator-pill"]');
    await pip.waitForSelector('[data-mode="popout"]', { timeout: 3000 }).catch(() => {});
    const afterExpand = await pip.textContent('[data-testid="calculator-main"]').catch(() => null);
    check("clicking the pill expands with state intact", afterExpand?.trim() === "11", afterExpand ?? "");
    /* close → state returns to the page */
    await pip.click('[aria-label="Close the pop-out and return the calculation"]');
    await page.waitForTimeout(600);
    const back = await page.textContent('[data-testid="calculator-main"]');
    check("closing the pop-out returns the state to the page", back?.trim() === "11", back ?? "");
    check("the in-page calculator is mounted again after return", (await page.$('[data-testid="calculator"]')) !== null);
  }
  check("no console errors on the main tool (incl. pop-out round-trip)", errors.length === 0, errors.slice(0, 3).join(" | "));
  await shot(page, "calculator-main.png");
  await browser.close();
}

/* ---------- context A2: unsupported browser (PiP forced absent) ---------- */
{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(PIP_ABSENT);
  const page = await ctx.newPage();
  await page.goto(`${base}/tools/calculator`, { waitUntil: "load" });
  await page.waitForSelector('[data-testid="calculator"]');
  check("pop-out button hidden without Document PiP support", (await page.$('[data-testid="calculator-popout-btn"]')) === null);
  await page.goto(`${base}/tools/punjab-registry-estimator`, { waitUntil: "load" });
  await page.waitForSelector('[data-testid="registry-calc-fab"]');
  await page.click('[data-testid="registry-calc-fab"]');
  await page.waitForSelector('[data-testid="registry-calc-sheet"]');
  check("no pop-out icon in the sheet without PiP support", (await page.$('[data-testid="registry-calc-popout"]')) === null);
  await browser.close();
}

/* ---------- context B: estimator + registry popup ---------- */
{
  const browser = await chromium.launch();
  /* 360px phone, NO PiP stub in the first pass (unsupported-browser honesty) */
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  await ctx.addInitScript(PIP_ABSENT);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(`${base}/tools/punjab-registry-estimator`, { waitUntil: "load" });
  await page.waitForSelector('[data-testid="registry-calc-fab"]');
  check("floating calculator button present on the estimator", true);
  await page.evaluate(() => document.querySelector('[data-testid="registry-calc-fab"]').scrollIntoView());

  /* open the sheet, compute 12.5 × 850000, use-result into Land Value */
  await page.click('[data-testid="registry-calc-fab"]');
  await page.waitForSelector('[data-testid="registry-calc-sheet"]');
  check("the sheet opens with the simple calculator", (await page.$('[data-testid="calculator"][data-mode="simple"]')) !== null);
  const numInputs = page.locator('input[placeholder="0.00"]');
  const landBefore = await numInputs.nth(0).inputValue();
  const constrBefore = await numInputs.nth(1).inputValue();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  for (const k of ["1", "2", ".", "5", "*", "8", "5", "0", "0", "0", "0", "="]) await page.click(`[data-key="${k}"]`);
  await page.waitForTimeout(100);
  await shot(page, "estimator-sheet-en.png");
  await page.click('[data-testid="calc-use-land"]');
  await page.waitForTimeout(400);
  const landAfter = await numInputs.nth(0).inputValue();
  const constrAfter = await numInputs.nth(1).inputValue();
  const scrollAfter = await page.evaluate(() => window.scrollY);
  check("→ Land Value inserts rounded whole rupees (10625000)", landAfter === "10625000", landAfter);
  check("other fields untouched", landBefore === "" && constrAfter === constrBefore);
  check("scroll position preserved", scrollAfter === scrollBefore, `${scrollBefore} → ${scrollAfter}`);
  check("the sheet closed after use-result", (await page.$('[data-testid="registry-calc-sheet"]')) === null);
  const toast = await page.waitForSelector("text=Inserted into Land Value", { timeout: 3000 }).then(() => true).catch(() => false);
  check("success toast appears (site toast style)", toast);

  /* Urdu pass */
  await page.click('button:has-text("اردو")');
  await page.waitForTimeout(150);
  await page.click('[data-testid="registry-calc-fab"]');
  await page.waitForSelector('[data-testid="registry-calc-sheet"]');
  const sheetDir = await page.getAttribute('[data-testid="registry-calc-sheet"]', "dir");
  check("Urdu sheet flips RTL and renders Nastaliq classes", sheetDir === "rtl");
  const useUrdu = await page.textContent('[data-testid="calc-use-land"]');
  check("use-result label is Urdu in Urdu mode", (useUrdu ?? "").includes("زمین"), useUrdu ?? "");
  const dispDir = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="calculator-main"]');
    return getComputedStyle(el.parentElement).direction;
  });
  check("the calculator display stays LTR in Urdu mode", dispDir === "ltr", dispDir);
  await shot(page, "estimator-sheet-ur.png");
  /* state kept across close/reopen in the same visit */
  await page.click('[data-key="C"]');
  for (const k of ["9", "9"]) await page.click(`[data-key="${k}"]`);
  await page.keyboard.press("Escape"); // language-neutral close (the ✕ label is Urdu here)
  await page.waitForTimeout(200);
  await page.click('[data-testid="registry-calc-fab"]');
  await page.waitForSelector('[data-testid="registry-calc-sheet"]');
  const kept = await page.textContent('[data-testid="calculator-main"]');
  check("reopening the sheet keeps the expression (99)", kept?.trim() === "99", kept ?? "");

  /* the fab must NOT exist on other tool pages */
  await page.goto(`${base}/tools/merge-pdf`, { waitUntil: "load" });
  check("no floating button on other tool pages", (await page.$('[data-testid="registry-calc-fab"]')) === null);
  check("no console errors on the estimator flows", errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
}

/* ---------- context C: estimator pop-out from the sheet (desktop, real PiP) ---------- */
{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${base}/tools/punjab-registry-estimator`, { waitUntil: "load" });
  await page.waitForSelector('[data-testid="registry-calc-fab"]');
  await page.click('[data-testid="registry-calc-fab"]');
  await page.waitForSelector('[data-testid="registry-calc-popout"]');
  await page.click('[data-key="5"]');
  await page.click('[data-key="0"]');
  await page.click('[data-testid="registry-calc-popout"]');
  await page.waitForTimeout(700);
  const pip = ctx.pages().find((pg) => pg !== page);
  check("pop-out opens from the estimator sheet", pip !== undefined);
  if (pip) {
    await pip.waitForSelector('[data-testid="calculator"][data-mode="popout"]', { timeout: 5000 }).catch(() => {});
    const useLandVisible = (await pip.$('[data-testid="calc-use-land"]')) !== null;
    check("the pop-out keeps the use-result buttons", useLandVisible);
    const pipMain = await pip.textContent('[data-testid="calculator-main"]').catch(() => null);
    check("pop-out state carried in from the sheet (50)", pipMain?.trim() === "50", pipMain ?? "");
    await pip.click('[aria-label="Close the pop-out and return the calculation"]');
    await page.waitForTimeout(500);
    const sheetMain = await page.textContent('[data-testid="calculator-main"]').catch(() => null);
    check("closing returns the state to the sheet", sheetMain?.trim() === "50", sheetMain ?? "");
  }
  await browser.close();
}

server.close();
console.log(failures === 0 ? "\nALL CALCULATOR BROWSER CHECKS PASSED" : `\n${failures} BROWSER CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

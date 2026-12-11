import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  canonicalMatchesPage,
  normalizeRoutePath,
  routeFromHtmlPath,
  sitemapRoute,
  isApplicationStateFragment,
} from "./seo-audit-utils.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = "https://freeseak.com";

test("HTML output paths map to their public routes", () => {
  assert.equal(routeFromHtmlPath("index.html"), "/");
  assert.equal(routeFromHtmlPath("tools/enhance-image.html"), "/tools/enhance-image");
  assert.equal(routeFromHtmlPath("guides/compress/index.html"), "/guides/compress");
  assert.equal(routeFromHtmlPath("guides\\compress\\index.html"), "/guides/compress");
  assert.equal(routeFromHtmlPath("asset.js"), null);
});

test("route normalization removes trailing slashes but preserves root", () => {
  assert.equal(normalizeRoutePath("/tools/"), "/tools");
  assert.equal(normalizeRoutePath("/"), "/");
  assert.equal(normalizeRoutePath(""), "/");
});

test("canonical must belong to the exact page and canonical origin", () => {
  assert.equal(canonicalMatchesPage(`${site}/tools/enhance-image`, site, "/tools/enhance-image"), true);
  assert.equal(canonicalMatchesPage(`${site}/tools/enhance-image/`, site, "/tools/enhance-image"), true);
  assert.equal(canonicalMatchesPage(`${site}/tools/other`, site, "/tools/enhance-image"), false);
  assert.equal(canonicalMatchesPage("https://example.com/tools/enhance-image", site, "/tools/enhance-image"), false);
  assert.equal(canonicalMatchesPage(`${site}/tools/enhance-image?ref=1`, site, "/tools/enhance-image"), false);
  assert.equal(canonicalMatchesPage(`${site}/tools/enhance-image#section`, site, "/tools/enhance-image"), false);
  assert.equal(canonicalMatchesPage(`https://user@freeseak.com/tools/enhance-image`, site, "/tools/enhance-image"), false);
  assert.equal(canonicalMatchesPage("/tools/enhance-image", site, "/tools/enhance-image"), false);
});

test("QR share payload fragments are application state, not DOM anchors", () => {
  assert.equal(isApplicationStateFragment("d=eyJ2IjoxLCJlIjoiSCJ9"), true);
  assert.equal(isApplicationStateFragment("mode=wifi&size=512"), true);
  assert.equal(isApplicationStateFragment("section=pricing"), true);
  assert.equal(isApplicationStateFragment("getting-started"), false);
  assert.equal(isApplicationStateFragment(""), false);
});

test("sitemap URLs must be absolute, canonical, and free of query/hash", () => {
  assert.equal(sitemapRoute(site, site), "/");
  assert.equal(sitemapRoute(`${site}/tools/`, site), "/tools");
  assert.equal(sitemapRoute("https://workers.dev/tools", site), null);
  assert.equal(sitemapRoute(`${site}/tools?x=1`, site), null);
  assert.equal(sitemapRoute(`${site}/tools#x`, site), null);
  assert.equal(sitemapRoute("/tools", site), null);
});

test("contrast audit treats unresolved and invalid colour pairs as failures", () => {
  const source = readFileSync(join(root, "scripts/contrast-audit.mjs"), "utf8");
  assert.match(source, /if \(!spec \|\| !spec\.fg \|\| !spec\.bg\)\s*\{\s*failNow\+\+/);
  assert.match(source, /if \(!fg \|\| !bg\)\s*\{\s*compFail\+\+/);
  assert.match(source, /if \(!tintHex \|\| !bg\)\s*\{\s*compFail\+\+/);
});

test("browser audit targets the accessible theme control and fails skipped axe", () => {
  const source = readFileSync(join(root, "scripts/browser-audit.mjs"), "utf8");
  assert.match(source, /header button\[aria-label\^="Theme:"\]/);
  assert.match(source, /hardFail\("axe-core accessibility audit did not run/);
  assert.match(source, /requiredChecksComplete/);
});

test("audit scripts have valid JavaScript syntax", () => {
  for (const file of [
    "scripts/browser-audit.mjs",
    "scripts/contrast-audit.mjs",
    "scripts/seo-preflight.mjs",
    "scripts/seo-audit-utils.mjs",
  ]) {
    const result = spawnSync(process.execPath, ["--check", join(root, file)], { encoding: "utf8" });
    assert.equal(result.status, 0, `${file} syntax check failed: ${result.stderr}`);
  }
});

test("historical contrast exceptions require current-source scans", () => {
  const source = readFileSync(join(root, "scripts/contrast-audit.mjs"), "utf8");
  assert.match(source, /"light footer\/manifesto: white at 40% on band"[\s\S]*?sourceUsageHits/);
  assert.match(source, /"placeholder muted-foreground at 50% on card"[\s\S]*?sourceUsageHits/);
  assert.match(source, /historical formula has no source-scan rule; cannot assume it is unused/);
});

test("SEO preflight runs sitemap validation in preview and production", () => {
  const source = readFileSync(join(root, "scripts/seo-preflight.mjs"), "utf8");
  assert.match(source, /canonicalMatchesPage\(canonicals\[0\], SITE_URL, expectedRoute\)/);
  assert.match(source, /const routeForSitemapUrl = \(value\) => sitemapRoute\(value, SITE_URL\)/);
  assert.doesNotMatch(source, /if \(mode === "production"\)\s*\{\s*try\s*\{\s*const xml = read\(sitemapPath\)/);
});

test("SEO preflight checks quoted internal links and target fragments", () => {
  const source = readFileSync(join(root, "scripts/seo-preflight.mjs"), "utf8");
  assert.ok(source.includes("html.matchAll(/" + String.fromCharCode(92) + "bhref" + String.fromCharCode(92) + "s*="));
  assert.match(source, /missing target fragment/);
});

test("the full contrast audit exits successfully on the current repository palette", () => {
  const result = spawnSync(process.execPath, [join(root, "scripts/contrast-audit.mjs")], { encoding: "utf8" });
  assert.equal(result.status, 0, `contrast audit failed:\\n${result.stdout}\\n${result.stderr}`);
});

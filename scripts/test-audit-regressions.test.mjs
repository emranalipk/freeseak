import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  canonicalMatchesPage,
  normalizeRoutePath,
  routeFromHtmlPath,
  sitemapRoute,
} from "./seo-audit-utils.mjs";

const root = join(import.meta.dirname, "..");
const site = "https://freeseak.com";

test("HTML output paths map to their public routes", () => {
  assert.equal(routeFromHtmlPath("index.html"), "/");
  assert.equal(routeFromHtmlPath("tools/enhance-image.html"), "/tools/enhance-image");
  assert.equal(routeFromHtmlPath("guides/compress/index.html"), "/guides/compress");
  assert.equal(routeFromHtmlPath("guides\\\\compress\\\\index.html"), "/guides/compress");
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

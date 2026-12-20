#!/usr/bin/env node
/**
 * v1.0.3 — SEO preflight (runs as `postbuild`, i.e. inside CI and the
 * Cloudflare Workers build; a failure fails the deploy loudly, by design).
 *
 * Also runnable by hand: `npm run seo:preflight` after a build.
 *
 * preview mode (default) asserts, against ./out:
 *   1. _headers carries the X-Robots-Tag noindex
 *   2. robots.txt has NO sitemap line
 *   3. every generated .html page carries the <meta robots noindex>
 * production mode asserts the exact opposite:
 *   1. ZERO occurrences of "noindex" anywhere in the build output
 *   2. robots.txt carries the real sitemap line
 *   3. _headers carries no noindex outside the scoped /pk variant (v1.9.0)
 *   4. sitemap.xml is validated in BOTH modes: exact canonical origin,
 *      emitted-page resolution, duplicate/noindex exclusion, and page-owned
 *      canonical agreement. Production additionally rejects workers.dev
 *      host strings in the output.
 *   5. every sitemap URL has an explicit ROUTE_DATES entry (v1.8.0, M5 —
 *      no silent fallback to the homepage date)
 *   6. the tool count agrees between catalogue, sitemap and every
 *      hand-written count in the output (v1.8.0, M5)
 *   7. every emitted JSON-LD block parses as JSON (v1.8.0, M5)
 *   8. CATEGORY counts agree with the catalogue everywhere — built HTML
 *      AND README/docs (v1.9.0, Priority 4; runs in BOTH modes)
 *   9. camera policy is exactly camera=(self) in the generated _headers
 *      (v1.9.1, Correction B-G — the V1.9.0 camera=() root cause guard)
 *  10. every content page: unique sane title + description, exactly one
 *      canonical on the production host, OG title/description, html lang
 *      (v1.9.2, completion §11 — `--report` prints the per-page table)
 *  11. sitemap integrity: no duplicate URLs, no phantom routes (every
 *      sitemap URL resolves to an emitted page), no noindex page listed
 *      (v1.9.2, completion §12.3/§16)
 *  12. internal links: every href="/…" on a content page resolves to the
 *      build output (v1.9.2, completion §14/§16)
 *  13. canonical↔sitemap agreement: every content-page canonical is in
 *      the sitemap (v1.9.2, completion §12.3)
 *
 * Rule 3: SITE_URL is parsed from src/lib/site.ts, never hardcoded here.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalMatchesPage, isApplicationStateFragment, normalizeRoutePath, routeFromHtmlPath, sitemapRoute } from "./seo-audit-utils.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "out");

const siteTs = readFileSync(join(root, "src/lib/site.ts"), "utf8");
const SITE_URL = (siteTs.match(/export const SITE_URL\s*=\s*"(https:\/\/[^"]+)"/) || [])[1];
if (!SITE_URL) {
  console.error("seo-preflight: cannot find SITE_URL in src/lib/site.ts");
  process.exit(1);
}

const mode = process.env.SITE_MODE === "production" ? "production" : "preview";
const failures = [];
const ok = (label) => console.log(`  ✓ ${label}`);
const bad = (label) => {
  failures.push(label);
  console.error(`  ✗ ${label}`);
};

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const read = (p) => readFileSync(p, "utf8");

/* v1.9.0 — parse a _headers file into {path, directives[]} blocks so a
   deliberately scoped noindex (/pk) can be distinguished from a leaked
   global one (Priority 4 + Priority 7). */
function parseHeaderBlocks(text) {
  const blocks = [];
  let current = null;
  for (const line of text.split("\n")) {
    if (/^\s*#/.test(line) || !line.trim()) continue;
    if (/^\S/.test(line)) {
      current = { path: line.trim(), directives: [] };
      blocks.push(current);
    } else if (current) {
      current.directives.push(line.trim());
    }
  }
  return blocks;
}

/* Parse the lib/guides registry — the publishing switch. Returns the
   slugs whose `published` flag is false (their noindex is deliberate and
   scoped: the guide exists for preview but must not be indexed until the
   owner flips the flag) and the published ones (which must never carry
   noindex — a build that ships one WITH noindex is a real leak). */
function readGuidesRegistry() {
  const src = read(join(dirname(fileURLToPath(import.meta.url)), "..", "src", "lib", "guides.ts"));
  const unpublished = [];
  const published = [];
  for (const m of src.matchAll(/slug: "([^"]+)",[\s\S]*?published: (true|false)/g)) {
    (m[2] === "true" ? published : unpublished).push(m[1]);
  }
  return { unpublished, published };
}

/* noindex may appear on the 404 artifacts (Next.js injects it there
   itself), on the /pk homepage variant (deliberate, scoped — the
   Pakistan homepage must never be indexed), and — since v1.16.10 — on
   UNPUBLISHED guides (the owner's weekly publish gate: the page exists
   for preview at its real URL, but is noindex until its flag flips).
   Matched against the path relative to ./out. */
function isAllowedNoindex(p) {
  const rel = relative(out, p);
  if (/404|_not-found/.test(rel) || /^pk(\/|\.html)/.test(rel)) return true;
  const m = rel.match(/^guides\/([a-z0-9-]+)\.html$/);
  if (!m) return false;
  return unpublishedGuides.has(`guides/${m[1]}`);
}
const { unpublished: _unpublishedSlugs, published: _publishedSlugs } = readGuidesRegistry();
const unpublishedGuides = new Set(_unpublishedSlugs);
const publishedGuides = new Set(_publishedSlugs);

console.log(`seo-preflight: mode=${mode} SITE_URL=${SITE_URL}`);

const headersPath = join(out, "_headers");
const robotsPath = join(out, "robots.txt");
const sitemapPath = join(out, "sitemap.xml");
if (!statSync(out, { throwIfNoEntry: false })) {
  console.error("seo-preflight: ./out does not exist — run the build first");
  process.exit(1);
}

if (mode === "preview") {
  /* 1 — headers */
  try {
    if (/X-Robots-Tag:\s*noindex/.test(read(headersPath))) ok("_headers: X-Robots-Tag noindex present");
    else bad("_headers: X-Robots-Tag noindex MISSING");
  } catch {
    bad("_headers: file missing from ./out");
  }
  /* 2 — robots.txt */
  try {
    const robots = read(robotsPath);
    if (!/sitemap:/i.test(robots)) ok("robots.txt: no sitemap line in preview ✓");
    else bad("robots.txt: sitemap line present in PREVIEW (must be withheld)");
    if (/User-agent:\s*\*/i.test(robots)) ok("robots.txt: allows crawling (noindex stays visible)");
    else bad("robots.txt: crawl-blocking found — a blocked URL cannot see its noindex");
  } catch {
    bad("robots.txt: missing from ./out (src/app/robots.ts should generate it)");
  }
  /* 3 — meta noindex on every page */
  const htmls = walk(out).filter((p) => p.endsWith(".html"));
  const missing = htmls.filter((p) => !/name="robots"[^>]*content="[^"]*noindex/.test(read(p)));
  if (htmls.length === 0) bad("no .html files found in ./out");
  else if (missing.length === 0) ok(`meta robots noindex present on all ${htmls.length} pages`);
  else bad(`meta robots noindex MISSING on ${missing.length}/${htmls.length} pages — first: ${missing.slice(0, 3).map((p) => relative(out, p)).join(", ")}`);
} else {
  /* 1 — zero noindex directives WE could emit, on real content pages.
     Exempts: the 404/not-found artifacts — Next.js auto-injects
     <meta robots noindex> into its not-found page at runtime — and, since
     v1.9.0, the /pk homepage variant, whose noindex is deliberate and
     scoped (see isAllowedNoindex above). What this check must catch is
     OUR preview layer leaking into a production build — layout meta,
     robots.txt crawl-blocks, or the generated _headers anywhere outside
     those exemptions. */
  const metaOffenders = walk(out)
    .filter((p) => p.endsWith(".html") && !isAllowedNoindex(p))
    .filter((p) => /name="robots"[^>]*content="[^"]*noindex/.test(read(p)));
  /* v1.16.10 — the mirror check: a PUBLISHED guide must never carry
     noindex (its flag says it is live; a noindex there would mean the
     page's metadata and the registry disagree) */
  const publishedOffenders = walk(out)
    .filter((p) => p.endsWith(".html"))
    .filter((p) => {
      const m = relative(out, p).match(/^guides\/([a-z0-9-]+)\.html$/);
      return Boolean(m && publishedGuides.has(`guides/${m[1]}`));
    })
    .filter((p) => /name="robots"[^>]*content="[^"]*noindex/.test(read(p)));
  const headersNoindex = (() => {
    try {
      /* block-aware: a scoped /pk noindex is deliberate; anything else leaks */
      const offenders = parseHeaderBlocks(read(headersPath)).filter(
        (b) => /noindex/i.test(b.directives.join(" ")) && !/^\/pk/.test(b.path),
      );
      return offenders.length > 0;
    } catch {
      return false;
    }
  })();
  let robotsDisallow = false;
  try {
    robotsDisallow = /disallow:/i.test(read(robotsPath));
  } catch {
    /* robots.txt missing is caught by the dedicated check below */
  }
  if (metaOffenders.length === 0 && !headersNoindex && !robotsDisallow) {
    ok(`production: zero noindex directives on content pages (${_unpublishedSlugs.length} unpublished guide(s) allowed by the lib/guides publish gate; 404 page's automatic noindex is expected Next.js behaviour)`);
  } else {
    const why = [
      ...metaOffenders.map((p) => `meta noindex in ${relative(out, p)}`),
      ...publishedOffenders.map((p) => `PUBLISHED guide still noindexed: ${relative(out, p)}`),
      headersNoindex ? "noindex in _headers" : "",
      robotsDisallow ? "Disallow: in robots.txt" : "",
    ].filter(Boolean);
    bad(`production: our noindex layer leaked into the build — ${why.join("; ")}`);
  }
  /* 2 — robots.txt sitemap line */
  try {
    const robots = read(robotsPath);
    if (robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) ok("robots.txt: production sitemap line present");
    else bad(`robots.txt: missing "Sitemap: ${SITE_URL}/sitemap.xml"`);
  } catch {
    bad("robots.txt: missing from ./out");
  }
  /* 3 — _headers clean: a noindex is allowed ONLY scoped under /pk*
        (the deliberate Pakistan-variant noindex). Anything else — above
        all a /* block — means the preview layer leaked into production. */
  try {
    const blocks = parseHeaderBlocks(read(headersPath));
    const offenders = blocks.filter(
      (b) => /noindex/i.test(b.directives.join(" ")) && !/^\/pk/.test(b.path),
    );
    if (offenders.length === 0) ok("_headers: no noindex outside the /pk variant (production)");
    else bad(`_headers: noindex present in a PRODUCTION build under: ${offenders.map((b) => b.path).join(", ")}`);
  } catch {
    bad("_headers: missing from ./out");
  }
  /* 4 — sitemap shape */
  try {
    const xml = read(sitemapPath);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((mm) => mm[1]);
    const foreign = locs.filter((u) => !u.startsWith(SITE_URL));
    if (locs.length > 0 && foreign.length === 0) ok(`sitemap.xml: ${locs.length} URLs, all on ${SITE_URL}`);
    else if (locs.length === 0) bad("sitemap.xml: no <loc> entries");
    else bad(`sitemap.xml: ${foreign.length} URLs do not start with ${SITE_URL}`);
    if (locs.some((u) => u.startsWith(`${SITE_URL}/punjab-registry-costs`))) ok("sitemap.xml: punjab-registry-costs listed");
    else bad("sitemap.xml: punjab-registry-costs missing");
    /* and the staging host must appear nowhere */
    const stray = walk(out).filter((p) => /\.(html|txt|xml|js|json|mjs|css)$/.test(p) && read(p).includes("workers.dev"));
    if (stray.length === 0) ok("production: no workers.dev references in the output");
    else bad(`production: workers.dev referenced in ${stray.length} files — first: ${stray.slice(0, 5).map((p) => relative(out, p)).join(", ")}`);

    /* 5 — v1.8.0 (M5): every sitemap URL has an explicit route date.
       The M0 audit found 22 of 43 URLs silently inheriting the homepage's
       date through the ROUTE_DATES fallback — a stale count waiting to
       happen. A missing entry now blocks the production build. */
    const datesTs = read(join(root, "src/lib/route-dates.ts"));
    const dated = new Set(
      [...datesTs.matchAll(/(?:"([^"]*)"|([A-Za-z][A-Za-z0-9]*)):\s*"(\d{4}-\d{2}-\d{2})"/g)].map(
        (m) => m[1] ?? m[2],
      ),
    );
    const undated = locs
      .map((u) => (u === SITE_URL ? "" : u.slice(SITE_URL.length + 1)))
      .filter((path) => !dated.has(path));
    if (undated.length === 0) ok(`route-dates: all ${locs.length} sitemap URLs carry an explicit date`);
    else bad(`route-dates: ${undated.length} sitemap URL(s) fall back to the homepage date — add entries to src/lib/route-dates.ts: ${undated.slice(0, 6).join(", ")}`);

    /* 6 — v1.8.0 (M5): the tool count agrees everywhere.
       The catalogue is the only source; a hand-written count ("Use 22 free
       online tools") that drifted from the catalogue is exactly what the
       M0 audit caught on the live site. The pattern only matches bare
       counts — qualified phrases like "All 11 FreeSeak PDF tools" don't. */
    const catalogue = read(join(root, "src/lib/tools.ts"));
    const nTools = (catalogue.match(/^\s{4}id: "/gm) || []).length;
    const toolUrls = locs.filter((u) => u.startsWith(`${SITE_URL}/tools/`)).length;
    if (toolUrls === nTools) ok(`tool count: sitemap lists ${toolUrls} tool pages = catalogue`);
    else bad(`tool count: sitemap has ${toolUrls} tool URLs but the catalogue defines ${nTools}`);
    const countBad = [];
    for (const p of walk(out).filter((p) => p.endsWith(".html") && !isAllowedNoindex(p))) {
      for (const m of read(p).matchAll(/\b(?:Use|browse all|Browse all|All|all)\s+(\d+)\s+(?:(?:free|online)\s+)*(?:(?:FreeSeak|free|online)\s+)*tools\b/g)) {
        if (Number(m[1]) !== nTools) countBad.push(`${relative(out, p)}: "${m[0]}"`);
      }
    }
    if (countBad.length === 0) ok(`tool count: no stale hand-written count in the output (${nTools} everywhere it is stated)`);
    else bad(`tool count: stale hand-written count found — update it or compute from TOOLS: ${countBad.slice(0, 4).join("; ")}`);

    /* 7 — v1.8.0 (M5): every JSON-LD block must parse.
       Structured data that fails to parse is worse than none — Google
       drops the whole block. Validate what we emit. */
    const jsonLdBad = [];
    for (const p of walk(out).filter((p) => p.endsWith(".html") && !isAllowedNoindex(p))) {
      const src = read(p);
      for (const m of src.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) {
        try {
          JSON.parse(m[1]);
        } catch (e) {
          jsonLdBad.push(`${relative(out, p)}: ${String(e).slice(0, 60)}`);
        }
      }
    }
    if (jsonLdBad.length === 0) ok("structured data: every JSON-LD block parses");
    else bad(`structured data: unparseable JSON-LD — ${jsonLdBad.slice(0, 4).join("; ")}`);
  } catch {
    bad("sitemap.xml: missing from ./out");
  }
}

/* 8 — v1.9.0 (Priority 4): CATEGORY-SPECIFIC count agreement, in both
   modes. Check 6 only catches bare global phrases ("Use 22 free online
   tools"); the M0 class of drift also lives in category copy — "Five
   image tools" on a six-tool category, "Eleven PDF tools" after the suite
   grows — and in the documentation (README, docs/*.md). This check derives
   every category's count from the catalogue and matches hand-written
   category counts (digits or words one–twenty) wherever they appear in the
   built HTML and in the repo's own documentation. */
try {
  const catalogue = read(join(root, "src/lib/tools.ts"));
  const catCount = { pdf: 0, image: 0, calc: 0, prod: 0 };
  for (const m of catalogue.matchAll(/^\s{4}id: "[a-z0-9-]+",[\s\S]*?category: "(pdf|image|calc|prod)",/gm)) {
    catCount[m[1]] += 1;
  }
  const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
  const num = (s) => (/\d/.test(s) ? Number(s) : WORDS[s.toLowerCase()]);
  /* "Six image tools", "3 free calculators", "eleven PDF tools" … */
  const CAT_PATTERNS = [
    { cat: "pdf", re: /(?<![\w&#])(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:(?:free|online)\s+)*(?:pdf|adobe\s+pdf)\s+tools?\b/gi },
    { cat: "image", re: /(?<![\w&#])(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:(?:free|online)\s+)*(?:image|photo)\s+tools?\b/gi },
    { cat: "calc", re: /(?<![\w&#])(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:(?:free|online)\s+)*calculators?\b/gi },
    { cat: "prod", re: /(?<![\w&#])(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:(?:free|online)\s+)*(?:productivity|business)\s+tools?\b/gi },
  ];
  const countBad = [];
  const htmlFiles = walk(out).filter((p) => p.endsWith(".html") && !isAllowedNoindex(p));
  const docFiles = [join(root, "README.md"), ...walk(join(root, "docs")).filter((p) => p.endsWith(".md"))];
  const scanText = (text, label) => {
    for (const { cat, re } of CAT_PATTERNS) {
      re.lastIndex = 0;
      for (const m of text.matchAll(re)) {
        const n = num(m[1]);
        if (n !== catCount[cat]) countBad.push(`${label}: "${m[0].trim()}" but the catalogue has ${catCount[cat]}`);
      }
    }
  };
  for (const p of htmlFiles) scanText(read(p), relative(out, p));
  for (const p of docFiles) scanText(read(p), relative(root, p));
  if (countBad.length === 0) {
    ok(`category counts: catalogue pdf=${catCount.pdf} image=${catCount.image} calc=${catCount.calc} prod=${catCount.prod} — no stale category count in ${htmlFiles.length} pages + ${docFiles.length} docs`);
  } else {
    bad(`category count drift: ${countBad.slice(0, 4).join("; ")} — update the copy or compute it from TOOLS`);
  }
} catch (e) {
  bad(`category counts: check failed to run — ${String(e).slice(0, 80)}`);
}

/* 9 — v1.9.1 (Correction B-G): camera policy guard. The V1.9.0 root cause
   of the dead QR camera was a generated `Permissions-Policy: camera=()`;
   the fix is `camera=(self)` in scripts/seo-mode.mjs. This guard (both
   modes, against the GENERATED ./out/_headers) fails the build if the
   blanket camera block ever returns or if the policy is broadened to
   third-party origins. */
try {
  const headers = read(headersPath);
  const policy = headers.match(/Permissions-Policy:\s*(.+)/)?.[1] ?? "";
  /* the camera directive must appear exactly once, granted to (self) and
     nobody else — anything else ((), *, or a third-party allowlist) fails */
  const cameraDirectives = policy.match(/camera=\([^)]*\)/g) ?? [];
  const okPolicy =
    cameraDirectives.length === 1 && cameraDirectives[0] === "camera=(self)";
  if (okPolicy) {
    ok("camera policy: camera=(self) — own origin only, no blanket deny");
  } else {
    bad(`camera policy: expected exactly camera=(self) in "./out/_headers", found "${policy.trim()}"`);
  }
} catch (e) {
  bad(`camera policy: check failed to run — ${String(e).slice(0, 80)}`);
}

/* v1.9.2 — checks 10–13 (completion instructions §11/§12.3/§14/§16):
   metadata validation, sitemap integrity, broken internal links, and
   canonical↔sitemap agreement. `--report` additionally prints the
   page-by-page metadata table the instructions ask for. */

const REPORT = process.argv.includes("--report");
const contentPages = walk(out).filter((p) => p.endsWith(".html") && !isAllowedNoindex(p));
const pathToOutFile = (path) => {
  /* "/pdf-tools" → out/pdf-tools.html | out/pdf-tools/index.html; "" → out/index.html */
  if (path === "" || path === "/") return join(out, "index.html");
  const clean = path.replace(/^\/+|\/+$/g, "");
  const a = join(out, `${clean}.html`);
  if (statSync(a, { throwIfNoEntry: false })?.isFile?.()) return a;
  const b = join(out, clean, "index.html");
  if (statSync(b, { throwIfNoEntry: false })?.isFile?.()) return b;
  const c = join(out, clean);
  if (statSync(c, { throwIfNoEntry: false })?.isFile?.()) return c;
  return null;
};

/* Convert an emitted HTML file back to its public route. This is used to
   ensure a page cannot borrow another page's canonical URL. */
const routeForHtml = (file) => routeFromHtmlPath(relative(out, file));

/* 10 — metadata: every content page carries a unique, sane title and
   description, exactly one canonical on the production host, OG data and
   a document language. Runs in both modes (preview and production emit
   the same metadata layer). */
{
  const seenTitles = new Map();
  const seenDescs = new Map();
  const metaBad = [];
  for (const p of contentPages) {
    const html = read(p);
    const rel = relative(out, p);
    const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
    const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
    const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((mm) => mm[1]);
    const ogTitle = /<meta property="og:title" content="[^"]+"/.test(html);
    const ogDesc = /<meta property="og:description" content="[^"]+"/.test(html);
    const lang = (html.match(/<html[^>]*\slang="([^"]*)"/) || [])[1];
    const issues = [];
    if (!title || !title.trim()) issues.push("missing title");
    else if (title.trim().length > 160) issues.push(`overlong title (${title.trim().length} chars)`);
    if (!desc || !desc.trim()) issues.push("missing description");
    else if (desc.trim().length > 320) issues.push(`overlong description (${desc.trim().length} chars)`);
    if (canonicals.length !== 1) issues.push(`canonical count ${canonicals.length}`);
    else {
      const expectedRoute = routeForHtml(p);
      if (!expectedRoute) issues.push("cannot derive expected route from emitted HTML path");
      else if (!canonicalMatchesPage(canonicals[0], SITE_URL, expectedRoute)) {
        issues.push(`canonical does not match this page (expected ${expectedRoute}, got ${canonicals[0]})`);
      }
    }
    if (!ogTitle) issues.push("missing og:title");
    if (!ogDesc) issues.push("missing og:description");
    if (!lang) issues.push("missing html lang");
    if (title && title.trim()) {
      const key = title.trim();
      if (seenTitles.has(key)) issues.push(`duplicate title (also ${seenTitles.get(key)})`);
      else seenTitles.set(key, rel);
    }
    if (desc && desc.trim()) {
      const key = desc.trim();
      if (seenDescs.has(key)) issues.push(`duplicate description (also ${seenDescs.get(key)})`);
      else seenDescs.set(key, rel);
    }
    if (issues.length) metaBad.push(`${rel}: ${issues.join("; ")}`);
    if (REPORT) {
      console.log(
        `    ${rel.padEnd(40)} title=${String(title ? title.trim().length : 0).padStart(3)} desc=${String(desc ? desc.trim().length : 0).padStart(3)} canonical=${canonicals[0] ? canonicals[0].replace(SITE_URL, "") || "/" : "MISSING"}${issues.length ? `  ISSUES: ${issues.join("; ")}` : ""}`,
      );
    }
  }
  if (REPORT) console.log("    (end of metadata report)\n");
  if (metaBad.length === 0) ok(`metadata: ${contentPages.length} content pages — unique titles/descriptions, one canonical each, OG + lang present`);
  else bad(`metadata problems on ${metaBad.length} page(s) — first: ${metaBad.slice(0, 4).join(" | ")}`);
}

/* 11+13 — sitemap integrity and canonical↔sitemap agreement (both modes).
   The sitemap is emitted in preview as well as production, so its route
   integrity is checked in both. The validator must not silently pass when
   a tool route is missing, a URL has no emitted page, or a page borrows a
   different page's canonical URL. */
{
  try {
    const xml = read(sitemapPath);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((mm) => mm[1]);
    const dup = locs.filter((u, i) => locs.indexOf(u) !== i);
    if (locs.length === 0) bad("sitemap integrity: sitemap contains no <loc> entries");
    else if (dup.length === 0) ok(`sitemap integrity: no duplicate URLs among ${locs.length}`);
    else bad(`sitemap integrity: ${dup.length} duplicate URL(s): ${dup.slice(0, 3).join(", ")}`);

    const invalidUrls = [];
    const routeForSitemapUrl = (value) => sitemapRoute(value, SITE_URL);
    const phantom = [];
    for (const u of locs) {
      const route = routeForSitemapUrl(u);
      if (route === null) invalidUrls.push(u);
      else if (!pathToOutFile(route)) phantom.push(u);
    }
    if (invalidUrls.length === 0) ok("sitemap integrity: all URLs use the exact canonical origin and contain no query or fragment");
    else bad(`sitemap integrity: invalid sitemap URL(s): ${invalidUrls.slice(0, 4).join(", ")}`);
    if (phantom.length === 0) ok(`sitemap integrity: every sitemap URL resolves to an emitted page (${locs.length} checked)`);
    else bad(`sitemap integrity: ${phantom.length} sitemap URL(s) with NO emitted page (phantom routes): ${phantom.slice(0, 3).join(", ")}`);

    const noindexListed = locs
      .map((u) => (u === SITE_URL ? "" : u.slice(SITE_URL.length).replace(/\/$/, "")))
      .filter((path) => {
        const f = pathToOutFile(path);
        return f && isAllowedNoindex(f);
      });
    if (noindexListed.length === 0) ok("sitemap integrity: no noindex page (pk/404) listed in the sitemap");
    else bad(`sitemap integrity: noindex pages listed in sitemap: ${noindexListed.join(", ")}`);

    /* 13 — every content page's canonical must be in the sitemap */
    const locSet = new Set(locs.map(routeForSitemapUrl).filter((route) => route !== null));
    const notListed = [];
    const wrongPage = [];
    for (const p of contentPages) {
      const html = read(p);
      const canonical = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1];
      const expectedRoute = routeForHtml(p);
      if (!canonical || !expectedRoute) continue;
      const canonicalRoute = routeForSitemapUrl(canonical);
      if (canonicalRoute !== normalizeRoutePath(expectedRoute)) {
        wrongPage.push(`${relative(out, p)} expected ${expectedRoute}, got ${canonical}`);
      }
      if (!locSet.has(canonicalRoute)) notListed.push(`${relative(out, p)} → ${canonical}`);
    }
    if (wrongPage.length === 0) ok(`canonical ownership: every content page points to its own route (${contentPages.length} checked)`);
    else bad(`canonical ownership: ${wrongPage.length} page(s) point to a different/invalid canonical — ${wrongPage.slice(0, 4).join("; ")}`);
    if (notListed.length === 0) ok(`canonical agreement: all ${contentPages.length} content-page canonicals are in the sitemap`);
    else bad(`canonical agreement: ${notListed.length} canonical(s) missing from the sitemap — ${notListed.slice(0, 3).join("; ")}`);
  } catch {
    bad("sitemap integrity: sitemap.xml missing from ./out");
  }
}

/* 12 — broken internal links. Inspect single- and double-quoted root
   hrefs, resolve their emitted page/asset, and validate page fragments too. */
{
  const ASSET_RE = /\.(png|jpe?g|webp|gif|svg|ico|woff2?|ttf|css|js|mjs|json|txt|xml|webmanifest)$/i;
  const broken = [];
  for (const p of contentPages) {
    const html = read(p);
    const rel = relative(out, p);
    for (const m of html.matchAll(/\bhref\s*=\s*(["'])(\/[^"']*|#[^"']*)\1/gi)) {
      const raw = m[2];
      if (/^\/\//.test(raw)) continue; /* protocol-relative = external */
      const isFragmentOnly = raw.startsWith("#");
      const [pathAndQuery, fragment = ""] = isFragmentOnly ? ["", raw.slice(1)] : raw.split("#", 2);
      const clean = pathAndQuery.split("?")[0] || "/";
      const target = isFragmentOnly ? p : pathToOutFile(clean);
      if (!target) {
        broken.push(`${rel} → ${raw}`);
        continue;
      }
      if (ASSET_RE.test(clean) === false && /\.[a-z0-9]+$/i.test(clean)) {
        /* some other extension we do not emit — treat it as broken too */
        broken.push(`${rel} → ${raw}`);
        continue;
      }
      if (fragment && !isApplicationStateFragment(fragment) && !ASSET_RE.test(clean)) {
        let decoded;
        try {
          decoded = decodeURIComponent(fragment);
        } catch {
          broken.push(`${rel} → ${raw} (invalid encoded fragment)`);
          continue;
        }
        const targetHtml = read(target);
        const markers = [
          `id="${decoded}"`, `id='${decoded}'`,
          `name="${decoded}"`, `name='${decoded}'`,
        ];
        if (!markers.some((marker) => targetHtml.includes(marker))) {
          broken.push(`${rel} → ${raw} (missing target fragment)`);
        }
      }
    }
  }
  if (broken.length === 0) ok(`internal links: single/double-quoted root hrefs and page fragments resolve across ${contentPages.length} pages`);
  else bad(`internal links: ${broken.length} broken href(s) — first: ${broken.slice(0, 5).join(" | ")}`);
}

console.log(
  failures.length === 0
    ? `seo-preflight: PASS (${mode})`
    : `seo-preflight: FAIL (${failures.length} problem${failures.length > 1 ? "s" : ""}) — fix before shipping`,
);
process.exit(failures.length === 0 ? 0 : 1);

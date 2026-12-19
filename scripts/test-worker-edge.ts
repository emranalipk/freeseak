/* Edge-worker integration tests — run with: bun scripts/test-worker-edge.ts
   AFTER a production build (reads ./out). Exercises the REAL edgeGuard.fetch
   from src/worker.ts with a mocked ASSETS binding that serves files from
   ./out the way real Workers assets do (extensionless paths resolve to
   their .html file). The country is injected via the CF-IPCountry header,
   exactly what Cloudflare sets on every real request.

   v1.9.1 (Correction D) — the suite now validates the corrected
   architecture end to end:
     A. canonical hostname handling — www.freeseak.com 301s to the apex on
        EVERY route (including / and /index.html), preserving path + query;
        no www request may enter the country-aware homepage branch;
     B. staging/non-canonical hosts — no variant selection at all (?home=
        and CF-IPCountry: PK cannot reach it), X-Robots-Tag: noindex,
        nofollow always, optional REDIRECT_STAGING 301 preserving path +
        query (a runtime check — staging stays protected even if the build
        was generated in production mode);
     C. canonical production homepage — Pakistan/global/missing/Tor
        selection, human overrides and cookies, private cache header, HEAD,
        /pk worldwide, untouched tool routes;
     D. crawler integration — Googlebot/Bingbot get the global homepage
        even with Pakistan cookies or URL overrides (worker-level);
     E. failure fallbacks — a pk-asset failure on canonical falls back to
        the global homepage WITH the private cache header; a total asset
        failure never silently removes the noindex protection on a staging
        host (the v1.9.0 suite's "staging host homepage: variant still
        selectable" test validated the OLD wrong order and was removed).

   These tests are deterministic and independent of live Cloudflare
   infrastructure. */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
// @ts-ignore — the worker is plain TS, bun runs it directly
import edgeGuard from "../src/worker";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "out");

let failures = 0;
let passed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    passed++;
    console.log(`  ok  ${label}`);
  } else {
    failures++;
    console.error(`  FAIL  ${label}\n        got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
  }
}

/* ---- the mocked ASSETS binding ---------------------------------------------
   Serves ./out like real Workers assets: resolves extensionless paths to
   their .html file first ("out/pk" is a directory of RSC payloads — the
   page file is pk.html). `failFor` simulates asset failures by path. */
function makeEnv(opts: { failFor?: Set<string>; redirectStaging?: string } = {}) {
  const calls: string[] = [];
  const ASSETS = {
    fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      let p = decodeURIComponent(url.pathname);
      if (p.endsWith("/")) p += "index.html";
      if (!/\.\w+$/.test(p)) {
        const html = join(out, p + ".html");
        if (existsSync(html)) p = p + ".html";
      }
      calls.push(p);
      if (opts.failFor?.has(p)) return Promise.reject(new Error("mock asset failure"));
      const file = join(out, p);
      if (!existsSync(file)) return Promise.resolve(new Response("asset not found: " + p, { status: 404 }));
      return Promise.resolve(
        new Response(readFileSync(file), {
          headers: { "content-type": p.endsWith(".html") ? "text/html" : "application/octet-stream" },
        }),
      );
    },
  };
  const env: Record<string, unknown> = { ASSETS };
  if (opts.redirectStaging !== undefined) env.REDIRECT_STAGING = opts.redirectStaging;
  return { env: env as unknown as { ASSETS: { fetch: (_r: Request) => Promise<Response> }; REDIRECT_STAGING?: string }, calls };
}

function req(host: string, path: string, opts: { method?: string; country?: string; ua?: string; cookie?: string; scheme?: string } = {}) {
  const headers = new Headers();
  if (opts.country) headers.set("CF-IPCountry", opts.country);
  if (opts.ua) headers.set("User-Agent", opts.ua);
  if (opts.cookie) headers.set("Cookie", opts.cookie);
  return new Request(`${opts.scheme ?? "https"}://${host}${path}`, { method: opts.method ?? "GET", headers });
}

const PROD = "freeseak.com";
const WWW = "www.freeseak.com";
const STAGING = "freeseak.emranali3813.workers.dev";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const BINGBOT = "bingbot (+https://www.bing.com/bingbot.htm)";

const globalText = readFileSync(join(out, "index.html"), "utf8");
const pkText = existsSync(join(out, "pk.html")) ? readFileSync(join(out, "pk.html"), "utf8") : "";

/* ==================== A. canonical hostname handling ======================= */
console.log("A. canonical hostname (www → apex 301, every route)");
{
  const { env } = makeEnv();
  const res = await edgeGuard.fetch(req(WWW, "/", { ua: UA }), env);
  check("www / → 301", res.status, 301);
  check("www / → Location exactly https://freeseak.com/", res.headers.get("Location"), "https://freeseak.com/");
  check("www response is a redirect, not a page", res.headers.get("X-Robots-Tag"), null);

  const resQ = await edgeGuard.fetch(req(WWW, "/?home=pk", { country: "PK", ua: UA }), env);
  check("www /?home=pk → 301", resQ.status, 301);
  check("www /?home=pk → query preserved", resQ.headers.get("Location"), "https://freeseak.com/?home=pk");

  const resIdx = await edgeGuard.fetch(req(WWW, "/index.html", { country: "PK", ua: UA }), env);
  check("www /index.html → 301 to apex", resIdx.status, 301);
  check("www /index.html → path preserved", resIdx.headers.get("Location"), "https://freeseak.com/index.html");

  const resTools = await edgeGuard.fetch(req(WWW, "/tools", { ua: UA }), env);
  check("www /tools → 301", resTools.status, 301);
  check("www /tools → path preserved", resTools.headers.get("Location"), "https://freeseak.com/tools");
}

/* ==================== A2. the plain-text scheme closes (v1.16.09) ==========
   Google had indexed http:// copies of several pages. The canonical
   hostname arriving over http:// must 301 to the same path on the
   canonical https origin — one hop, path + query preserved — and never
   serve the page. http://www goes to the apex https URL in ONE hop. */
console.log("A2. http:// → https:// 301 (canonical + www hosts, every audited route)");
{
  const { env } = makeEnv();
  for (const path of ["/", "/guides", "/punjab-registry-costs", "/tools/punjab-registry-estimator", "/tools/organize-pdf-pages", "/tools/merge-pdf"]) {
    const res = await edgeGuard.fetch(req(PROD, path, { ua: UA, scheme: "http" }), env);
    check(`http://freeseak.com${path} → 301`, res.status, 301);
    check(`http://freeseak.com${path} → one hop to https, path preserved`, res.headers.get("Location"), `https://freeseak.com${path}`);
  }
  const resQuery = await edgeGuard.fetch(req(PROD, "/tools/compress-image?kb=50", { ua: UA, scheme: "http" }), env);
  check("http with query → 301", resQuery.status, 301);
  check("http with query → query preserved", resQuery.headers.get("Location"), "https://freeseak.com/tools/compress-image?kb=50");
  const resWwwHttp = await edgeGuard.fetch(req(WWW, "/punjab-registry-costs", { ua: UA, scheme: "http" }), env);
  check("http://www → 301", resWwwHttp.status, 301);
  check("http://www → one hop straight to https apex, path preserved", resWwwHttp.headers.get("Location"), "https://freeseak.com/punjab-registry-costs");
  const resHead = await edgeGuard.fetch(req(PROD, "/guides", { method: "HEAD", scheme: "http" }), env);
  check("http HEAD request redirects too (no body served)", resHead.status, 301);
  /* no redirect loop: the https:// location must be https */
  const resHttps = await edgeGuard.fetch(req(PROD, "/punjab-registry-costs", { ua: UA }), env);
  check("https canonical request is NOT redirected (loop impossible)", resHttps.status, 200);
  const resHomeHttp = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA, scheme: "http" }), env);
  check("http homepage with PK country redirects before any variant selection", resHomeHttp.status, 301);
  check("http homepage redirect → canonical https origin", resHomeHttp.headers.get("Location"), "https://freeseak.com/");
}

/* ==================== B. staging / non-canonical hosts ===================== */
console.log("B. staging and non-canonical hosts (no variant selection, always noindex)");
{
  const { env } = makeEnv();
  const res = await edgeGuard.fetch(req(STAGING, "/", { country: "PK", ua: UA }), env);
  check("staging / → asset response", res.status, 200);
  check("staging / → noindex, nofollow", res.headers.get("X-Robots-Tag"), "noindex, nofollow");
  check("staging / → GLOBAL homepage content, not the Pakistan variant", (await res.text()) === globalText, true);

  const resQ = await edgeGuard.fetch(req(STAGING, "/?home=pk", { ua: UA }), env);
  check("staging /?home=pk → no variant bypass", resQ.status, 200);
  check("staging /?home=pk → still noindexed", resQ.headers.get("X-Robots-Tag"), "noindex, nofollow");
  check("staging /?home=pk → global content", (await resQ.text()) === globalText, true);

  const resPk = await edgeGuard.fetch(req(STAGING, "/?home=pk&x=1", { country: "PK", ua: UA, cookie: "fs_home=pk" }), env);
  check("staging: override + cookie + PK country together → still global", (await resPk.text()) === globalText, true);
  check("staging: combined request still noindexed", resPk.headers.get("X-Robots-Tag"), "noindex, nofollow");

  const resT = await edgeGuard.fetch(req(STAGING, "/tools", { ua: UA }), env);
  check("staging /tools → noindexed", resT.headers.get("X-Robots-Tag"), "noindex, nofollow");

  const resOther = await edgeGuard.fetch(req("freeseak.preview.example.com", "/", { country: "PK", ua: UA }), env);
  check("another non-canonical host → noindex", resOther.headers.get("X-Robots-Tag"), "noindex, nofollow");
  check("another non-canonical host → global content", (await resOther.text()) === globalText, true);
}
{
  /* REDIRECT_STAGING=yes — the runtime launch-day redirect; note the env
     serves a PRODUCTION build's output, proving staging protection does
     not depend on the build's SEO mode */
  const { env } = makeEnv({ redirectStaging: "yes" });
  const resT = await edgeGuard.fetch(req(STAGING, "/tools?x=1", { ua: UA }), env);
  check("staging redirect on → 301", resT.status, 301);
  check("staging redirect → path and query preserved", resT.headers.get("Location"), "https://freeseak.com/tools?x=1");
  const resH = await edgeGuard.fetch(req(STAGING, "/?home=pk", { ua: UA }), env);
  check("staging redirect on → homepage 301s with query", resH.status, 301);
  check("staging redirect → location", resH.headers.get("Location"), "https://freeseak.com/?home=pk");
  const resOther = await edgeGuard.fetch(req("freeseak.preview.example.com", "/tools", { ua: UA }), env);
  check("non-workers.dev host is NOT staged-redirected", resOther.status, 200);
  check("non-workers.dev host still noindexed", resOther.headers.get("X-Robots-Tag"), "noindex, nofollow");
}

/* ==================== C. canonical production homepage ===================== */
console.log("C. canonical production homepage selection");
{
  const { env } = makeEnv();
  const resPk = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA }), env);
  check("PK visitor: 200", resPk.status, 200);
  check("PK visitor: PK variant content", (await resPk.text()) === pkText, true);
  check("PK visitor: no redirect", resPk.headers.get("Location"), null);

  const resPkBody = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA }), env);
  check("PK visitor: cache-control private", resPkBody.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

  const resIdx = await edgeGuard.fetch(req(PROD, "/index.html", { country: "PK", ua: UA }), env);
  check("/index.html on canonical also runs variant selection", (await resIdx.text()) === pkText, true);
  check("/index.html variant also cache-isolated", resIdx.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

  const resUs = await edgeGuard.fetch(req(PROD, "/", { country: "US", ua: UA }), env);
  check("US visitor: global homepage", (await resUs.text()) === globalText, true);
  check("US visitor: cache-control private too", resUs.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

  const resNoCountry = await edgeGuard.fetch(req(PROD, "/", { ua: UA }), env);
  check("missing CF-IPCountry: global (fail-safe)", (await resNoCountry.text()) === globalText, true);
  const resTor = await edgeGuard.fetch(req(PROD, "/", { country: "T1", ua: UA }), env);
  check("Tor exit (T1): global", (await resTor.text()) === globalText, true);
  const resXX = await edgeGuard.fetch(req(PROD, "/", { country: "XX", ua: UA }), env);
  check("unknown country (XX): global", (await resXX.text()) === globalText, true);

  const resOverride = await edgeGuard.fetch(req(PROD, "/?home=global", { country: "PK", ua: UA }), env);
  check("human ?home=global on a PK visitor: global", (await resOverride.text()) === globalText, true);
  const resOverridePk = await edgeGuard.fetch(req(PROD, "/?home=pk", { country: "US", ua: UA }), env);
  check("human ?home=pk on a US visitor: PK variant", (await resOverridePk.text()) === pkText, true);

  const resCookie = await edgeGuard.fetch(req(PROD, "/", { country: "US", ua: UA, cookie: "fs_home=pk" }), env);
  check("human cookie fs_home=pk on a US visitor: PK variant", (await resCookie.text()) === pkText, true);
  const resCookieGlobal = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA, cookie: "fs_home=global" }), env);
  check("human cookie fs_home=global on a PK visitor: global", (await resCookieGlobal.text()) === globalText, true);

  const resHead = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA, method: "HEAD" }), env);
  check("HEAD / on a PK visitor: 200", resHead.status, 200);
  check("HEAD /: cache header present too", resHead.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

  const resPkDirect = await edgeGuard.fetch(req(PROD, "/pk", { country: "US", ua: UA }), env);
  check("direct /pk visit: served (worldwide access)", resPkDirect.status, 200);
  check("direct /pk visit: NOT given the / cache header", resPkDirect.headers.get("Cache-Control"), null);

  const resTool = await edgeGuard.fetch(req(PROD, "/tools/edit-pdf", { country: "PK", ua: UA }), env);
  check("tool route: passes through untouched", resTool.status, 200);
  check("tool route: no cache-control override", resTool.headers.get("Cache-Control"), null);
  const resCalc = await edgeGuard.fetch(req(PROD, "/calculators", { country: "PK", ua: UA }), env);
  check("category route: untouched", resCalc.status, 200);
  const resEstimator = await edgeGuard.fetch(req(PROD, "/tools/punjab-registry-estimator", { country: "US", ua: UA }), env);
  check("Registry Estimator route: untouched (worldwide)", resEstimator.status, 200);
}

/* ==================== D. crawler integration ================================ */
console.log("D. crawler requests get the global homepage (worker level)");
{
  const { env } = makeEnv();
  const g1 = await edgeGuard.fetch(req(PROD, "/?home=pk", { country: "PK", ua: GOOGLEBOT }), env);
  check("Googlebot with ?home=pk → global", (await g1.text()) === globalText, true);
  const g2 = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: GOOGLEBOT, cookie: "fs_home=pk" }), env);
  check("Googlebot with fs_home=pk → global", (await g2.text()) === globalText, true);
  const b1 = await edgeGuard.fetch(req(PROD, "/?home=pk", { country: "PK", ua: BINGBOT, cookie: "fs_home=pk" }), env);
  check("Bingbot with PK country AND Pakistan cookie AND override → global", (await b1.text()) === globalText, true);
  check("crawler responses still cache-isolated", g1.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");
}

/* ==================== E. failure fallbacks =================================== */
console.log("E. asset failures never bypass the guarantees");
{
  /* pk asset broken → canonical PK visitor still gets a usable homepage */
  const { env } = makeEnv({ failFor: new Set(["/pk.html"]) });
  const res = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA }), env);
  check("pk asset failure → global homepage served", res.status, 200);
  check("pk asset failure → fallback content is the global page", (await res.text()) === globalText, true);
  check("pk asset failure → fallback retains the private cache header", res.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

  /* staging asset failure → the noindex protection is re-applied */
  const { env: envS } = makeEnv({ failFor: new Set(["/index.html"]) });
  const resS = await edgeGuard.fetch(req(STAGING, "/", { country: "PK", ua: UA }), envS);
  check("staging total asset failure → 503, not silent success", resS.status, 503);
  check("staging failure response keeps noindex", resS.headers.get("X-Robots-Tag"), "noindex, nofollow");
  check("staging failure response never contains PK content", (await resS.text()).includes("Featured for Pakistan"), false);

  /* canonical TOTAL homepage failure (both variants broken) → 503 (never a
     half-served page); with only index.html broken, the PK variant serves
     instead — covered by the pk-failure fallback test above */
  const { env: envC } = makeEnv({ failFor: new Set(["/index.html", "/pk.html"]) });
  const resC = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA }), envC);
  check("canonical total homepage failure → 503", resC.status, 503);
  check("canonical failure → no-store", resC.headers.get("Cache-Control"), "no-store");
  check("canonical failure → noindexed", resC.headers.get("X-Robots-Tag"), "noindex, nofollow");
  const resGlobalOnly = await edgeGuard.fetch(req(PROD, "/", { country: "US", ua: UA }), envC);
  check("US visitor with both assets broken → 503 too", resGlobalOnly.status, 503);

  /* a non-homepage canonical route failing → plain failure, no variant */
  const { env: envT } = makeEnv({ failFor: new Set(["/tools/edit-pdf.html"]) });
  const resT = await edgeGuard.fetch(req(PROD, "/tools/edit-pdf", { country: "PK", ua: UA }), envT);
  check("canonical tool-route failure → 503", resT.status, 503);
}

/* ---- the real build output exists -------------------------------------------- */
check("out/index.html exists (run the build first)", existsSync(join(out, "index.html")), true);
check("out/pk.html exists", existsSync(join(out, "pk.html")), true);

console.log(
  failures === 0
    ? `\ntest-worker-edge: PASS (${passed} checks)`
    : `\ntest-worker-edge: FAIL (${failures} failure${failures > 1 ? "s" : ""} of ${passed + failures})`,
);
process.exit(failures === 0 ? 0 : 1);

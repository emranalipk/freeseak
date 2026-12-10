/* Edge-worker integration tests — run with: bun scripts/test-worker-edge.ts
   AFTER a build (reads ./out). Exercises the REAL edgeGuard.fetch from
   src/worker.ts with a mocked ASSETS binding that serves files from ./out,
   so the homepage variant selection, its cache headers, the host guard and
   the canonical redirect are all verified against the actual built pages.
   (The country itself is injected via the CF-IPCountry header, exactly what
   Cloudflare sets on every real request.) */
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

/* ---- the mocked ASSETS binding: serves ./out like the real one ------------
   (real Workers assets resolve extensionless paths to their .html file —
   "/pk" serves pk.html — and the mock mirrors that) */
const ASSETS = {
  fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    let p = decodeURIComponent(url.pathname);
    if (p.endsWith("/")) p += "index.html";
    /* extensionless paths resolve to their .html file FIRST (out/pk is a
       directory of RSC payloads — the page file is pk.html) */
    if (!/\.\w+$/.test(p)) {
      const html = join(out, p + ".html");
      if (existsSync(html)) p = p + ".html";
    }
    const file = join(out, p);
    if (!existsSync(file)) return Promise.resolve(new Response("asset not found: " + p, { status: 404 }));
    return Promise.resolve(
      new Response(readFileSync(file), {
        headers: { "content-type": p.endsWith(".html") ? "text/html" : "application/octet-stream" },
      }),
    );
  },
};

function req(host: string, path: string, opts: { method?: string; country?: string; ua?: string; cookie?: string } = {}) {
  const headers = new Headers();
  if (opts.country) headers.set("CF-IPCountry", opts.country);
  if (opts.ua) headers.set("User-Agent", opts.ua);
  if (opts.cookie) headers.set("Cookie", opts.cookie);
  return new Request(`https://${host}${path}`, { method: opts.method ?? "GET", headers });
}

const PROD = "freeseak.com";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";

/* ---- homepage variant selection at "/" ------------------------------------ */
const resPk = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA }), { ASSETS });
check("PK visitor: status 200", resPk.status, 200);
check("PK visitor: body is the PK variant", (await resPk.text()).includes("Featured for Pakistan"), true);
check("PK visitor: no redirect happened", resPk.headers.get("Location"), null);
const resPkBody = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA }), { ASSETS });
const pkText = await resPkBody.text();
const globalText = readFileSync(join(out, "index.html"), "utf8");
const pkTextOnDisk = readFileSync(join(out, "pk.html"), "utf8");
check("PK visitor: served /pk content (not the global homepage)", pkText === pkTextOnDisk && pkText !== globalText, true);
check("PK visitor: cache-control private", resPkBody.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

const resUs = await edgeGuard.fetch(req(PROD, "/", { country: "US", ua: UA }), { ASSETS });
check("US visitor: served the global homepage", (await resUs.text()) === globalText, true);
check("US visitor: cache-control private too", resUs.headers.get("Cache-Control"), "private, max-age=0, must-revalidate");

const resNoCountry = await edgeGuard.fetch(req(PROD, "/", { ua: UA }), { ASSETS });
check("missing CF-IPCountry: global homepage (fail-safe)", (await resNoCountry.text()) === globalText, true);
const resTor = await edgeGuard.fetch(req(PROD, "/", { country: "T1", ua: UA }), { ASSETS });
check("Tor exit (T1): global homepage", (await resTor.text()) === globalText, true);

const resBot = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }), { ASSETS });
check("Googlebot from a PK range: global homepage", (await resBot.text()) === globalText, true);

const resCookie = await edgeGuard.fetch(req(PROD, "/", { country: "US", ua: UA, cookie: "fs_home=pk" }), { ASSETS });
check("saved cookie fs_home=pk on a US visitor: PK variant", (await resCookie.text()) === pkTextOnDisk, true);

const resCookieGlobal = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA, cookie: "fs_home=global" }), { ASSETS });
check("saved cookie fs_home=global on a PK visitor: global variant", (await resCookieGlobal.text()) === globalText, true);

const resOverride = await edgeGuard.fetch(req(PROD, "/?home=global", { country: "PK", ua: UA }), { ASSETS });
check("?home=global override on a PK visitor: global variant", (await resOverride.text()) === globalText, true);
const resOverridePk = await edgeGuard.fetch(req(PROD, "/?home=pk", { country: "US", ua: UA }), { ASSETS });
check("?home=pk override on a US visitor: PK variant", (await resOverridePk.text()) === pkTextOnDisk, true);

const resHead = await edgeGuard.fetch(req(PROD, "/", { country: "PK", ua: UA, method: "HEAD" }), { ASSETS });
check("HEAD / on a PK visitor: 200", resHead.status, 200);

/* ---- direct /pk visits and other routes stay untouched -------------------- */
const resPkDirect = await edgeGuard.fetch(req(PROD, "/pk", { country: "US", ua: UA }), { ASSETS });
check("direct /pk visit: served (worldwide access)", resPkDirect.status, 200);
check("direct /pk visit: NOT given the / cache header", resPkDirect.headers.get("Cache-Control"), null);

const resTool = await edgeGuard.fetch(req(PROD, "/tools/edit-pdf", { country: "PK", ua: UA }), { ASSETS });
check("tool route: passes through untouched", resTool.status, 200);
check("tool route: no cache-control override", resTool.headers.get("Cache-Control"), null);

/* ---- host guard + canonical redirect (unchanged behaviour) ----------------- */
const resWww = await edgeGuard.fetch(req("www.freeseak.com", "/tools", { ua: UA }), { ASSETS });
check("www → apex 301", resWww.status, 301);
check("www → apex location", resWww.headers.get("Location"), "https://freeseak.com/tools");

const resStaging = await edgeGuard.fetch(req("freeseak.emranali3813.workers.dev", "/tools", { ua: UA }), { ASSETS });
check("staging host: asset served", resStaging.status, 200);
check("staging host: noindexed at the edge", resStaging.headers.get("X-Robots-Tag"), "noindex, nofollow");

const resStagingHome = await edgeGuard.fetch(req("freeseak.emranali3813.workers.dev", "/", { country: "PK", ua: UA }), { ASSETS });
check("staging host homepage: variant still selectable (testable in preview)", (await resStagingHome.text()) === pkTextOnDisk, true);

/* ---- the real build output exists ------------------------------------------ */
check("out/index.html exists (run the build first)", existsSync(join(out, "index.html")), true);
check("out/pk.html exists", existsSync(join(out, "pk.html")), true);

console.log(
  failures === 0
    ? `\ntest-worker-edge: PASS (${passed} checks)`
    : `\ntest-worker-edge: FAIL (${failures} failure${failures > 1 ? "s" : ""} of ${passed + failures})`,
);
process.exit(failures === 0 ? 0 : 1);

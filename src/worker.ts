/**
 * v1.0.3 — the edge guard: a tiny Worker that runs in front of the static
 * assets (wrangler.json `main` + `run_worker_first`).
 *
 * HOST DETECTION IS THE SAFETY NET, not the primary control (SEO brief,
 * Task 1): the build-time SITE_MODE (scripts/seo-mode.mjs, layout meta)
 * is the primary control. This Worker enforces the same rule at runtime
 * so that a mis-set environment variable can never expose staging to
 * search engines — fail-safe, not fail-open.
 *
 * Behaviour:
 *   - v1.9.0 (Priority 8) COUNTRY-AWARE HOMEPAGE: for GET/HEAD requests to
 *     "/" this worker picks which homepage HTML to serve — the global page
 *     or the Pakistan variant (built at /pk — pk.html) — using
 *     pickHomeVariant() from src/lib/home-variant.ts: an explicit ?home=
 *     override first, then the visitor's saved fs_home cookie, then
 *     crawler bots (always global), then the CF-IPCountry of the
 *     connection, defaulting to global. The URL stays "/" — no redirect,
 *     no duplicated canonical. The response is marked `private,
 *     max-age=0, must-revalidate` so no shared cache can ever hold one
 *     country's homepage under the "/" key and leak it to another country.
 *     Only the two homepage HTML responses are affected — JS, CSS, images
 *     and every other route keep their normal caching.
 *   - any host that is not freeseak.com (workers.dev, previews, localhost,
 *     unattached domains): the response gets `X-Robots-Tag: noindex, nofollow`
 *     injected at the edge, whatever the build mode says.
 *   - www.freeseak.com → 301 https://freeseak.com (canonical host, Rule 3).
 *   - REDIRECT_STAGING=yes (set on launch day, docs/LAUNCH_CHECKLIST.md
 *     step 5): *.workers.dev → 301 the same path on freeseak.com. OFF by
 *     default — the code path exists and is tested (scripts/test-seo-edge.mjs
 *     evidence in the handoff) but stays disabled until the domain resolves.
 *
 * The domain comes from src/lib/site.ts — the single source (Rule 3).
 */
import { SITE_URL } from "./lib/site";
import { pickHomeVariant, type HomeVariant } from "./lib/home-variant";

type AssetsFetcher = { fetch: (_request: Request) => Promise<Response> };

interface Env {
  ASSETS: AssetsFetcher;
  /** launch day only: "yes" turns the workers.dev → freeseak.com 301 on */
  REDIRECT_STAGING?: string;
}

const PROD_HOST = new URL(SITE_URL).hostname; // freeseak.com

/** the two addresses the homepage asset answers on */
function isHomepagePath(pathname: string): boolean {
  return pathname === "/" || pathname === "/index.html";
}

/**
 * Serve one homepage variant for the "/" address. For "pk" the worker
 * fetches the /pk asset (out/pk.html); the visitor's URL stays "/" (no
 * redirect, no second hop). Both variants go out with a private cache
 * header — see the comment inside.
 */
async function serveHomepage(
  request: Request,
  env: Env,
  variant: HomeVariant,
): Promise<Response> {
  const origin = new URL(request.url).origin;
  const target = variant === "pk" ? new URL("/pk", origin) : new URL("/", origin);
  const asset = await env.ASSETS.fetch(
    new Request(target, { method: request.method, headers: request.headers }),
  );
  /* Cache isolation (Priority 8-D): the homepage served at "/" is an
     edge DECISION (connection country + saved preference). If a shared
     cache stored one variant under "/", a visitor from any other country
     could receive it — so both variants are marked private: browsers may
     revalidate (etag), shared caches may not store. */
  const res = new Response(asset.body, asset);
  res.headers.set("Cache-Control", "private, max-age=0, must-revalidate");
  return res;
}

const edgeGuard = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const bare = url.hostname.replace(/^www\./, "");
    try {
      /* v1.9.0: country-aware homepage — GET/HEAD on "/" only. The
         country arrives via the CF-IPCountry header that Cloudflare sets
         on every request (no request.cf dependency, no extra lookup, no
         client-side geolocation). Decision rules: src/lib/home-variant.ts. */
      if (
        (request.method === "GET" || request.method === "HEAD") &&
        isHomepagePath(url.pathname)
      ) {
        const variant = pickHomeVariant({
          cookie: request.headers.get("Cookie"),
          country: request.headers.get("CF-IPCountry"),
          userAgent: request.headers.get("User-Agent"),
          search: url.search,
        });
        return await serveHomepage(request, env, variant);
      }
      if (bare === PROD_HOST) {
        /* canonical host: www → apex, everything else passes through clean */
        if (url.hostname.startsWith("www.")) {
          return Response.redirect(`${SITE_URL}${url.pathname}${url.search}`, 301);
        }
        return await env.ASSETS.fetch(request);
      }
      /* staged launch-day redirect: off unless explicitly enabled */
      if ((env.REDIRECT_STAGING || "") === "yes" && bare.endsWith(".workers.dev")) {
        return Response.redirect(`${SITE_URL}${url.pathname}${url.search}`, 301);
      }
      /* every other host: serve the asset, but noindex it at the edge */
      const asset = await env.ASSETS.fetch(request);
      const res = new Response(asset.body, asset);
      res.headers.set("X-Robots-Tag", "noindex, nofollow");
      return res;
    } catch {
      /* never let the guard break the site itself */
      return env.ASSETS.fetch(request);
    }
  },
};

export default edgeGuard;

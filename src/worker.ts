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
 * v1.9.1 (Correction A) — the request order was corrected. The v1.9.0
 * structure ran the country-aware homepage branch BEFORE the hostname
 * checks, so a preview/staging host could enter homepage variant
 * selection and the www redirect never applied to "/". The fixed order:
 *
 *   Step 1  Parse the URL; identify the exact hostname. Only the exact
 *           string "freeseak.com" is canonical — "www.freeseak.com" is
 *           NOT treated as canonical (it is redirected).
 *   Step 2  www.freeseak.com → 301 to https://freeseak.com preserving
 *           path and query, on every route including "/" and /index.html.
 *   Step 2b (v1.16.09) the canonical host over plain http:// → 301 to the
 *           same path on https://freeseak.com (Google had indexed http://
 *           copies of several pages, splitting ranking signals).
 *   Step 3  Every non-canonical host (workers.dev, previews, localhost):
 *           NO country selection and NO Pakistan variant through the
 *           homepage branch. Optional REDIRECT_STAGING=yes 301 for
 *           *.workers.dev (a runtime check, so staging stays protected
 *           even if the deployed build was generated in production mode).
 *           Otherwise the normal asset response with
 *           `X-Robots-Tag: noindex, nofollow` — always.
 *   Step 4  ONLY on the canonical host, only GET/HEAD on "/" and
 *           "/index.html": run the homepage variant decision
 *           (src/lib/home-variant.ts — crawler bots always global) and
 *           serve either homepage at the same URL — no redirect, no
 *           duplicated canonical — with `Cache-Control: private,
 *           max-age=0, must-revalidate` on both variants so no shared
 *           cache can leak one country's homepage to another. If variant
 *           selection or the pk asset fails, the canonical host falls
 *           back to the GLOBAL homepage with the same private cache
 *           header — never a 500 while the global page is servable.
 *   Step 5  All other canonical routes pass through the asset handler
 *           untouched (/tools/*, /calculators, /pk, every tool and
 *           category page).
 *
 * Failure handling is host-aware: the outer catch re-runs the asset
 * fetch WITH the same protections (noindex on non-canonical hosts, the
 * private homepage header on canonical homepage requests), and a double
 * failure returns a minimal noindexed 503 — a fallback can never bypass
 * the host and SEO guarantees.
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
const NOINDEX = "noindex, nofollow";
const HOME_CACHE = "private, max-age=0, must-revalidate";

/** the two addresses the homepage asset answers on (canonical host only) */
function isHomepageAddress(pathname: string): boolean {
  return pathname === "/" || pathname === "/index.html";
}

function isHomepageMethod(request: Request): boolean {
  return request.method === "GET" || request.method === "HEAD";
}

/**
 * Serve one homepage variant for the "/" address. For "pk" the worker
 * fetches the /pk asset (out/pk.html); the visitor's URL stays "/" (no
 * redirect, no second hop). Both variants go out with the private cache
 * header — cache isolation, Priority 8-D (v1.9.0).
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
  const res = new Response(asset.body, asset);
  res.headers.set("Cache-Control", HOME_CACHE);
  return res;
}

const edgeGuard = {
  async fetch(request: Request, env: Env): Promise<Response> {
    /* Step 1 — parse and identify. Only the EXACT canonical hostname
       counts; www.freeseak.com is deliberately not canonical. */
    const url = new URL(request.url);
    const isCanonical = url.hostname === PROD_HOST;
    const isWwwCanonical = url.hostname === `www.${PROD_HOST}`;

    try {
      /* Step 2 — canonical-host redirect first, on every route. */
      if (isWwwCanonical) {
        return Response.redirect(`${SITE_URL}${url.pathname}${url.search}`, 301);
      }

      /* Step 2b — v1.16.09: the PLAIN-TEXT scheme closes too. Google had
         indexed http:// copies of several pages (guides, punjab-registry-costs,
         organize-pdf-pages, the homepage), splitting ranking signals. When the
         canonical hostname arrives over http:// (Cloudflare "Always Use HTTPS"
         can be off or bypassed), the worker 301s to the same path on the
         canonical https origin — one hop, path and query preserved. Without
         this, Steps 4–5 would happily serve the page over http. */
      if (isCanonical && url.protocol === "http:") {
        return Response.redirect(
          `${SITE_URL}${url.pathname}${url.search}`,
          301,
        );
      }

      /* Step 3 — non-canonical hosts: no country selection, ever. */
      if (!isCanonical) {
        if (
          (env.REDIRECT_STAGING || "") === "yes" &&
          url.hostname.endsWith(".workers.dev")
        ) {
          return Response.redirect(`${SITE_URL}${url.pathname}${url.search}`, 301);
        }
        const asset = await env.ASSETS.fetch(request);
        const res = new Response(asset.body, asset);
        res.headers.set("X-Robots-Tag", NOINDEX);
        return res;
      }

      /* Step 4 — canonical host only: country-aware homepage. The
         country arrives via the CF-IPCountry header that Cloudflare sets
         on every request (no request.cf dependency, no extra lookup, no
         client-side geolocation). Decision rules:
         src/lib/home-variant.ts — crawler bots always global. */
      if (isHomepageAddress(url.pathname) && isHomepageMethod(request)) {
        try {
          const variant = pickHomeVariant({
            cookie: request.headers.get("Cookie"),
            country: request.headers.get("CF-IPCountry"),
            userAgent: request.headers.get("User-Agent"),
            search: url.search,
          });
          return await serveHomepage(request, env, variant);
        } catch {
          /* A pk-asset failure or decision error must never take the
             homepage down: fall back to the GLOBAL homepage with the
             same private cache header. If even that fails, the outer
             catch below handles it. */
          return await serveHomepage(request, env, "global");
        }
      }

      /* Step 5 — every other canonical route: normal asset handling. */
      return await env.ASSETS.fetch(request);
    } catch {
      /* Host-aware safe fallback — a failure can never bypass the host
         and SEO protections:
         - non-canonical host: the noindex header is re-applied;
         - canonical homepage request: the private cache header is
           re-applied;
         - if even the fallback fetch fails: a minimal noindexed 503. */
      try {
        const asset = await env.ASSETS.fetch(request);
        const res = new Response(asset.body, asset);
        if (!isCanonical) {
          res.headers.set("X-Robots-Tag", NOINDEX);
        } else if (isHomepageAddress(url.pathname) && isHomepageMethod(request)) {
          res.headers.set("Cache-Control", HOME_CACHE);
        }
        return res;
      } catch {
        return new Response("FreeSeak is temporarily unavailable. Please try again in a moment.", {
          status: 503,
          headers: {
            "Cache-Control": "no-store",
            "X-Robots-Tag": NOINDEX,
          },
        });
      }
    }
  },
};

export default edgeGuard;

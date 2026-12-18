import type { MetadataRoute } from "next";
import { CATEGORY_SLUG, TOOLS } from "@/lib/tools";
import { landingDoors } from "@/lib/doors";
import { WEDGES } from "@/lib/qr-wedges";
import { ROUTE_DATES } from "@/lib/route-dates";
import { SITE_URL } from "@/lib/site";
import { siteToolGate } from "@/lib/feature-gates";

/**
 * v0.3 — the sitemap Google reads to discover every FreeSeak page.
 * Generated from the tool catalogue at build time, so a new tool page
 * appears in the sitemap the moment its entry is added.
 *
 * v1.0.3 — lastmod now comes from ROUTE_DATES (real content-change dates,
 * maintained per route) instead of the build clock: emitting `new Date()`
 * on every build made Google see the whole site as rewritten daily, which
 * both dilutes the signal and is not true. Tool pages share the catalogue
 * date; static pages carry their own.
 */
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, freq: "monthly" | "weekly" | "yearly") => ({
    url: path ? `${SITE_URL}/${path}` : SITE_URL,
    lastModified: ROUTE_DATES[path] ?? ROUTE_DATES[""],
    changeFrequency: freq,
    priority,
  });

  return [
    page("", 1, "weekly"),
    page("tools", 0.9, "weekly"),
    /* v1.1.0: the four category landing pages (/pdf-tools etc.) */
    ...(Object.values(CATEGORY_SLUG) as string[]).map((slug) =>
      page(slug, 0.8, "monthly" as const),
    ),
    page("punjab-registry-costs", 0.9, "monthly"),
    /* v1.16.08: the feature gates — a gated tool's page is noindex, so
       it stays out of the sitemap too (a page that promises something
       the site cannot yet deliver has no business in Google) */
    ...TOOLS.filter((t) => siteToolGate(t.id) !== "soon").map((t) => page(`tools/${t.id}`, 0.8, "monthly" as const)),
    /* v1.6.0 (SEO brief Bet A): the five QR use-case landing pages —
       shallow URLs, one entry each, derived from the wedge catalogue */
    ...WEDGES.map((w) => page(w.slug, 0.8, "monthly" as const)),
    ...landingDoors().map((d) => page(`doors/${d.slug}`, 0.9, "weekly" as const)),
    page("doors", 0.7, "weekly" as const),
    page("guides", 0.7, "monthly"),
    page("guides/compress-images-without-uploading", 0.7, "monthly"),
    page("guides/how-animated-qr-codes-work", 0.7, "monthly"),
    /* v1.15.01: the Studio entity's two money-keyword guides */
    page("guides/online-photo-editor-without-upload", 0.7, "monthly"),
    page("guides/remove-photo-metadata-online", 0.7, "monthly"),
    /* v1.2.0: contact joins the utility pages (sitemap 37 → 43 URLs) */
    ...["about", "contact", "privacy-policy", "terms", "disclaimer"].map((p) =>
      page(p, 0.3, "yearly" as const),
    ),
  ];
}

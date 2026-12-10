import Link from "next/link";
import { PageSection, StaticPage } from "./static-page";
import { ToolIcon } from "./tool-icon";
import {
  CATEGORY_COPY,
  CATEGORY_LABEL,
  CATEGORY_SLUG,
  TOOLS,
  type CategoryId,
} from "@/lib/tools";
import { SITE_URL } from "@/lib/site";

/**
 * v1.1.0 — shared shell for the four category landing pages
 * (/pdf-tools, /image-tools, /calculators, /productivity-tools).
 *
 * v1.8.0 (M3) — the page becomes the template a Studio landing page
 * grows from (docs/architecture/tool-registration-and-routes.md): the
 * title and the introduction come from the catalogue group record
 * (CATEGORY_COPY in lib/tools) and the page lists the tools of the
 * group, generated. When a Studio is developed, its landing page is
 * this page at the same address with the Studio content added — no
 * second page competes for the same searches. The four route files now
 * only carry their metadata and render this component.
 *
 * The copy was moved verbatim from the route files in this change —
 * nothing was rewritten. The restyle applies the M1 system (visible
 * breadcrumb, hero title block, tool cards instead of a bare list) and
 * fixes the accessibility engine's link-in-text-block finding (the
 * cross-links inside running text now carry a persistent underline,
 * via the prose-links rule in globals.css).
 *
 * FAQPage JSON-LD is deliberately absent — Google deprecated FAQ rich
 * results on 2026-05-07 and the project forbids that markup (v1.0.3);
 * the FAQs below are visible HTML, which is what still counts.
 */

export function CategoryPage({ category }: { category: CategoryId }) {
  const copy = CATEGORY_COPY[category];
  const tools = TOOLS.filter((t) => t.category === category);
  const siblings = (Object.keys(CATEGORY_SLUG) as CategoryId[]).filter(
    (c) => c !== category,
  );

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "FreeSeak", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: CATEGORY_LABEL[category],
        item: `${SITE_URL}/${CATEGORY_SLUG[category]}`,
      },
    ],
  };

  return (
    <>
      <StaticPage title={copy.heading} intro={copy.intro} breadcrumb={CATEGORY_LABEL[category]}>
        <PageSection heading="The tools in this category">
          <p>{copy.detail}</p>
          <ul className="mt-1 grid gap-2.5 sm:grid-cols-2">
            {tools.map((t) => (
              <li
                key={t.id}
                className="rounded-xl border border-border bg-background px-4 py-3 transition-colors hover:border-primary/40"
              >
                <Link
                  href={`/tools/${t.id}`}
                  className="flex items-start gap-3"
                >
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-secondary">
                    <ToolIcon icon={t.icon} className="size-[18px] text-primary" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold text-primary underline-offset-2 hover:underline">
                      {t.name}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed">
                      {t.tagline ?? t.short}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </PageSection>

        <PageSection heading="Why these tools run privately">
          <p>{copy.whyPrivate}</p>
        </PageSection>

        <PageSection heading="Questions people ask">
          {copy.faqs.map((f) => (
            <div key={f.q}>
              <h3 className="text-[13.5px] font-bold text-foreground">
                {f.q}
              </h3>
              <p>{f.a}</p>
            </div>
          ))}
        </PageSection>

        {copy.guide && (
          <PageSection heading="Guide: learn how it works">
            <p>
              <Link
                href={copy.guide.href}
                className="text-[14px] font-bold text-primary underline-offset-2 hover:underline"
              >
                {copy.guide.label}
              </Link>
            </p>
            <p>{copy.guide.blurb}</p>
          </PageSection>
        )}

        <PageSection heading="Keep browsing FreeSeak">
          <p>
            The other categories:{" "}
            {siblings.map((c, i) => (
              <span key={c}>
                {i > 0 && ", "}
                <Link
                  href={`/${CATEGORY_SLUG[c]}`}
                  className="text-primary underline-offset-2 hover:underline"
                >
                  {CATEGORY_LABEL[c]}
                </Link>
              </span>
            ))}
            . Or see the full{" "}
            <Link
              href="/tools"
              className="text-primary underline-offset-2 hover:underline"
            >
              tools index
            </Link>{" "}
            and the{" "}
            <Link
              href="/"
              className="text-primary underline-offset-2 hover:underline"
            >
              homepage
            </Link>
            .
          </p>
        </PageSection>
      </StaticPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
    </>
  );
}

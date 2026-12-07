import Link from "next/link";
import { PageSection, StaticPage } from "./static-page";
import {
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
 * Each route supplies its own copy (intro, detail, privacy section,
 * FAQs) so the pages read as written-for-the-category content, not a
 * template dump; the tool listing itself is generated live from the
 * catalogue in lib/tools — the single source of truth — so a future
 * tool appears here automatically. Cross-links to the other categories
 * close the internal-linking loop (footer headings link here; this page
 * links to its siblings and the /tools index).
 *
 * FAQPage JSON-LD is deliberately absent — Google deprecated FAQ rich
 * results on 2026-05-07 and the project forbids that markup (v1.0.3);
 * the FAQs below are visible HTML, which is what still counts.
 */

export interface CategoryFaq {
  q: string;
  a: string;
}

export interface CategoryCopy {
  /** the page's H1 */
  heading: string;
  /** paragraph under the H1 */
  intro: string;
  /** second content paragraph, above the tool list */
  detail: string;
  /** the privacy-section body */
  whyPrivate: string;
  faqs: CategoryFaq[];
}

export function CategoryPage({
  category,
  copy,
}: {
  category: CategoryId;
  copy: CategoryCopy;
}) {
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
      <StaticPage title={copy.heading} intro={copy.intro}>
        <PageSection heading="The tools in this category">
          <p>{copy.detail}</p>
          <ul className="mt-1 flex flex-col gap-2.5">
            {tools.map((t) => (
              <li
                key={t.id}
                className="rounded-xl border border-border bg-background px-4 py-3 transition-colors hover:border-primary/40"
              >
                <Link
                  href={`/tools/${t.id}`}
                  className="text-[14px] font-bold text-primary underline-offset-2 hover:underline"
                >
                  {t.name}
                </Link>
                <span className="block text-[13px] leading-relaxed">
                  {t.tagline ?? t.short}
                </span>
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

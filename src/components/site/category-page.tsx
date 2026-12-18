import Link from "next/link";
import { PageSection, StaticPage } from "./static-page";
import { ToolIcon } from "./tool-icon";
import { GateBadge } from "./gate-badge";
import {
  CATEGORY_COPY,
  CATEGORY_LABEL,
  CATEGORY_SLUG,
  TOOLS,
  type CategoryId,
} from "@/lib/tools";
import { siteToolGate, type FeatureGate } from "@/lib/feature-gates";
import { SITE_URL } from "@/lib/site";

/**
 * the category card's inner content, shared by the open and the gated
 * variant (v1.16.08) — icon, name, one-liner, and the gate badge when
 * one is due
 */
function ToolIconWithBadge({ icon, name, tagline, gate }: { icon: string; name: string; tagline: string; gate: FeatureGate }) {
  return (
    <>
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-secondary">
        <ToolIcon icon={icon} className="size-[18px] text-primary" />
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className={`block text-[14px] font-bold underline-offset-2 ${gate === "soon" ? "text-foreground" : "text-primary hover:underline"}`}>
            {name}
          </span>
          <GateBadge gate={gate} />
        </span>
        <span className="mt-0.5 block text-[13px] leading-relaxed">
          {tagline}
        </span>
      </span>
    </>
  );
}

/**
 * v1.1.0 — shared shell for the category landing pages (/pdf-tools,
 * /calculators, /productivity-tools).
 *
 * v1.8.0 (M3) — the page became the template a Studio landing page
 * grows from: the title and the introduction come from the catalogue
 * group record (CATEGORY_COPY in lib/tools) and the page lists the
 * tools of the group, generated.
 *
 * v1.15.01 (Studios as entities): the image group LEFT this template —
 * the Image Studio is its own full-viewport entity page at the same
 * /image-tools address (src/components/image-studio/studio-page.tsx).
 * This component is the pure category shell again for the remaining
 * three groups; the Studio grows from the same record pattern when the
 * other categories become Studios.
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
            {tools.map((t) => {
              /* v1.16.08 — the feature gates: a gated tool keeps its card
                 with the honest badge; a "soon" card is not a link */
              const gate = siteToolGate(t.id);
              const gated = gate === "soon";
              return (
                <li
                  key={t.id}
                  className={`rounded-xl border border-border bg-background px-4 py-3 transition-colors ${gated ? "opacity-80" : "hover:border-primary/40"}`}
                  data-gate={gate}
                >
                  {gated ? (
                    <span className="flex items-start gap-3">
                      <ToolIconWithBadge icon={t.icon} name={t.name} tagline={t.tagline ?? t.short} gate={gate} />
                    </span>
                  ) : (
                    <Link href={`/tools/${t.id}`} className="flex items-start gap-3">
                      <ToolIconWithBadge icon={t.icon} name={t.name} tagline={t.tagline ?? t.short} gate={gate} />
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </PageSection>

        <PageSection heading="Why these tools run privately">
          <p>{copy.whyPrivate}</p>
        </PageSection>

        {copy.faqs && (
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
        )}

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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c") }}
      />
    </>
  );
}

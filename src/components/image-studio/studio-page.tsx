import Link from "next/link";
import { ImageStudioWorkspace } from "@/components/image-studio/workspace/image-studio-workspace";
import { CATEGORY_COPY, CATEGORY_SLUG } from "@/lib/tools";
import { studioImageTools } from "@/lib/studio";
import { SITE_URL } from "@/lib/site";

/**
 * v1.15.01 — the Image Studio as an ENTITY (the owner's Studios-as-
 * entities directive): the page targets "online photo editor without
 * upload" and is a FULL-VIEWPORT APP with the crawlable content ABOVE
 * it — never below the tool, never hidden (the owner's placement rule:
 * real, visible, compact, then straight to work).
 *
 * What lives above the app (compact by design — the workspace starts
 * within the first viewport on a normal desktop screen):
 *   • the breadcrumb line + H1 with the target keyword
 *   • a three-sentence introduction (what it is, how privacy works)
 *   • the eleven capability chips — real links to each tool's page
 *   • the privacy promise line + the guide links
 *
 * Nothing crawlable sits BELOW the workspace — no FAQ wall, no closing
 * sections. The site footer (navigation chrome) follows as usual.
 *
 * FAQPage JSON-LD stays absent (Google deprecated FAQ rich results —
 * v1.0.3) and the FAQs live on the per-tool pages, which remain the
 * long-tail landing surfaces.
 */

const STUDIO_GUIDES = [
  {
    href: "/guides/online-photo-editor-without-upload",
    label: "How an in-browser photo editor works",
    blurb: "Why editing without uploading is possible — and safer.",
  },
  {
    href: "/guides/remove-photo-metadata-online",
    label: "Remove photo metadata (GPS, EXIF) before sharing",
    blurb: "What your photos reveal and how to strip it locally.",
  },
  {
    href: "/guides/compress-images-without-uploading",
    label: "Compress images without uploading them",
    blurb: "Hit an exact size like 100 KB — privately.",
  },
];

export function StudioPage() {
  const copy = CATEGORY_COPY.image;
  const tools = studioImageTools();

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "FreeSeak", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: copy.heading,
        item: `${SITE_URL}/${CATEGORY_SLUG.image}`,
      },
    ],
  };

  return (
    <>
      <div className="mx-auto flex h-full w-full max-w-[1240px] flex-col px-4 pb-8 sm:px-6">
        {/* ---- the compact crawlable block — ABOVE the app, visible,
             never hidden, never below the tool ---- */}
        <header className="pt-6" data-testid="studio-crawlable">
          <nav aria-label="Breadcrumb">
            <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <a href="/" className="hover:text-primary hover:underline">
                FreeSeak
              </a>
              <span className="mx-1.5" aria-hidden="true">
                /
              </span>
              <span className="text-primary">Image Studio</span>
            </p>
          </nav>
          <h1 className="mt-3 font-display text-[clamp(24px,3.4vw,32px)] font-extrabold tracking-[-0.03em] text-navy dark:text-secondary-foreground">
            {copy.heading}
          </h1>
          <p className="mt-2.5 max-w-[860px] text-[14px] leading-relaxed text-muted-foreground">
            {copy.intro}
          </p>

          {/* capability chips — the eleven tools, real links, one line each */}
          <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="The Image Studio's tools">
            {tools.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/tools/${t.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[12px] font-semibold text-foreground transition hover:border-primary/60 hover:text-primary"
                  title={t.studioLine}
                >
                  {t.name}
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-3 max-w-[860px] text-[12.5px] leading-relaxed text-muted-foreground">
            {copy.whyPrivate}
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">
            New here? The guides:{" "}
            {STUDIO_GUIDES.map((g, i) => (
              <span key={g.href}>
                {i > 0 && " · "}
                <Link href={g.href} className="font-semibold text-primary underline-offset-2 hover:underline">
                  {g.label}
                </Link>
              </span>
            ))}
            . Each tool also keeps its own page — the chips above link to them.
          </p>
        </header>

        {/* ---- the full-viewport app: every tool opens HERE; nothing
             crawlable follows the workspace ---- */}
        <div className="mt-4 flex flex-1 flex-col" data-testid="studio-app-host">
          <ImageStudioWorkspace />
        </div>
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
    </>
  );
}

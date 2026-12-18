import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTool, CATEGORY_LABEL, CATEGORY_SLUG, TOOLS } from "@/lib/tools";
import { siteToolGate } from "@/lib/feature-gates";
import { ToolPage } from "@/components/tools/tool-page";
import { GateBadge } from "@/components/site/gate-badge";

/**
 * v0.2 — every working tool gets its own page at /tools/<id>.
 * Static export prerenders all of them, so each tool is a real,
 * shareable, Google-indexable URL (instead of the old popup).
 *
 * v1.16.08 — the feature gates: a tool the gates hold back ("soon")
 * still has its page, but the page tells the truth — an In-the-workshop
 * notice instead of the tool, and `noindex`, because a page that
 * promises something the site cannot yet deliver has no business in
 * Google. The catalogue cards keep advertising it, honestly badgeged.
 */
export function generateStaticParams() {
  return TOOLS.map((t) => ({ id: t.id }));
}

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const tool = getTool(id);
  if (!tool) return {};
  /* a gated tool's page is honest, not indexed */
  if (siteToolGate(id) === "soon") {
    return {
      title: `${tool.name} — Coming soon | FreeSeak`,
      description: `${tool.short} In the workshop — this tool is not open yet.`,
      robots: { index: false, follow: true },
    };
  }
  /* v0.3 SEO: title leads with the tool name (the primary keyword),
     description comes from the catalogue, every tool shares its own
     social preview image.
     v1.1.0: tools can carry a search-intent title tag (`seoTitle` in the
     catalogue — "Edit PDF Online Free — Add Text, Sign, OCR"), which
     replaces the generic "Name — Free, No Sign-Up" when present. The
     "| FreeSeak" layout template suffix still applies to both. */
  return {
    title: tool.seoTitle ?? `${tool.name} — Free, No Sign-Up`,
    description: tool.short,
    alternates: { canonical: `/tools/${tool.id}` },
    openGraph: {
      title: `${tool.name} — FreeSeak`,
      description: tool.short,
      url: `/tools/${tool.id}`,
      type: "website",
      images: [
        {
          url: `/og/${tool.id}.png`,
          width: 1200,
          height: 630,
          alt: `${tool.name} — free on FreeSeak`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${tool.name} — FreeSeak`,
      description: tool.short,
      images: [`/og/${tool.id}.png`],
    },
  };
}

export default async function ToolPageRoute({ params }: Params) {
  const { id } = await params;
  const tool = getTool(id);
  /* a tool without a catalogue entry has no page */
  if (!tool) notFound();
  /* the feature gates (v1.16.08): a "soon" tool serves the workshop
     notice — honest, navigable, and outside the index */
  if (siteToolGate(id) === "soon") {
    return (
      <div className="mx-auto w-full max-w-[720px] px-4 py-16 sm:px-6" data-testid="tool-page-gated">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <Link href={`/${CATEGORY_SLUG[tool.category]}`} className="hover:text-primary hover:underline">
            {CATEGORY_LABEL[tool.category]}
          </Link>
          <span className="mx-1.5" aria-hidden>/</span>
          <span className="text-primary">{tool.name}</span>
        </p>
        <div className="mt-4 flex items-center gap-3">
          <h1 className="font-display text-[clamp(22px,3vw,30px)] font-extrabold tracking-[-0.02em] text-foreground">
            {tool.name}
          </h1>
          <GateBadge gate="soon" testId="tool-page-gate" />
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
          This one is still in the workshop. When it passes its end-to-end check it opens
          right here — free, no sign-up, nothing uploaded, like every tool on FreeSeak.
        </p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{tool.short}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href={`/${CATEGORY_SLUG[tool.category]}`}
            className="rounded-[10px] border border-border bg-card px-3 py-2 text-[12.5px] font-semibold text-primary transition hover:border-primary/50"
          >
            The working {CATEGORY_LABEL[tool.category].toLowerCase()} tools
          </Link>
          <Link
            href="/tools"
            className="rounded-[10px] border border-border bg-card px-3 py-2 text-[12.5px] font-semibold text-foreground transition hover:border-primary/50"
          >
            All tools
          </Link>
        </div>
      </div>
    );
  }
  return <ToolPage tool={tool} />;
}

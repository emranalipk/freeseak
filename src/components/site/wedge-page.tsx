import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, QrCode, ShieldCheck } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { buildDesignHref, type QrDesignFields } from "@/lib/qr-design-link";
import { WEDGES, type WedgeDef } from "@/lib/qr-wedges";
import { SITE_URL } from "@/lib/site";

/**
 * v1.6.0 (SEO brief Bet A) — the shared renderer for the five QR use-case
 * landing pages. Every wedge page is a real, unique content page (H1,
 * intro, preset deep-links into the generator, four sections, how-to, FAQ,
 * cross-links) — not a templated shell, which is what keeps it on the
 * right side of the helpful-content line. The preset buttons carry `?d=`
 * design links (lib/qr-design-link.ts), so "Wi-Fi page → click" opens the
 * generator already in Wi-Fi mode and already styled for a café.
 *
 * Schema posture (v1.0.3 SEO brief): WebPage + BreadcrumbList JSON-LD only —
 * FAQPage markup is forbidden project-wide (Google deprecated FAQ rich
 * results on 2026-05-07); the FAQs below are plain HTML.
 */

/** metadata for one wedge page — exported by each /<slug>/page.tsx */
export function wedgeMetadata(wedge: WedgeDef): Metadata {
  return {
    title: wedge.title,
    description: wedge.description,
    alternates: { canonical: `/${wedge.slug}` },
    openGraph: {
      title: `${wedge.h1} — FreeSeak`,
      description: wedge.description,
      url: `/${wedge.slug}`,
      type: "website",
      images: [
        {
          url: `/og/${wedge.slug}.png`,
          width: 1200,
          height: 630,
          alt: `${wedge.h1} — free on FreeSeak`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${wedge.h1} — FreeSeak`,
      description: wedge.description,
      images: [`/og/${wedge.slug}.png`],
    },
  };
}

/** encode a design record into the generator deep-link (v1.6.1: the design
    travels after the # sign, so it is never sent to the server) */
export function wedgeDesignLink(design: QrDesignFields): string {
  return buildDesignHref("/tools/qr-generator", design);
}

export function WedgePage({ wedge }: { wedge: WedgeDef }) {
  const url = `${SITE_URL}/${wedge.slug}`;

  const webPageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${wedge.h1} — FreeSeak`,
    description: wedge.description,
    url,
    isPartOf: { "@type": "WebSite", name: "FreeSeak", url: SITE_URL },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "QR Code Generator",
        item: `${SITE_URL}/tools/qr-generator`,
      },
      { "@type": "ListItem", position: 3, name: wedge.h1, item: url },
    ],
  };

  return (
    <div className="mx-auto w-full max-w-[880px] px-4 py-6 sm:px-6 sm:py-8">
      {/* breadcrumb */}
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <Link
              href="/"
              className="font-semibold transition-colors hover:text-primary"
            >
              Home
            </Link>
            <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
          </li>
          <li className="flex items-center gap-1.5">
            <Link
              href="/tools/qr-generator"
              className="font-semibold transition-colors hover:text-primary"
            >
              QR Code Generator
            </Link>
            <ChevronRight className="size-3.5 opacity-50" aria-hidden="true" />
          </li>
          <li>
            <span aria-current="page" className="font-semibold text-foreground">
              {wedge.h1}
            </span>
          </li>
        </ol>
      </nav>

      {/* hero */}
      <header className="mt-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/45 bg-mint/5 px-3 py-1 text-[11.5px] font-semibold text-mint-deep dark:text-mint">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          Free · no sign-up · generated on your device
        </span>
        <h1 className="mt-3 font-display text-[26px] font-extrabold tracking-tight text-foreground sm:text-[32px]">
          {wedge.h1}
        </h1>
        <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
          {wedge.intro}
        </p>
      </header>

      {/* preset deep-links into the generator */}
      <section className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <h2 className="font-display text-[16px] font-bold text-foreground">
          Start with a ready-made design
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
          Each button opens the full QR Code Generator with the mode, colours
          and caption already set for this job — you just fill in your details.
        </p>
        <div className="mt-4 flex flex-col gap-3">
          {wedge.ctas.map((cta) => (
            <Link
              key={cta.label}
              href={wedgeDesignLink(cta.design)}
              className="group flex items-start gap-3.5 rounded-2xl border border-border bg-background p-4 transition hover:-translate-y-0.5 hover:border-navy hover:shadow-md dark:hover:border-navy-hover"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary">
                <QrCode className="size-5 text-primary" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold text-foreground group-hover:text-primary">
                  {cta.label}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-relaxed text-muted-foreground">
                  {cta.note}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* the content sections */}
      {wedge.sections.map((s) => (
        <section
          key={s.h}
          className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7"
        >
          <h2 className="font-display text-[16px] font-bold text-foreground">
            {s.h}
          </h2>
          {s.p.map((para, i) => (
            <p
              key={i}
              className="mt-2.5 text-[13.5px] leading-relaxed text-muted-foreground"
            >
              {para}
            </p>
          ))}
        </section>
      ))}

      {/* how-to */}
      <section className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <h2 className="font-display text-[16px] font-bold text-foreground">
          How to make your code in four steps
        </h2>
        <ol className="mt-3 space-y-2">
          {wedge.howTo.map((step, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md bg-navy text-[11px] font-bold text-white dark:bg-navy-deep">
                {i + 1}
              </span>
              <span className="text-[13.5px] leading-relaxed text-muted-foreground">
                {step}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ — plain HTML only (no FAQPage markup; see header comment) */}
      <section className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <h2 className="mb-3 font-display text-[16px] font-bold text-foreground">
          Frequently asked questions
        </h2>
        <Accordion type="single" collapsible className="gap-2">
          {wedge.faq.map((f, i) => (
            <AccordionItem
              key={f.q}
              value={`wq-${i}`}
              className="rounded-xl border border-border bg-card px-4"
            >
              <AccordionTrigger className="py-3 text-left font-display text-[13.5px] font-bold hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="pb-3.5 text-[13px] leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* cross-links: the QR workshop + the sibling wedge pages */}
      <section className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <h2 className="mb-3 font-display text-[16px] font-bold text-foreground">
          Explore the QR workshop
        </h2>
        <div className="flex flex-wrap gap-2">
          <CrossLink href="/tools/qr-generator" label="QR Code Generator" />
          <CrossLink href="/tools/qr-scanner" label="QR Code Scanner" />
          <CrossLink
            href="/guides/how-animated-qr-codes-work"
            label="How animated QR codes work"
          />
          {WEDGES.filter((w) => w.slug !== wedge.slug).map((w) => (
            <CrossLink key={w.slug} href={`/${w.slug}`} label={w.h1} />
          ))}
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageJsonLd).replace(/</g, "\\u003c") }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}

function CrossLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-semibold text-foreground transition hover:-translate-y-px hover:border-primary"
    >
      <QrCode className="size-4 text-primary" aria-hidden="true" />
      {label}
    </Link>
  );
}

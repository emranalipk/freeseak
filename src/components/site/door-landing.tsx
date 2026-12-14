import Link from "next/link";
import { ArrowRight, Check, CircleAlert } from "lucide-react";
import type { DoorDef } from "@/lib/doors";
import { doorById, doorPageHref, doorHref } from "@/lib/doors";
import { DoorShareButton } from "./door-share";
import { AdSlot } from "./ad-slot";
import { SITE_NAME } from "@/lib/site";

/**
 * FreeSeak — the door landing page body (v1.16.04, the master plan's
 * W2: "Promote proven doors to landing pages" — demand proven by the
 * plan's own researched catalogue).
 *
 * The Doors plan's §3 anatomy, top to bottom: the search promise (H1,
 * in the user's words, with the Roman Urdu line under the Pakistan
 * doors), the explanation (what size/KB/rules, source + checked date,
 * the common mistakes, the 3-step how-to, the FAQ), the ENTRY ACTION
 * (one primary button — "Make my DGIP photo" style, the deep link that
 * opens the studio with the preset applied), and the CONTINUATION (the
 * related doors — the jobs before and after).
 *
 * Everything is generated from the door registry — one component, all
 * landing doors, no hand-built pages. The ad slot renders only when
 * ads are enabled (never on the canvas, per the plan's monetisation
 * rule).
 */

export function DoorLanding({ door }: { door: DoorDef }) {
  const path = `/doors/${door.slug}`;
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: (door.landing?.faqs ?? []).map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: "/" },
      { "@type": "ListItem", position: 2, name: "Doors", item: "/doors" },
      { "@type": "ListItem", position: 3, name: door.title, item: path },
    ],
  };

  return (
    <article className="mx-auto w-full max-w-[760px] px-4 pb-16 pt-8 sm:px-6">
      {/* 1 — the search promise, in the user's words */}
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">
        {door.studio === "image" ? "Image Studio" : door.studio === "pdf" ? "PDF Tools" : "Free tool"} · free · no sign-up
      </p>
      <h1 className="mt-2 font-serif text-[clamp(26px,5vw,40px)] font-semibold leading-[1.1] text-foreground">
        {door.title}
      </h1>
      {door.romanUrdu && (
        <p className="mt-1.5 text-[15px] font-semibold leading-relaxed text-primary/90" lang="ur-Latn">
          {door.romanUrdu.title}
        </p>
      )}
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{door.short}</p>
      {door.source && (
        <p className="mt-2 text-[12.5px] text-muted-foreground/80">
          Source: {door.source.name} · checked {door.source.checked}
        </p>
      )}

      {/* 3 — the entry action: one primary button, the deep link */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          href={doorHref(door)}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-[13px] bg-primary px-5 text-[15px] font-bold text-primary-foreground shadow-[0_10px_30px_rgba(34,106,229,0.28)] transition hover:opacity-90"
          data-testid="door-entry"
        >
          Open this job in the Studio
          <ArrowRight className="size-4" aria-hidden />
        </Link>
        <DoorShareButton title={door.title} path={path} />
      </div>
      <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
        The studio opens with this job&apos;s tool and preset already applied — nothing uploads, and every
        step runs in your browser. The preset is a starting point, not a cage: leave it any time.
      </p>

      {/* 2 — the explanation: the rules, the mistakes, the how-to */}
      {door.landing && (
        <>
          <h2 className="mt-10 font-serif text-[22px] font-semibold text-foreground">
            The 3 steps
            {door.romanUrdu && <span className="ml-2 text-[15px] font-semibold text-primary/90">— teen steps</span>}
          </h2>
          <ol className="mt-3 flex flex-col gap-2.5">
            {door.landing.howto.map((step, i) => (
              <li key={i} className="flex gap-3 rounded-[13px] border border-border bg-card p-3.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-[12px] font-bold text-primary">
                  {i + 1}
                </span>
                <span className="text-[14px] leading-relaxed text-foreground">{step}</span>
                {door.romanUrdu && (
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">{door.romanUrdu.steps[i]}</span>
                )}
              </li>
            ))}
          </ol>

          <h2 className="mt-9 font-serif text-[22px] font-semibold text-foreground">The common mistakes</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {door.landing.mistakes.map((m, i) => (
              <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-foreground">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <span>{m}</span>
              </li>
            ))}
          </ul>

          <h2 className="mt-9 font-serif text-[22px] font-semibold text-foreground">Why this is safe</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {[
              "Your file never uploads — the studio is a browser application, not a service.",
              "The preset applies ordinary, editable settings — validated against the studio's own registries.",
              "Every export is rebuilt from pixels: redaction is baked in and metadata is stripped.",
            ].map((t, i) => (
              <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-[#0d7c67]" aria-hidden />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* the ad slot — door pages only, never the canvas (the plan's rule) */}
      <AdSlot />

      {/* 4 — the continuation: the related doors */}
      <h2 className="mt-10 font-serif text-[22px] font-semibold text-foreground">The jobs before and after</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2" data-testid="door-related">
        {door.related.map((id) => {
          const related = doorPageHrefFor(id);
          if (!related) return null;
          return (
            <li key={id}>
              <Link
                href={related.href}
                className="group flex h-full flex-col rounded-[15px] border border-border bg-card p-4 transition hover:border-primary/50"
              >
                <span className="text-[14.5px] font-semibold leading-snug text-foreground">{related.title}</span>
                <span className="mt-1.5 block flex-1 text-[12.5px] leading-relaxed text-muted-foreground">{related.short}</span>
                <span className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary">
                  {related.href.startsWith("/image-tools") ? "Open in the studio" : "Open the tool"}
                  <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* the FAQ (+ its structured data) */}
      {door.landing && door.landing.faqs.length > 0 && (
        <>
          <h2 className="mt-10 font-serif text-[22px] font-semibold text-foreground">Questions people also ask</h2>
          <div className="mt-3 flex flex-col gap-2.5">
            {door.landing.faqs.map((f, i) => (
              <details key={i} className="rounded-[13px] border border-border bg-card px-4 py-3" data-testid="door-faq">
                <summary className="cursor-pointer text-[14px] font-semibold text-foreground">{f.q}</summary>
                <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{f.a}</p>
              </details>
            ))}
          </div>
        </>
      )}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd).replace(/</g, "\\u003c") }} />
    </article>
  );
}

/* the related-door resolver (null ids render nothing) */
function doorPageHrefFor(id: string): { href: string; title: string; short: string } | null {
  const d = doorById(id);
  if (!d || d.status !== "live") return null;
  return { href: doorPageHref(d), title: d.title, short: d.short };
}

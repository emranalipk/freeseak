import Link from "next/link";
import { ArrowRight, Landmark } from "lucide-react";
import { TOOLS, getTool } from "@/lib/tools";
import { ToolIcon } from "./tool-icon";

/**
 * v1.8.0 (M2) — the homepage's featured cards, rendered from selected
 * catalogue records. The records carry every visible word (name, tagline,
 * icon, route) — nothing about a tool is duplicated here, so the cards can
 * never drift from the catalogue (the same rule the index, the search and
 * the footer follow).
 *
 * v1.9.0 (Priority 6, truthfulness): the eyebrow said "Popular right now",
 * which implied popularity measurements nobody takes. This is a hand-picked
 * selection of real, live tools — so the label now says "Featured Tools"
 * (global) / "Featured for Pakistan" (pk), and this comment is the record
 * of that decision. No card is invented for a product that does not exist
 * (decision 4 of M0).
 *
 * v1.9.0 (Priority 8, country-aware homepage): the component takes a
 * `region` prop. Pakistan visitors get the Punjab Registry Estimator as
 * the FIRST featured card with Pakistan-relevant framing; every other
 * visitor sees the same global selection as before. This only reorders
 * homepage promotion — the estimator itself stays in the catalogue, the
 * search index, the /calculators category and its own /tools/... page for
 * visitors from every country.
 */

const FEATURED_IDS = ["edit-pdf", "enhance-image", "qr-generator"];

/* Pakistan homepage: the estimator leads, then the flagship editor and the
   QR generator — the same card design, only the selection and the framing
   change. */
const PK_FEATURED_IDS = ["punjab-registry-estimator", "edit-pdf", "qr-generator"];

export function PopularTools({ region = "global" }: { region?: "global" | "pk" }) {
  const isPk = region === "pk";
  const featured = (isPk ? PK_FEATURED_IDS : FEATURED_IDS)
    .map((id) => getTool(id))
    .filter((t): t is (typeof TOOLS)[number] => Boolean(t));

  return (
    <section aria-labelledby="popular-heading" className="px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-[1120px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <span className="mr-2.5 inline-block size-[9px] rounded-[3px] bg-mint align-middle" aria-hidden="true" />
              {isPk ? "Featured for Pakistan" : "Featured Tools"}
            </span>
            <h2
              id="popular-heading"
              className="mt-3.5 font-display text-[clamp(26px,3.6vw,40px)] font-extrabold tracking-[-0.03em] text-navy dark:text-secondary-foreground"
            >
              {isPk ? "Start with the Registry Estimator." : "Start with these."}
            </h2>
            {isPk && (
              <p className="mt-2.5 max-w-[62ch] text-[13.5px] leading-relaxed text-muted-foreground">
                Estimate the full cost of a Punjab property transfer — stamp
                duty, PLRA and mutation fees, and the FBR 236K/236C taxes at
                filer or non-filer rates — in English or اردو, before you
                visit the sub-registrar. Not sure what goes into the bill?{" "}
                <Link
                  href="/punjab-registry-costs"
                  className="font-semibold text-primary underline decoration-primary/50 underline-offset-2"
                >
                  The full Punjab registry costs breakdown
                </Link>{" "}
                explains every fee, with worked examples for Rs. 10 and 50 lakh plots.
              </p>
            )}
          </div>
          <Link
            href="/tools"
            className="group inline-flex items-center gap-1.5 pb-1 text-[13.5px] font-bold text-primary hover:underline"
          >
            Browse all {TOOLS.length} tools
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((t, i) => (
            <Link
              key={t.id}
              href={`/tools/${t.id}`}
              className={`group flex flex-col rounded-2xl border bg-card p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                isPk && i === 0
                  ? "border-mint/45 hover:border-mint-deep dark:hover:border-mint"
                  : "border-border hover:border-navy dark:hover:border-navy-hover"
              }`}
            >
              <span className="grid size-12 place-items-center rounded-xl bg-secondary">
                <ToolIcon icon={t.icon} className="size-6 text-primary" />
              </span>
              <span className="mt-4 font-display text-[19px] font-extrabold tracking-[-0.02em] text-navy dark:text-secondary-foreground">
                {t.name}
              </span>
              <span className="mt-1.5 min-h-[44px] text-[13.5px] leading-relaxed text-muted-foreground">
                {t.tagline ?? t.short}
              </span>
              <span className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-primary">
                {isPk && i === 0 && (
                  <Landmark className="size-4" aria-hidden="true" />
                )}
                Open {t.name}
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

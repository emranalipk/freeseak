import Link from "next/link";
import { ArrowRight, Calculator, FileText, Image, BriefcaseBusiness } from "lucide-react";
import {
  CATEGORY_BLURB,
  CATEGORY_LABEL,
  CATEGORY_SLUG,
  TOOLS,
  type CategoryId,
} from "@/lib/tools";

/**
 * v1.8.0 (M2) — "Explore more categories" from the approved reference:
 * compact category shortcuts driven entirely by the catalogue. Labels and
 * addresses come from CATEGORY_LABEL / CATEGORY_SLUG, the tool count and
 * the per-category card list are computed — when a tool joins a category,
 * the card updates without an edit here.
 */

const CATEGORY_ICONS: Record<CategoryId, typeof FileText> = {
  pdf: FileText,
  image: Image,
  calc: Calculator,
  prod: BriefcaseBusiness,
};

const ORDER: CategoryId[] = ["pdf", "image", "calc", "prod"];

export function CategoryCards() {
  return (
    <section aria-labelledby="categories-heading" className="px-4 pb-12 sm:px-6">
      <div className="mx-auto w-full max-w-[1120px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              <span className="mr-2.5 inline-block size-[9px] rounded-[3px] bg-primary align-middle" aria-hidden="true" />
              Explore more
            </span>
            <h2
              id="categories-heading"
              className="mt-3.5 font-display text-[clamp(26px,3.6vw,40px)] font-extrabold tracking-[-0.03em] text-navy dark:text-secondary-foreground"
            >
              Browse by category.
            </h2>
          </div>
          <Link
            href="/tools"
            className="group inline-flex items-center gap-1.5 pb-1 text-[13.5px] font-bold text-primary hover:underline"
          >
            View all tools
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ORDER.map((id) => {
            const tools = TOOLS.filter((t) => t.category === id);
            const Icon = CATEGORY_ICONS[id];
            return (
              <Link
                key={id}
                href={`/${CATEGORY_SLUG[id]}`}
                className="group flex flex-col rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
              >
                <span className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary/10">
                    <Icon className="size-5 text-primary" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-border px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                    {tools.length} tool{tools.length === 1 ? "" : "s"}
                  </span>
                </span>
                <span className="mt-3.5 font-display text-[16.5px] font-extrabold tracking-[-0.02em] text-navy dark:text-secondary-foreground">
                  {CATEGORY_LABEL[id]}
                </span>
                <span className="mt-1 min-h-[60px] text-[12.5px] leading-relaxed text-muted-foreground">
                  {CATEGORY_BLURB[id]}
                </span>
                <span className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary">
                  See the tools
                  <ArrowRight
                    className="size-3.5 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

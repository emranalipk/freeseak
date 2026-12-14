"use client";

import { HomeHero } from "./home-hero";
import { TryTools } from "./try-tools";
import { RecentTools } from "./recent-tools";
import { ToolIndex } from "./tool-index";
import { AdSlot } from "./ad-slot";
import { ManifestoBand } from "./manifesto-band";
import { PopularTools } from "./popular-tools";
import { RegionPreference } from "./region-preference";
import { CategoryCards } from "./category-cards";
import { DoorsGrid } from "./doors-grid";
import { Faq } from "./faq";
import { SEARCH_INDEX } from "@/lib/search-index";

/**
 * v1.8.0 (M2) — the homepage, rebuilt to the owner-approved reference
 * composition: hero (pill · keyword headline · search · trust chips ·
 * illustration) → the figures strip → popular tools → categories → the
 * privacy manifesto band (moved up, where the reference puts its privacy
 * section) → live demos → recent tools → the full numbered index → FAQ.
 *
 * Everything shown about a tool or a category is generated from the
 * catalogue in lib/tools — the single source of truth — so the counts,
 * the cards and every link stay correct when the catalogue changes.
 * The hero no longer lifts its query into the index: the hero search is
 * self-contained (dropdown + /tools?q= hand-off) and the index below has
 * its own filter field.
 *
 * v1.9.0 (Priority 8): the homepage takes a `region` prop. The edge worker
 * (src/worker.ts) picks which variant to serve for "/" — Pakistan visitors
 * (or visitors who chose the Pakistan homepage) receive the variant built
 * at /pk, which shows the Punjab Registry Estimator first in the featured
 * cards; everyone else gets this global homepage with the same content as
 * before. The region control sits under the figures strip on BOTH variants
 * so a wrong country guess is always correctable in one click. Only the
 * homepage promotion differs — every tool stays listed, searchable and
 * reachable from every country.
 */
export function HomePage({ region = "global" }: { region?: "global" | "pk" }) {
  return (
    <>
      <HomeHero />
      <StatsStrip />
      <RegionPreference region={region} />
      <PopularTools region={region} />
      <CategoryCards />
      <ManifestoBand />
      <TryTools />
      <RecentTools />
      {/* the job doors (v1.16.03): generated from the door registry —
          the /pk variant promotes the Pakistan jobs, the global variant
          the global ones; neither hides the other (the plan's §5).
          v1.16.05: the owner moved this section to sit directly above
          the catalogue ("Start with the job" → "All N tools") */}
      <DoorsGrid audience={region === "pk" ? "pk" : "global"} />
      <ToolIndex />
      <AdSlot />
      <Faq />
      <HomeWordmark />
    </>
  );
}

/* the numbers under the promise — count comes from the catalogue */
function StatsStrip() {
  const stats = [
    { v: String(SEARCH_INDEX.length), l: "Tools live", zero: false },
    { v: "0", l: "Files ever uploaded", zero: true },
    { v: "0", l: "Accounts needed", zero: true },
    { v: "$0", l: "Now and forever", zero: false },
  ];

  return (
    <section className="px-4 pb-12 sm:px-6" aria-label="FreeSeak in numbers">
      <div className="mx-auto grid w-full max-w-[1120px] grid-cols-2 overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-4">
        {stats.map((s, i) => (
          <div
            key={s.l}
            className={`border-border p-6 text-center sm:p-8 lg:p-10 ${
              i % 2 === 1 ? "border-l" : ""
            } ${i === 2 ? "lg:border-l" : ""} ${
              i >= 2 ? "border-t lg:border-t-0" : ""
            }`}
          >
            <p
              className={`font-display text-[clamp(34px,4.5vw,58px)] font-extrabold leading-none tracking-[-0.04em] ${
                s.zero
                  ? "text-mint-deep dark:text-mint"
                  : "text-navy dark:text-secondary-foreground"
              }`}
            >
              {s.v}
            </p>
            <p className="mt-2.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.15em] text-muted-foreground">
              {s.l}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* the oversized wordmark that sinks into the footer */
function HomeWordmark() {
  return (
    <section aria-hidden="true" className="overflow-hidden px-4 sm:px-6">
      <div className="mx-auto w-full max-w-[1120px]">
        <p className="translate-y-[22%] select-none whitespace-nowrap text-center font-display text-[clamp(64px,14vw,210px)] font-extrabold leading-[0.8] tracking-[-0.05em] text-navy opacity-90 dark:text-navy-ghost">
          FreeSeak<span className="text-mint">.</span>
        </p>
      </div>
    </section>
  );
}

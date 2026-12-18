import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { doorsForAudience, gatedDoorsForAudience, doorPageHref, type DoorAudience, type DoorDef } from "@/lib/doors";
import { GateBadge } from "./gate-badge";

/**
 * FreeSeak — the job doors grid (v1.16.03, the Doors plan's §11 D1:
 * "Homepage job cards (PK + global variants)").
 *
 * Generated from the door registry, never hand-built: live doors for
 * the page's audience — the /pk homepage promotes the Pakistan jobs,
 * the global homepage promotes the global ones, and neither hides the
 * other (§5: both audiences ship in the same phase). Each card is the
 * plan's §3 anatomy in miniature: the job title in the user's words,
 * the honest one-line explanation, and the entry action — a deep link
 * that opens the right Studio with the preset already applied.
 *
 * v1.16.08 (the feature gates): a door whose Studio tool is still
 * "soon" renders as a VISIBLE Coming-soon card — advertised honestly,
 * not openable (the owner's decision: the workshop stays in the
 * window). Its card carries no link and no entry action, and it never
 * crowds out an open door.
 */

function DoorCard({ door }: { door: DoorDef }) {
  return (
    <span
      className="flex h-full flex-col rounded-2xl border border-border bg-card p-4"
      data-testid={`door-${door.id}`}
      data-gated="soon"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-primary">
          {door.studio === "pdf" ? "PDF studio" : "Image studio"}
          {door.source ? ` · ${door.source.name.split(",")[0]}` : ""}
        </span>
        <GateBadge gate="soon" testId={`door-gate-${door.id}`} />
      </span>
      <span className="mt-1.5 block font-serif text-[16px] font-semibold leading-snug text-foreground">
        {door.title}
      </span>
      <span className="mt-1.5 block flex-1 text-[12.5px] leading-relaxed text-muted-foreground">{door.short}</span>
      <span className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-muted-foreground">
        In the workshop
      </span>
    </span>
  );
}

export function DoorsGrid({ audience, limit = 6, heading }: { audience: DoorAudience; limit?: number; heading?: string }) {
  const doors = doorsForAudience(audience).filter((d) => d.type === "card").slice(0, limit);
  const gated = gatedDoorsForAudience(audience).filter((d) => d.type === "card");
  if (doors.length === 0 && gated.length === 0) return null;
  return (
    <section className="px-4 pb-10 sm:px-6" aria-label={heading ?? "Finish a job"}>
      <div className="mx-auto w-full max-w-[1120px]">
        <h2 className="font-serif text-[24px] font-semibold leading-tight text-foreground">
          {heading ?? "Start with the job, not the tool"}
        </h2>
        <p className="mt-1.5 max-w-[640px] text-[13.5px] leading-relaxed text-muted-foreground">
          Every card opens the right studio with the settings already in place — the size, the KB ceiling, the
          redaction strength — and nothing ever uploads. The full studio stays one click away.
        </p>
        <ul className="mt-4 grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="doors-grid">
          {doors.map((door) => (
            <li key={door.id}>
              <Link
                href={doorPageHref(door)}
                className="group flex h-full flex-col rounded-2xl border border-border bg-card p-4 transition hover:border-primary/50"
                data-testid={`door-${door.id}`}
              >
                <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-primary">
                  {door.studio === "pdf" ? "PDF studio" : "Image studio"}
                  {door.source ? ` · ${door.source.name.split(",")[0]}` : ""}
                </span>
                <span className="mt-1.5 block font-serif text-[16px] font-semibold leading-snug text-foreground">
                  {door.title}
                </span>
                <span className="mt-1.5 block flex-1 text-[12.5px] leading-relaxed text-muted-foreground">{door.short}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary">
                  Open the job
                  <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
          {gated.map((door) => (
            <li key={door.id}>
              <DoorCard door={door} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

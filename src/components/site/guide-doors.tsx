import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { doorsForGuide } from "@/lib/doors";

/**
 * FreeSeak — the guide→door continuation (v1.16.04, the master plan's
 * W2: "Job guides ending in doors" + the internal-link pass). Every
 * guide ends in the doors its reader actually needs next: the map lives
 * in the door registry (GUIDE_DOORS), so a guide and its doors never
 * drift apart. Nothing here is hand-picked per page.
 */
export function GuideDoors({ slug }: { slug: string }) {
  const doors = doorsForGuide(slug);
  if (doors.length === 0) return null;
  return (
    <section className="mt-10 rounded-2xl border border-border bg-card p-5" aria-label="Finish the job">
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">Finish the job</p>
      <h2 className="mt-1.5 font-serif text-[21px] font-semibold text-foreground">Do this now — free, no upload</h2>
      <ul className="mt-3 flex flex-col gap-2">
        {doors.map((door) => (
          <li key={door.id}>
            <Link
              href={door.slug ? `/doors/${door.slug}` : `/image-tools?tool=${door.tool}`}
              className="group flex items-center justify-between gap-3 rounded-[13px] border border-border bg-secondary px-3.5 py-2.5 transition hover:border-primary/50"
              data-testid={`guide-door-${door.id}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold text-foreground">{door.title}</span>
                <span className="block truncate text-[12px] text-muted-foreground">{door.short}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-primary transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

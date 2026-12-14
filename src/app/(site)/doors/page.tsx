import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { liveDoors, doorPageHref } from "@/lib/doors";

/**
 * The doors index (v1.16.04): every live door in one place — the PK
 * jobs and the global ones, each labelled with its studio. This is the
 * internal-link hub that keeps door pages orphan-free (the master
 * plan's internal-link pass), and the honest catalogue of what the
 * site's entrances actually are.
 */
export const metadata: Metadata = {
  title: "Job Doors — Every Entrance, One Page | FreeSeak",
  description:
    "Every FreeSeak job door: Pakistan form photos and exact-KB compression, HEIC and metadata, Daraz product images, CNIC PDFs — each opens the right studio with the preset already applied.",
  alternates: { canonical: "/doors" },
};

export default function DoorsIndexPage() {
  const doors = liveDoors();
  return (
    <section className="mx-auto w-full max-w-[1120px] px-4 pb-16 pt-10 sm:px-6" aria-label="Job doors">
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-primary">Job doors</p>
      <h1 className="mt-2 font-serif text-[clamp(28px,5vw,42px)] font-semibold leading-[1.08] text-foreground">
        Start with the job, not the tool
      </h1>
      <p className="mt-3 max-w-[640px] text-[15px] leading-relaxed text-muted-foreground">
        Every card below opens the right studio with the correct tool and preset already applied — the exact
        size, the KB ceiling, the redaction strength. Nothing uploads; every step runs in your browser.
      </p>
      <ul className="mt-6 grid w-full gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="doors-index-grid">
        {doors.map((door) => (
          <li key={door.id}>
            <Link
              href={doorPageHref(door)}
              className="group flex h-full flex-col rounded-[15px] border border-border bg-card p-4 transition hover:border-primary/50"
              data-testid={`doors-index-${door.id}`}
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
                {door.audience === "pk" ? "Pakistan · " : "Global · "}
                {door.studio === "image" ? "Image Studio" : door.studio === "pdf" ? "PDF" : door.studio === "calc" ? "Calculator" : "Tool"}
              </span>
              <span className="mt-1.5 block font-serif text-[16px] font-semibold leading-snug text-foreground">
                {door.title}
              </span>
              <span className="mt-1.5 block flex-1 text-[12.5px] leading-relaxed text-muted-foreground">{door.short}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary">
                {door.slug ? "Read the job page" : "Open the job"}
                <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

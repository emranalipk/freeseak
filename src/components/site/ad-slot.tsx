import { ADS_ENABLED } from "@/lib/site";

/**
 * v0.3: the reserved ad slot is hidden by default (ADS_ENABLED in
 * src/lib/site.ts). Flip it to true only when an ad network has
 * approved the site — visitors should never see an empty placeholder.
 */
export function AdSlot() {
  if (!ADS_ENABLED) return null;

  return (
    <section
      aria-label="Advertising space"
      className="px-4 py-7 sm:px-6"
    >
      {/* v1.7.0: the dashed surface colours moved into tokens (globals.css
          --slot-*) and the repeating gradient into the .ad-slot-stripes class */}
      <div className="ad-slot-stripes mx-auto flex min-h-[110px] w-full max-w-[1120px] flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.6px] border-dashed border-slot-line text-center">
        <p className="font-display text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground/70">
          Advertisement
        </p>
      </div>
    </section>
  );
}

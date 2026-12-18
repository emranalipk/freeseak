import { gateLabel, type FeatureGate } from "@/lib/feature-gates";

/**
 * FreeSeak — the gate badge (v1.16.08, the owner's first decision).
 *
 * A gated option stays VISIBLE everywhere it used to be advertised —
 * the badge tells the truth instead: "Coming soon" for the workshop
 * tools, "Beta" for the working-but-rough ones. Server-safe (no hooks,
 * no client bundle), so every grid — catalogue, category pages, doors,
 * the Studio landing — renders the same pill from the same word.
 */
export function GateBadge({ gate, testId }: { gate: FeatureGate; testId?: string }) {
  const label = gateLabel(gate);
  if (!label) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.14em] ${
        gate === "beta"
          ? "border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          : "border border-border bg-secondary text-muted-foreground"
      }`}
      data-testid={testId}
      data-gate={gate}
    >
      {label}
    </span>
  );
}

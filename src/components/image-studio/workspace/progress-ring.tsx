"use client";

/**
 * FreeSeak Image Studio — the progress ring (v1.16.04, the master
 * plan's progress system: "circular ring with % in status bar (blue →
 * mint at 100%), cancellable, honest only").
 *
 * HONEST ONLY: the ring never invents a percentage. It renders when a
 * job with a REAL number runs (the batch's done/total, an export's
 * encoded frames), as an indeterminate arc when a job is simply known
 * to be running, and NOT AT ALL for instant operations. At 100% the
 * stroke turns mint (#0D7C67) — the success colour, used for success
 * and nothing else (the plan's palette guardrail).
 *
 * Cancellable: the ring is a button whenever the store can cancel the
 * running job — cancelling is always the person's call, never a
 * surprise.
 */

export interface ProgressRingProps {
  /** 0–100, or null for "running, no honest number yet" */
  percent: number | null;
  /** the aria label explaining WHAT is running */
  label: string;
  /** the ring becomes a cancel button when a handler is given */
  onCancel?: () => void;
  /** 44px touch lane on coarse pointers (the plan's W1) */
  size?: number;
}

export function ProgressRing({ percent, label, onCancel, size = 20 }: ProgressRingProps) {
  const done = percent !== null && percent >= 100;
  const r = (size - 4) / 2;
  const c = 2 * Math.PI * r;
  const stroke = done ? "var(--color-primary)" : "#226ae5";
  const mint = "#0d7c67";

  const ring = (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-border" />
      {percent === null ? (
        /* indeterminate: a quarter arc, sweeping (reduced-motion freezes it) */
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={`${c / 4} ${c}`}
          className="origin-center"
          style={typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? undefined : { animation: "studio-ring-sweep 1.1s linear infinite" }}
        />
      ) : (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={done ? mint : stroke}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={`${(c * percent) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dasharray var(--motion-base) var(--motion-ease)" }}
        />
      )}
    </svg>
  );

  const text = (
    <span className="font-mono text-[11px] tabular-nums text-muted-foreground" aria-hidden>
      {percent === null ? "" : `${Math.min(100, Math.round(percent))}%`}
    </span>
  );

  if (onCancel) {
    return (
      <button
        type="button"
        onClick={onCancel}
        aria-label={`${label} — cancel`}
        title={`${label}${percent !== null ? ` (${Math.round(percent)}%)` : ""} — click to cancel`}
        className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-foreground/80 transition hover:bg-secondary hover:text-foreground"
        data-testid="studio-progress-ring"
      >
        {ring}
        {text}
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-foreground/80" role="status" aria-label={label} data-testid="studio-progress-ring">
      {ring}
      {text}
    </span>
  );
}

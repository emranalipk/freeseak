"use client";

/**
 * FreeSeak — the Help & Guidance framework: the tour runner (v1.16.02,
 * the HELP.docx specification §4 and §8.4).
 *
 * The one overlay that drives workspace tours, area tours, tool tours
 * and guided tutorials: it SPOTLIGHTS the real interface element the
 * current step explains (measured live from a stable data-testid, so
 * responsive layouts simply work) and places the explanation card next
 * to it. Controls per the specification: Next, Back, Skip, Finish,
 * Close — plus Pause/Resume (a minimised pill: the tour is resumable,
 * §4.3) and, for tutorials, Exit. A step indicator ("Step 3 of 8") is
 * always visible.
 *
 * The runner never touches the document and never moves the interface
 * itself — focus (switch tab, select tool, open a panel) is applied by
 * the CONTROLLER before the step renders, which keeps this component
 * studio-agnostic and every interaction undoable and inert.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, SkipForward, X } from "lucide-react";
import type { TourRecord } from "@/lib/help/help-types";

export interface TourRunnerProps {
  tour: TourRecord;
  stepIndex: number;
  onStep: (_index: number) => void;
  onFinish: () => void;
  onSkip: () => void;
}

export function TourRunner({ tour, stepIndex, onStep, onFinish, onSkip }: TourRunnerProps) {
  const [minimised, setMinimised] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const step = tour.steps[Math.min(stepIndex, tour.steps.length - 1)]!;
  const last = stepIndex >= tour.steps.length - 1;

  /* measure the spotlight's target — on entering the step, on resize,
     on scroll; the interface settles (the controller's focus applies
     synchronously through the store) and the box follows it live */
  const measure = useCallback(() => {
    if (!step.target) {
      setRect(null);
      return;
    }
    const el = window.document.querySelector(`[data-testid="${step.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    const b = el.getBoundingClientRect();
    setRect({ top: b.top, left: b.left, width: b.width, height: b.height });
  }, [step.target]);

  /* measure on the next frame (setState stays out of the effect body —
     the lint rule's own advice) and again on every resize/scroll while
     the step is up; the card renders hidden until positioned */
  useLayoutEffect(() => {
    const r = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(r);
  }, [measure, stepIndex]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  /* place the card: below the spotlight when it fits, above otherwise,
     centred when there is no target — always inside the viewport */
  useLayoutEffect(() => {
    if (minimised || !cardRef.current) return;
    const card = cardRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const W = card.width || 360;
    const H = card.height || 220;
    let top: number;
    let left: number;
    if (rect) {
      left = rect.left + rect.width / 2 - W / 2;
      left = Math.min(vw - W - 12, Math.max(12, left));
      const bottom = rect.top + rect.height;
      top = bottom + 12 + H < vh ? bottom + 12 : Math.max(12, rect.top - H - 12);
    } else {
      left = vw / 2 - W / 2;
      top = vh / 2 - H / 2;
    }
    setCardPos({ top, left });
  }, [minimised, rect, stepIndex, step.id]);

  /* the tour banner's live region: a step change announces itself */
  const controls = (
    <div className="flex items-center justify-between gap-2">
      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground" data-testid="tour-step-indicator">
        Step {stepIndex + 1} of {tour.steps.length}
      </span>
      <div className="flex items-center gap-1">
        <TourButton onClick={() => setMinimised(true)} label="Pause the tour (resumable)">
          <Pause className="size-3.5" aria-hidden />
        </TourButton>
        <TourButton onClick={onSkip} label={tour.kind === "tutorial" ? "Exit the tutorial" : "Skip the tour"}>
          <SkipForward className="size-3.5" aria-hidden />
        </TourButton>
      </div>
    </div>
  );

  return (
    <>
      {/* the spotlight: a punched hole over the real element, dimming
          everything else. pointer-events pass through — the tour never
          blocks the interface it is explaining (non-modal guidance) */}
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[60] rounded-[10px] transition-[top,left,width,height] duration-200"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            boxShadow: "0 0 0 2px rgba(34,106,229,0.7), 0 0 0 9999px rgba(2,6,16,0.62)",
          }}
          data-testid="tour-spotlight"
        />
      )}
      {!rect && !minimised && <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] bg-[rgba(2,6,16,0.45)]" />}

      {/* the paused state: a small resumable pill (§4.3) */}
      {minimised ? (
        <button
          type="button"
          onClick={() => setMinimised(false)}
          className="fixed bottom-16 right-4 z-[70] inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-[12px] font-semibold text-foreground shadow-[0_10px_30px_rgba(2,6,16,0.35)]"
          data-testid="tour-resume"
        >
          <Play className="size-3.5 text-primary" aria-hidden />
          Resume — {tour.title}
        </button>
      ) : (
        <div
          ref={cardRef}
          role="region"
          aria-label={`${tour.title}, step ${stepIndex + 1} of ${tour.steps.length}`}
          className="fixed z-[70] w-[min(380px,calc(100vw-24px))] rounded-2xl border border-border bg-card p-4 shadow-[0_24px_60px_rgba(2,6,16,0.45)]"
          style={cardPos ? { top: cardPos.top, left: cardPos.left } : { top: "50%", left: "50%", visibility: "hidden" }}
          data-testid="tour-card"
        >
          {controls}
          <h3 className="mt-2 font-serif text-[18px] font-semibold leading-tight text-foreground">{step.title}</h3>
          <p aria-live="polite" className="mt-1.5 text-[12.5px] leading-relaxed text-foreground/90">
            {step.body}
          </p>
          <div className="mt-3.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onStep(Math.max(0, stepIndex - 1))}
              disabled={stepIndex === 0}
              className="inline-flex items-center gap-1 rounded-[10px] border border-border bg-secondary px-3 py-2 text-[12px] font-semibold text-foreground/80 transition hover:border-primary/40 hover:text-foreground disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (last) onFinish();
                else onStep(stepIndex + 1);
              }}
              className="inline-flex items-center gap-1 rounded-[10px] bg-primary px-3.5 py-2 text-[12px] font-bold text-primary-foreground transition hover:opacity-90"
              data-testid="tour-next"
            >
              {last ? "Finish" : "Next"}
              {last ? <X className="size-3.5" aria-hidden /> : <ChevronRight className="size-3.5" aria-hidden />}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function TourButton({ onClick, label, children }: { onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-7 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground"
    >
      {children}
    </button>
  );
}

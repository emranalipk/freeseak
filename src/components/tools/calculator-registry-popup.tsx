"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calculator as CalculatorIcon, ExternalLink, X } from "lucide-react";
import { toast } from "sonner";
import { CalculatorCore, type UseResultTargets } from "./calculator";
import { popOutSupported, openCalculatorPopOut, type CalcPopOutHandle } from "./calculator-popout";
import { EMPTY_CALC_STATE, type CalcState } from "@/lib/calculator-engine";
import type { SrLang } from "@/lib/punjab-strings";

/* ============================================================================
 * FreeSeak — the Punjab Registry Estimator's quick calculator (v1.16.11)
 * ----------------------------------------------------------------------------
 * Mode 2 of the shared calculator: a floating round button (bottom-right,
 * ONLY on the estimator page) that opens a SIMPLE-mode calculator — a
 * bottom sheet on mobile, a centred dialog on desktop — with a "use
 * result" row that drops the answer straight into Land Value or
 * Construction Value (rounded whole rupees, nothing else touched, no auto
 * calculation, success toast in the site's standard style). A small pop-out
 * icon in the sheet header lets desktop users detach the same calculator
 * into an always-on-top window that keeps the use-result buttons.
 *
 * The engine is the SHARED one (lib/calculator-engine + CalculatorCore
 * mode="simple") — no duplicated maths. Closing and reopening the sheet in
 * the same visit keeps the expression/result: state lives in a ref here,
 * and NOTHING is written to the estimator's localStorage.
 * ========================================================================== */

export interface RegistryCalcLabels {
  open: string;
  title: string;
  close: string;
  popOut: string;
  useLand: string;
  useConstr: string;
  copy: string;
  appliedLand: string;
  appliedConstr: string;
}

export function RegistryCalculator({
  lang,
  labels,
  onUseLand,
  onUseConstr,
}: {
  lang: SrLang;
  labels: RegistryCalcLabels;
  onUseLand: (_value: number) => void;
  onUseConstr: (_value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pipOut, setPipOut] = useState(false);
  /* the calculator's living state — a state mirror, not a ref: the core
     reads it as its initial state on every mount (sheet open / pop-out
     return), so closing and reopening keeps the expression and result */
  const [seed, setSeed] = useState<CalcState>(EMPTY_CALC_STATE);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const pipHandle = useRef<CalcPopOutHandle | null>(null);
  const supported = useMemo(() => popOutSupported(), []);
  const ur = lang === "ur";
  const errorLabel = ur ? "غلطی" : "Error";

  /* close returns focus to the launcher (a11y) */
  const close = useCallback(() => {
    setOpen(false);
    setTimeout(() => fabRef.current?.focus(), 0);
  }, []);

  /* Esc closes the sheet */
  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => panelRef.current?.focus(), 0);
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(t);
    };
  }, [open, close]);

  /* swipe-down on the header area dismisses the mobile sheet */
  const startY = useRef<number | null>(null);
  const onTouchStart = useCallback((ev: React.TouchEvent) => {
    startY.current = ev.touches[0].clientY;
  }, []);
  const onTouchMove = useCallback((ev: React.TouchEvent) => {
    if (startY.current === null || !panelRef.current) return;
    const dy = ev.touches[0].clientY - startY.current;
    if (dy > 0) panelRef.current.style.transform = `translateY(${dy}px)`;
  }, []);
  const onTouchEnd = useCallback(
    (ev: React.TouchEvent) => {
      if (startY.current === null) return;
      const dy = ev.changedTouches[0].clientY - startY.current;
      startY.current = null;
      if (panelRef.current) panelRef.current.style.transform = "";
      if (dy > 80) close();
    },
    [close],
  );

  /* use-result from the SHEET: insert rounded whole rupees, close, toast —
     never auto-runs the registry calculation, never clears other fields */
  const sheetTargets: UseResultTargets = useMemo(
    () => ({
      landLabel: labels.useLand,
      constrLabel: labels.useConstr,
      copyLabel: labels.copy,
      onLand: (v) => {
        onUseLand(v);
        toast.success(labels.appliedLand);
        close();
      },
      onConstr: (v) => {
        onUseConstr(v);
        toast.success(labels.appliedConstr);
        close();
      },
    }),
    [labels, onUseLand, onUseConstr, close],
  );

  /* pop-out from the sheet: the same calculator detaches into the
     always-on-top window and KEEPS the use-result buttons — they act on
     the estimator tab behind; the sheet stays open holding nothing */
  const openPopOut = useCallback(async () => {
    const h = await openCalculatorPopOut({
      lang,
      errorLabel,
      initialState: seed,
      useTargets: {
        landLabel: labels.useLand,
        constrLabel: labels.useConstr,
        copyLabel: labels.copy,
        onLand: (v) => {
          onUseLand(v);
          toast.success(labels.appliedLand);
        },
        onConstr: (v) => {
          onUseConstr(v);
          toast.success(labels.appliedConstr);
        },
      },
      onStateChange: (s) => {
        setSeed(s);
      },
      onClosed: (s) => {
        setSeed(s);
        setPipOut(false);
      },
    });
    if (h) {
      pipHandle.current = h;
      setPipOut(true);
    }
  }, [lang, errorLabel, labels, onUseLand, onUseConstr, seed]);

  return (
    <>
      {/* the floating launcher — bottom-right in BOTH languages (physical
          positioning, not logical, so Urdu does not move it), above content,
          below dialogs and toasts; not draggable, not animated */}
      <button
        ref={fabRef}
        type="button"
        data-testid="registry-calc-fab"
        aria-label={labels.open}
        title={labels.open}
        onClick={() => setOpen(true)}
        className="fixed z-40 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_24px_rgba(0,0,0,0.28)] transition hover:opacity-95"
        style={{
          right: "16px",
          bottom: "calc(16px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <CalculatorIcon className="size-6" aria-hidden />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50">
          {/* dimmed backdrop — tap outside closes; the estimator's scroll
              position and form data are untouched behind it */}
          <div
            className="absolute inset-0 bg-black/50"
            aria-hidden
            onClick={close}
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={labels.title}
            tabIndex={-1}
            dir={ur ? "rtl" : "ltr"}
            data-testid="registry-calc-sheet"
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            className={`absolute inset-x-0 bottom-0 max-h-[68dvh] overflow-y-auto rounded-t-2xl border border-border bg-card shadow-2xl outline-none animate-in slide-in-from-bottom-4 fade-in duration-200 sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[380px] sm:max-h-[82vh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl ${
              ur ? "sr-urdu sr-font" : ""
            }`}
          >
            {/* drag handle (mobile) */}
            <div className="mx-auto mt-2 h-1.5 w-12 shrink-0 rounded-full bg-muted-foreground/30 sm:hidden" aria-hidden />
            <div className="flex items-center gap-2 px-4 pb-1 pt-3 sm:pt-4">
              <CalculatorIcon className="size-4 shrink-0 text-primary" aria-hidden />
              <p className="min-w-0 flex-1 truncate text-[13.5px] font-extrabold text-foreground" data-sr-title>
                {labels.title}
              </p>
              {supported ? (
                <button
                  type="button"
                  data-testid="registry-calc-popout"
                  aria-label={labels.popOut}
                  title={labels.popOut}
                  onClick={openPopOut}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                >
                  <ExternalLink className="size-4" aria-hidden />
                </button>
              ) : null}
              <button
                type="button"
                aria-label={labels.close}
                onClick={close}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="px-4 pb-5 pt-2">
              {pipOut ? (
                <p className="rounded-xl border border-dashed border-border bg-muted/30 px-3 py-4 text-[12.5px] leading-relaxed text-muted-foreground">
                  {ur
                    ? "کیلکولیٹر الگ ونڈو میں کھلا ہے — بند کرنے پر یہاں واپس آ جائے گا۔"
                    : "The calculator is popped out — close the pop-out window and it comes back here with everything intact."}
                </p>
              ) : (
                <CalculatorCore
                  mode="simple"
                  lang={lang}
                  errorLabel={errorLabel}
                  initialState={seed}
                  onStateChange={(s) => {
                    setSeed(s);
                  }}
                  useTargets={sheetTargets}
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

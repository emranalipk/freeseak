"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator as CalculatorIcon,
  Copy,
  History as HistoryIcon,
  Minus,
  SquareRadical,
  Trash2,
  X,
  ExternalLink,
  Check,
  PictureInPicture2,
} from "lucide-react";
import {
  pressKey,
  evaluateExpression,
  formatCalcNumber,
  rawCalcNumber,
  displayExpr,
  usableResult,
  insertCalcValue,
  EMPTY_CALC_STATE,
  CALC_HISTORY_KEY,
  CALC_HISTORY_MAX,
  type CalcState,
  type CalcKey,
} from "@/lib/calculator-engine";
import { popOutSupported, openCalculatorPopOut, type CalcPopOutHandle } from "./calculator-popout";

/* ============================================================================
 * FreeSeak — the shared calculator (v1.16.11)
 * ----------------------------------------------------------------------------
 * ONE component, three modes — the surface decides which feature rows show:
 *
 *   mode="full"    the /tools/calculator page: scientific row, memory,
 *                  history tape (localStorage, on-device only), keyboard,
 *                  copy, pop-out button.
 *   mode="simple"  the registry estimator's popup: + − × ÷ % . ± C ⌫ =,
 *                  copy, and (when useTargets is passed) the "use result"
 *                  row. No memory, no history UI, no localStorage.
 *   mode="popout"  the Document-PiP window: the simple set plus a compact
 *                  history toggle, copy, our own header with minimise
 *                  (pill) + close, and the use-result row when launched
 *                  from the estimator.
 *
 * The maths NEVER lives here — every press goes through lib/calculator-engine
 * (pressKey), so all three surfaces evaluate identically. One calculator,
 * moving house: surfaces hand `initialState` in and receive the final state
 * through `onStateChange` / the pop-out's onClosed.
 * ========================================================================== */

export interface UseResultTargets {
  landLabel: string;
  constrLabel: string;
  copyLabel: string;
  onLand: (_value: number) => void;
  onConstr: (_value: number) => void;
}

export interface CalculatorProps {
  mode: "full" | "simple" | "popout";
  /** Urdu flips label sides and the Nastaliq classes; the display stays LTR */
  lang?: "en" | "ur";
  errorLabel?: string;
  initialState?: CalcState;
  onStateChange?: (_s: CalcState) => void;
  useTargets?: UseResultTargets;
  /* full mode: pop-out launcher */
  showPopOut?: boolean;
  onPopOut?: () => void;
  /* popout mode: our own window chrome */
  onMinimise?: () => void;
  onExpand?: () => void;
  onRequestClose?: () => void;
}

/* ---------- the key button ---------- */

function Key({
  k,
  onPress,
  label,
  children,
  tone = "default",
  wide,
}: {
  k: CalcKey;
  onPress: (_k: CalcKey) => void;
  label: string;
  children: React.ReactNode;
  tone?: "default" | "muted" | "accent";
  wide?: boolean;
}) {
  const tones = {
    default: "bg-card text-foreground hover:bg-muted/70 border-border",
    muted: "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted border-border",
    accent: "bg-primary text-primary-foreground hover:opacity-90 border-transparent",
  };
  return (
    <button
      type="button"
      data-key={k}
      aria-label={label}
      onClick={() => onPress(k)}
      className={`flex h-11 min-h-[44px] items-center justify-center rounded-xl border text-[16px] font-bold shadow-sm transition active:scale-[0.97] ${tones[tone]} ${wide ? "col-span-1" : ""}`}
    >
      {children}
    </button>
  );
}

/* ---------- the shared calculator ---------- */

export function CalculatorCore({
  mode,
  lang = "en",
  errorLabel = "Error",
  initialState,
  onStateChange,
  useTargets,
  showPopOut,
  onPopOut,
  onMinimise,
  onExpand,
  onRequestClose,
}: CalculatorProps) {
  const [state, setState] = useState<CalcState>(() => initialState ?? EMPTY_CALC_STATE);
  const [minimised, setMinimised] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showSci, setShowSci] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const update = useCallback(
    (next: CalcState) => {
      setState(next);
      onStateChange?.(next);
    },
    [onStateChange],
  );

  const press = useCallback((k: CalcKey) => update(pressKey(state, k)), [state, update]);

  /* history persistence — full mode ONLY, on-device localStorage, never
     uploaded. Loaded once after hydration (same tick-late pattern as the
     estimator) so the first paint matches the server output; the save side
     waits for that load so a fresh mount never clobbers stored history. */
  const hydrated = useRef(false);
  useEffect(() => {
    if (mode !== "full") return;
    const t = setTimeout(() => {
      try {
        const raw = localStorage.getItem(CALC_HISTORY_KEY);
        if (raw) {
          const arr = JSON.parse(raw) as CalcState["history"];
          if (Array.isArray(arr) && arr.length) {
            setState((s) => (s.history.length ? s : { ...s, history: arr.slice(0, CALC_HISTORY_MAX) }));
          }
        }
      } catch {
        /* private mode — run without persistence */
      }
      hydrated.current = true;
    }, 0);
    return () => clearTimeout(t);
  }, [mode]);

  useEffect(() => {
    if (mode !== "full" || !hydrated.current) return;
    try {
      localStorage.setItem(CALC_HISTORY_KEY, JSON.stringify(state.history));
    } catch {
      /* ignore */
    }
  }, [mode, state.history]);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  /* keyboard — full mode and the pop-out window; the registry popup is
     touch-first and listens on nothing */
  useEffect(() => {
    if (mode !== "full" && mode !== "popout") return;
    const doc = rootRef.current?.ownerDocument;
    if (!doc) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key;
      let key: CalcKey | null = null;
      if (/^[0-9]$/.test(k)) key = k as CalcKey;
      else if (k === ".") key = ".";
      else if (k === "+" || k === "-") key = k;
      else if (k === "*") key = "*";
      else if (k === "/") key = "/";
      else if (k === "%") key = "%";
      else if (k === "(") key = "(";
      else if (k === ")") key = ")";
      else if (k === "Enter" || k === "=") key = "=";
      else if (k === "Backspace") key = "back";
      else if (k === "Escape" || k === "Delete") key = "C";
      if (!key) return;
      ev.preventDefault();
      press(key);
    };
    doc.addEventListener("keydown", onKey);
    return () => doc.removeEventListener("keydown", onKey);
  }, [mode, press]);

  /* ---------- derived display ---------- */
  const live = state.error ? null : evaluateExpression(state.expr);
  const mainText = state.error
    ? errorLabel
    : live?.ok
      ? formatCalcNumber(live.value)
      : (state.expr.match(/(\d+\.?\d*|π)$/)?.[1] ?? "0");
  const exprText = displayExpr(state.expr);
  const sizeCls =
    mainText.length <= 9 ? "text-4xl" : mainText.length <= 13 ? "text-3xl" : mainText.length <= 17 ? "text-2xl" : "text-xl";
  const usable = usableResult(state);

  const copyResult = useCallback(async () => {
    const value = usableResult(state);
    if (value === null) return;
    try {
      await navigator.clipboard.writeText(rawCalcNumber(value));
    } catch {
      /* clipboard blocked — the flash still confirms intent; value shown on screen */
    }
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1400);
  }, [state]);

  const useLand = useCallback(() => {
    if (usable === null) return;
    useTargets?.onLand(Math.round(usable));
  }, [usable, useTargets]);
  const useConstr = useCallback(() => {
    if (usable === null) return;
    useTargets?.onConstr(Math.round(usable));
  }, [usable, useTargets]);

  /* ---------- the pill (popout, minimised) ---------- */
  if (mode === "popout" && minimised) {
    return (
      <button
        type="button"
        data-testid="calculator-pill"
        aria-label="Expand the calculator"
        onClick={() => {
          setMinimised(false);
          onExpand?.();
        }}
        className="flex h-full w-full items-center gap-2.5 overflow-hidden rounded-xl border border-border bg-card px-3 text-left shadow-inner"
      >
        <CalculatorIcon className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[15px] font-extrabold tabular-nums text-foreground" dir="ltr">
          {mainText}
        </span>
      </button>
    );
  }

  const isUr = lang === "ur";

  return (
    <div
      ref={rootRef}
      data-testid="calculator"
      data-mode={mode}
      dir={isUr ? "rtl" : "ltr"}
      className={`flex w-full flex-col gap-3 ${isUr ? "sr-urdu sr-font" : ""}`}
    >
      {/* our window chrome — popout only (the browser keeps its own title
          bar showing the origin; that is a security rule, not changeable) */}
      {mode === "popout" ? (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-2.5 py-1.5">
          <CalculatorIcon className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="flex-1 truncate text-[12.5px] font-extrabold text-foreground">FreeSeak Calculator</span>
          <button
            type="button"
            aria-label="Minimise to a floating pill"
            title="Minimise"
            onClick={() => {
              setMinimised(true);
              onMinimise?.();
            }}
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <Minus className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Close the pop-out and return the calculation"
            title="Close"
            onClick={() => onRequestClose?.()}
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}

      {/* full-mode utility row */}
      {mode === "full" ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Toggle the history tape"
            aria-expanded={showHistory}
            onClick={() => setShowHistory((v) => !v)}
            className={`flex size-9 items-center justify-center rounded-xl border border-border transition ${showHistory ? "bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground"}`}
          >
            <HistoryIcon className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Toggle the functions row (brackets, square, root, reciprocal, pi)"
            aria-expanded={showSci}
            onClick={() => setShowSci((v) => !v)}
            className={`flex h-9 items-center gap-1.5 rounded-xl border border-border px-2.5 text-[12px] font-bold transition ${showSci ? "bg-primary/10 text-primary" : "bg-card text-muted-foreground hover:text-foreground"}`}
          >
            <SquareRadical className="size-4" aria-hidden /> ƒn
          </button>
          <button
            type="button"
            aria-label="Copy result"
            onClick={copyResult}
            className="ml-auto flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-[12px] font-bold text-muted-foreground transition hover:text-foreground"
          >
            {copied ? <Check className="size-4 text-mint-deep dark:text-mint" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </button>
          {showPopOut ? (
            <button
              type="button"
              data-testid="calculator-popout-btn"
              onClick={onPopOut}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90"
            >
              <PictureInPicture2 className="size-4" aria-hidden /> Pop out
            </button>
          ) : null}
        </div>
      ) : null}

      {/* history tape — full mode inline, popout as a compact panel */}
      {(mode === "full" && showHistory) || (mode === "popout" && showHistory) ? (
        <div className="rounded-xl border border-border bg-muted/30 px-3 py-2" data-testid="calculator-history">
          {state.history.length === 0 ? (
            <p className="py-1.5 text-[12px] text-muted-foreground">
              {lang === "ur" ? "ابھی کوئی حساب نہیں۔" : "Calculations land here — tap one to reuse its result."}
            </p>
          ) : (
            <>
              <div className="max-h-32 overflow-y-auto">
                {state.history.map((h, i) => (
                  <button
                    key={`${h.expr}-${i}`}
                    type="button"
                    onClick={() =>
                      update({ ...state, expr: insertCalcValue(state.expr, rawCalcNumber(h.result)), justEvaluated: false, error: false })
                    }
                    className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-muted/60"
                  >
                    <span className="min-w-0 truncate text-[12px] text-muted-foreground" dir="ltr">
                      {displayExpr(h.expr)} =
                    </span>
                    <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-foreground" dir="ltr">
                      {formatCalcNumber(h.result)}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => update({ ...state, history: [] })}
                className="mt-1.5 flex items-center gap-1.5 text-[11.5px] font-bold text-muted-foreground transition hover:text-destructive"
              >
                <Trash2 className="size-3.5" aria-hidden /> Clear history
              </button>
            </>
          )}
        </div>
      ) : null}

      {/* display — digits and operators stay LTR in every language */}
      <div className="rounded-xl border border-border bg-muted/30 px-3.5 py-2.5" dir="ltr">
        <p className="h-5 truncate text-right text-[13px] font-medium text-muted-foreground" data-testid="calculator-expr">
          {exprText || "\u00A0"}
        </p>
        <p
          className={`mt-0.5 truncate text-right font-extrabold tabular-nums text-foreground ${sizeCls}`}
          data-testid="calculator-main"
          aria-live="polite"
        >
          {mainText}
        </p>
        {state.memory !== null ? (
          <p className="mt-1 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">M</p>
        ) : null}
      </div>

      {/* use-result row — the registry case */}
      {useTargets ? (
        <div className="flex flex-wrap gap-2" data-testid="calculator-use-result">
          <button
            type="button"
            data-testid="calc-use-land"
            disabled={usable === null}
            onClick={useLand}
            className="flex h-10 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-xl bg-secondary px-3 text-[12.5px] font-bold text-navy transition hover:opacity-90 disabled:opacity-40 dark:text-mint"
          >
            {useTargets.landLabel}
          </button>
          <button
            type="button"
            data-testid="calc-use-constr"
            disabled={usable === null}
            onClick={useConstr}
            className="flex h-10 flex-1 min-w-[110px] items-center justify-center gap-1.5 rounded-xl bg-secondary px-3 text-[12.5px] font-bold text-navy transition hover:opacity-90 disabled:opacity-40 dark:text-mint"
          >
            {useTargets.constrLabel}
          </button>
          <button
            type="button"
            disabled={usable === null}
            onClick={copyResult}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[12.5px] font-bold text-foreground transition hover:border-primary disabled:opacity-40"
          >
            {copied ? <Check className="size-3.5 text-mint-deep dark:text-mint" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {useTargets.copyLabel}
          </button>
        </div>
      ) : null}

      {/* scientific row — full mode only, toggleable, deliberately light */}
      {mode === "full" && showSci ? (
        <div className="grid grid-cols-6 gap-1.5">
          <Key k="(" onPress={press} label="Left bracket" tone="muted">(</Key>
          <Key k=")" onPress={press} label="Right bracket" tone="muted">)</Key>
          <Key k="sq" onPress={press} label="Square" tone="muted">x²</Key>
          <Key k="sqrt" onPress={press} label="Square root" tone="muted">√x</Key>
          <Key k="inv" onPress={press} label="Reciprocal" tone="muted">1/x</Key>
          <Key k="pi" onPress={press} label="Pi" tone="muted">π</Key>
        </div>
      ) : null}

      {/* memory row — full mode only */}
      {mode === "full" ? (
        <div className="grid grid-cols-4 gap-2">
          <Key k="mc" onPress={press} label="Memory clear" tone="muted">MC</Key>
          <Key k="mr" onPress={press} label="Memory recall" tone="muted">MR</Key>
          <Key k="m-" onPress={press} label="Subtract from memory" tone="muted">M−</Key>
          <Key k="m+" onPress={press} label="Add to memory" tone="muted">M+</Key>
        </div>
      ) : null}

      {/* the shared keypad — identical rows in every mode */}
      <div className="grid grid-cols-4 gap-2">
        <Key k="C" onPress={press} label="Clear" tone="muted">C</Key>
        <Key k="back" onPress={press} label="Backspace" tone="muted">⌫</Key>
        <Key k="%" onPress={press} label="Percent" tone="muted">%</Key>
        <Key k="/" onPress={press} label="Divided by" tone="muted">÷</Key>

        <Key k="7" onPress={press} label="7">7</Key>
        <Key k="8" onPress={press} label="8">8</Key>
        <Key k="9" onPress={press} label="9">9</Key>
        <Key k="*" onPress={press} label="Times">×</Key>

        <Key k="4" onPress={press} label="4">4</Key>
        <Key k="5" onPress={press} label="5">5</Key>
        <Key k="6" onPress={press} label="6">6</Key>
        <Key k="-" onPress={press} label="Minus">−</Key>

        <Key k="1" onPress={press} label="1">1</Key>
        <Key k="2" onPress={press} label="2">2</Key>
        <Key k="3" onPress={press} label="3">3</Key>
        <Key k="+" onPress={press} label="Plus">+</Key>

        <Key k="±" onPress={press} label="Plus or minus" tone="muted">±</Key>
        <Key k="0" onPress={press} label="0">0</Key>
        <Key k="." onPress={press} label="Decimal point">.</Key>
        <Key k="=" onPress={press} label="Equals" tone="accent">=</Key>
      </div>

      {/* simple-mode copy (the sheet has no utility row) */}
      {mode === "simple" && !useTargets ? (
        <button
          type="button"
          onClick={copyResult}
          disabled={usable === null}
          className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-card text-[12.5px] font-bold text-foreground transition hover:border-primary disabled:opacity-40"
        >
          {copied ? <Check className="size-4 text-mint-deep dark:text-mint" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy result"}
        </button>
      ) : null}
    </div>
  );
}

/* ==========================================================================
 * The /tools/calculator page component — the full surface plus the pop-out
 * state hand-over: opening carries the current expression/result/history
 * into the pop-out window; closing it hands everything back and remounts
 * here (one calculator, moving house — never a copy).
 * ========================================================================== */

const POP_OUT_PLACEHOLDER_KEY = "calculator-pip-out";

export function Calculator() {
  const latest = useRef<CalcState>(EMPTY_CALC_STATE);
  const handle = useRef<CalcPopOutHandle | null>(null);
  const [pipOut, setPipOut] = useState(false);
  const [returned, setReturned] = useState<CalcState | null>(null);
  const [mountKey, setMountKey] = useState(0);
  const supported = useMemo(() => popOutSupported(), []);

  const openPopOut = useCallback(async () => {
    if (pipOut) return;
    const h = await openCalculatorPopOut({
      lang: "en",
      initialState: latest.current,
      onStateChange: (s) => {
        latest.current = s;
      },
      onClosed: (s) => {
        latest.current = s;
        setReturned(s);
        setMountKey((k) => k + 1);
        setPipOut(false);
      },
    });
    if (h) {
      handle.current = h;
      setPipOut(true);
    }
  }, [pipOut]);

  if (pipOut) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6">
        <p className="flex items-center gap-2 text-[13.5px] font-bold text-foreground">
          <ExternalLink className="size-4 text-primary" aria-hidden />
          The calculator is popped out — floating above your work.
        </p>
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          Keep this FreeSeak tab open: closing the tab closes the pop-out too (browser behaviour). Close the pop-out
          window — or press the button below — and the calculation comes back here exactly as you left it.
        </p>
        <button
          type="button"
          data-testid={POP_OUT_PLACEHOLDER_KEY}
          onClick={() => handle.current?.close()}
          className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-[13px] font-bold text-primary-foreground transition hover:opacity-90"
        >
          Bring it back
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[360px]">
      <CalculatorCore
        key={mountKey}
        mode="full"
        initialState={returned ?? undefined}
        onStateChange={(s) => {
          latest.current = s;
        }}
        showPopOut={supported}
        onPopOut={openPopOut}
      />
    </div>
  );
}

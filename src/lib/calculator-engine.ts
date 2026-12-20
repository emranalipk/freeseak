/* ============================================================================
 * FreeSeak — the shared calculator engine (v1.16.11)
 * ----------------------------------------------------------------------------
 * ONE pure maths engine for all three calculator surfaces (main tool, the
 * registry estimator's popup, the pop-out window). No UI, no React, no
 * eval()/Function() — expression state + a tokeniser and a recursive-descent
 * evaluator. The UI never duplicates maths; it only renders what this file
 * returns.
 *
 * EVALUATION RULES (pinned by scripts/test-calculator.ts):
 * - Precedence, not left-to-right: `100 + 50 × 2 = 200` (× ÷ bind tighter
 *   than + −). Brackets (full mode) nest normally.
 * - Percentage is contextual, the way the desktop calculators people already
 *   use behave:
 *     200 + 10%  = 220   (as the whole right side of + or −, % is a share OF
 *                         the left operand: 200 + 200×10/100)
 *     200 − 10%  = 180
 *     200 × 10%  = 20    (inside a × ÷ chain, % is just /100: 200 × 0.1)
 *     50%        = 0.5   (a bare percent term with no left operand is /100)
 *     5,000,000 × 1% = 50,000  (the registry case)
 * - Division by zero is a friendly Error — never NaN, never Infinity.
 * - Float junk is cleaned: 0.1 + 0.2 displays 0.3 (results are rounded to 12
 *   significant digits before anything sees them).
 * - Unclosed brackets are auto-closed at evaluation; `(2+3` = 5.
 * ========================================================================== */

export interface CalcHistoryEntry {
  /** the expression as typed (internal form: * / + - % ( ) π digits .) */
  expr: string;
  result: number;
}

export interface CalcState {
  /** the working expression (internal operators; display maps symbols) */
  expr: string;
  /** true right after "=" — the next digit starts fresh, an operator continues */
  justEvaluated: boolean;
  /** the last evaluation failed (div0 / syntax / range); display shows Error */
  error: boolean;
  /** session memory for M+/M−/MR/MC; null = nothing stored */
  memory: number | null;
  /** on-device history (persistence is the UI's job — full mode only) */
  history: CalcHistoryEntry[];
}

export const EMPTY_CALC_STATE: CalcState = {
  expr: "",
  justEvaluated: false,
  error: false,
  memory: null,
  history: [],
};

export const CALC_HISTORY_MAX = 20;
/** v1.16.11: localStorage key — full mode only; the popup never touches it */
export const CALC_HISTORY_KEY = "freeseak.calc.history.v1";

export type CalcKey =
  | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9"
  | "."
  | "+" | "-" | "*" | "/" | "%"
  | "±" | "C" | "back" | "="
  | "(" | ")"
  | "sq" | "sqrt" | "inv" | "pi"
  | "m+" | "m-" | "mr" | "mc";

/* ------------------------------------------------------------------ */
/* evaluation                                                          */
/* ------------------------------------------------------------------ */

export type CalcOutcome =
  | { ok: true; value: number }
  | { ok: false; reason: "empty" | "syntax" | "div0" | "range" };

/** round float junk away: 12 significant digits, then back to a number */
function clean(n: number): number {
  if (!Number.isFinite(n)) return n;
  return Number(n.toPrecision(12));
}

/** internal sentinel — thrown by the parser, caught at the entry point */
class CalcEvalError extends Error {
  constructor(public reason: "syntax" | "div0") {
    super(reason);
  }
}

/**
 * Tokeniser + recursive-descent evaluator.
 *
 * Grammar (with the % rule from the header comment):
 *   additive := mult (('+'|'-') mult)*   — a bare percent term as the WHOLE
 *              right side of + / − is resolved against the left operand
 *   mult     := factor (('*'|'/') factor)* — % inside the chain is just /100
 *   factor   := ['-']* ( number | 'π' | '(' additive ')' ) '%'* — a trailing
 *              % divides by 100 and raises the pct flag
 */
export function evaluateExpression(raw: string): CalcOutcome {
  const expr = raw.trim();
  if (expr === "") return { ok: false, reason: "empty" };
  /* auto-close brackets the way a forgiving calculator does */
  const opens = (expr.match(/\(/g) ?? []).length;
  const closes = (expr.match(/\)/g) ?? []).length;
  if (opens < closes) return { ok: false, reason: "syntax" };
  const src = expr + ")".repeat(opens - closes);

  try {
    let i = 0;
    const peek = (): string | undefined => src[i];

    function parseFactor(): { value: number; pct: boolean } {
      /* unary minus — at the start, after (, or after an operator */
      let sign = 1;
      while (peek() === "-") {
        sign = -sign;
        i += 1;
      }
      let value: number;
      let pct = false;
      const c = peek();
      if (c === undefined) throw new CalcEvalError("syntax");
      if (c === "π") {
        i += 1;
        value = Math.PI;
      } else if (c === "(") {
        i += 1;
        value = parseAdditive();
        if (peek() !== ")") throw new CalcEvalError("syntax");
        i += 1; // consume )
      } else if (/[0-9.]/.test(c)) {
        let num = "";
        while (i < src.length && /[0-9.]/.test(src[i])) {
          num += src[i];
          i += 1;
        }
        if ((num.match(/\./g) ?? []).length > 1 || num === ".") {
          throw new CalcEvalError("syntax");
        }
        value = parseFloat(num);
      } else {
        throw new CalcEvalError("syntax");
      }
      /* postfix percent(s): 10% → 0.1; the pct flag travels up so the
         additive level can resolve "left + pct" against the left operand */
      while (peek() === "%") {
        value = value / 100;
        pct = true;
        i += 1;
      }
      return { value: clean(sign * value), pct };
    }

    function parseMultiplicative(): { value: number; pctTerm: boolean } {
      const first = parseFactor();
      let { value, pctTerm } = { value: first.value, pctTerm: first.pct };
      while (peek() === "*" || peek() === "/") {
        const op = src[i];
        i += 1;
        const rhs = parseFactor();
        if (op === "*") {
          value = clean(value * rhs.value);
        } else {
          if (rhs.value === 0) throw new CalcEvalError("div0");
          value = clean(value / rhs.value);
        }
        pctTerm = false; // a real operator followed — no longer a bare % term
      }
      return { value, pctTerm };
    }

    function parseAdditive(): number {
      const first = parseMultiplicative();
      let value = first.value;
      while (peek() === "+" || peek() === "-") {
        const op = src[i];
        i += 1;
        const rhs = parseMultiplicative();
        /* THE percentage rule: a bare percent term as the whole right side
           of + / − means "that percent OF the left operand" */
        const rhsValue = rhs.pctTerm ? clean(value * rhs.value) : rhs.value;
        value = op === "+" ? clean(value + rhsValue) : clean(value - rhsValue);
      }
      return value;
    }

    const result = parseAdditive();
    if (i < src.length) throw new CalcEvalError("syntax");
    if (Number.isNaN(result)) return { ok: false, reason: "syntax" };
    if (!Number.isFinite(result)) return { ok: false, reason: "range" };
    return { ok: true, value: clean(result) };
  } catch (err) {
    if (err instanceof CalcEvalError) return { ok: false, reason: err.reason };
    return { ok: false, reason: "syntax" };
  }
}

/* ------------------------------------------------------------------ */
/* display formatting                                                  */
/* ------------------------------------------------------------------ */

/**
 * en-PK display format: comma groups of three (Pakistan's standard
 * grouping), up to 2 decimals for ordinary magnitudes, more precision only
 * when the value is small enough that 2 decimals would hide it entirely.
 * Trailing zeros are trimmed; float junk is cleaned first.
 */
export function formatCalcNumber(n: number): string {
  if (!Number.isFinite(n)) return "Error";
  const v = clean(n);
  if (Object.is(v, -0)) return "0";
  const abs = Math.abs(v);
  if (abs === 0) return "0";
  if (abs >= 1e15) return String(v); // beyond exact integer display — honest exponential
  const groupInt = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = v < 0 ? "-" : "";
  if (abs >= 0.01) {
    /* ≤2 decimals, trailing zeros trimmed ("100.00" → "100", "0.30" → "0.3") */
    let fixed = abs.toFixed(2);
    if (fixed.includes(".")) fixed = fixed.replace(/0+$/, "").replace(/\.$/, "");
    const [int, frac] = fixed.split(".");
    return sign + groupInt(int) + (frac ? `.${frac}` : "");
  }
  /* small values: keep ~6 significant digits instead of collapsing to 0 */
  const decimals = Math.min(10, Math.ceil(-Math.log10(abs)) + 5);
  const fixed = abs.toFixed(decimals).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  const [int, frac] = fixed.split(".");
  return sign + groupInt(int) + (frac ? `.${frac}` : "");
}

/** the plain number for copy / "use result" / internal continuation — no commas */
export function rawCalcNumber(n: number): string {
  const v = clean(n);
  return String(Object.is(v, -0) ? 0 : v);
}

/** internal expression → human display (× ÷ − symbols, padded operators) */
export function displayExpr(expr: string): string {
  return expr
    .replace(/\*/g, " × ")
    .replace(/\//g, " ÷ ")
    .replace(/\+/g, " + ")
    .replace(/(?<=[\d)%π])-/g, " − ")
    .trim();
}

/* ------------------------------------------------------------------ */
/* the key press state machine (pure)                                  */
/* ------------------------------------------------------------------ */

const MAX_EXPR = 120;
const MAX_TOKEN = 15;
const trailingNumber = (e: string): string | null => e.match(/(\d+\.?\d*|π)$/)?.[1] ?? null;
const endsWithOperator = (e: string): boolean => /[+*/-]$/.test(e);

function openCount(e: string): number {
  return (e.match(/\(/g) ?? []).length - (e.match(/\)/g) ?? []).length;
}

function pushHistory(state: CalcState, expr: string, value: number): CalcState {
  const prev = state.history[0];
  if (prev && prev.expr === expr && prev.result === value) return state;
  return { ...state, history: [{ expr, result: value }, ...state.history].slice(0, CALC_HISTORY_MAX) };
}

/** replace the trailing number token (MR / history reuse) */
function replaceTrailingNumber(e: string, raw: string): string {
  const t = trailingNumber(e);
  if (t) return e.slice(0, e.length - t.length) + raw;
  if (/\)$/.test(e)) return e + "*" + raw; // after a bracket: multiply, don't concatenate
  return e + raw;
}

/** insert a raw value as the current entry — history reuse and MR share the rule */
export function insertCalcValue(e: string, raw: string): string {
  return replaceTrailingNumber(e, raw);
}

/**
 * ± toggles the sign of the current entry:
 *   "" ↔ "-"      "5+" ↔ "5+-"      "5+3" ↔ "5+(-3)"      "5" ↔ "-5"
 *   after "=" the expression IS the result, so its leading sign flips
 */
function toggleSignExpr(e: string): string {
  if (e === "") return "-";
  if (e === "-") return "";
  const wrapped = e.match(/\(-(\d+\.?\d*|π)\)$/); // 5+(-3) → 5+3
  if (wrapped) return e.slice(0, e.length - wrapped[0].length) + wrapped[1];
  if (/[+*/(]-$/.test(e)) return e.slice(0, -1); // 5+- → 5+
  if (/[+*/(]$/.test(e) || /^-$/.test(e)) return e + "-"; // 5+ → 5+-
  const t = trailingNumber(e);
  if (!t) return e;
  const before = e.slice(0, e.length - t.length);
  if (before === "" || before === "-") return e.startsWith("-") ? e.slice(1) : "-" + e;
  return before + "(-" + t + ")"; // 5+3 → 5+(-3)
}

/** the shared key handler — one engine, three surfaces, no duplicated maths */
export function pressKey(state: CalcState, key: CalcKey): CalcState {
  const e = state.expr;
  const reset = (): CalcState => ({ ...EMPTY_CALC_STATE, memory: state.memory, history: state.history });
  const fresh = (): CalcState => ({ ...state, expr: "", justEvaluated: false, error: false });

  /* error recovery: any entry key starts over; C/back clears */
  if (state.error && key !== "C" && key !== "back") return fresh();

  if (key === "C") return reset();

  if (key === "back") {
    if (state.error) return reset();
    return { ...state, expr: e.slice(0, -1), justEvaluated: false };
  }

  if (key === "=") {
    const out = evaluateExpression(e);
    if (!out.ok) return { ...state, error: true };
    const withHist = pushHistory(state, e, out.value);
    return { ...withHist, expr: rawCalcNumber(out.value), justEvaluated: true, error: false };
  }

  /* instant unary operations (full mode): apply to the evaluated current
     value — "8+1" then √x gives 3, exactly like the desktop calculators */
  if (key === "sq" || key === "sqrt" || key === "inv") {
    const out = evaluateExpression(e);
    if (!out.ok) return state; // not evaluable — ignore, don't invent
    const v = out.value;
    if (key === "sq") return { ...state, expr: rawCalcNumber(v * v), justEvaluated: true, error: false };
    if (key === "sqrt") {
      if (v < 0) return { ...state, error: true };
      return { ...state, expr: rawCalcNumber(Math.sqrt(v)), justEvaluated: true, error: false };
    }
    /* inv */
    if (v === 0) return { ...state, error: true };
    return { ...state, expr: rawCalcNumber(1 / v), justEvaluated: true, error: false };
  }

  if (key === "mc") return { ...state, memory: null };

  if (key === "m+" || key === "m-") {
    const out = evaluateExpression(e);
    if (!out.ok) return state;
    const mem = (state.memory ?? 0) + (key === "m+" ? out.value : -out.value);
    /* M+/M− finalise the entry (like "="): the next digit starts a fresh
       number instead of growing the one that was just banked */
    return { ...state, memory: clean(mem), expr: rawCalcNumber(out.value), justEvaluated: true };
  }

  if (key === "mr") {
    if (state.memory === null) return state;
    if (state.justEvaluated) return { ...state, expr: rawCalcNumber(state.memory), justEvaluated: false };
    return { ...state, expr: replaceTrailingNumber(e, rawCalcNumber(state.memory)) };
  }

  if (key === "±") return { ...state, expr: toggleSignExpr(e), justEvaluated: false, error: false };

  if (key === ".") {
    if (state.justEvaluated) return { ...state, expr: "0.", justEvaluated: false };
    const t = trailingNumber(e);
    if (t && t.includes(".")) return state; // one dot per number
    if (t) return { ...state, expr: e + "." };
    if (e === "" || endsWithOperator(e) || e.endsWith("(")) return { ...state, expr: e + "0." };
    return state;
  }

  if (/[0-9]/.test(key)) {
    if (state.justEvaluated) return { ...state, expr: key, justEvaluated: false };
    const t = trailingNumber(e);
    if (t && t.length >= MAX_TOKEN) return state; // keep numbers honest
    if (e.length >= MAX_EXPR) return state;
    if (t === "0") return { ...state, expr: e.slice(0, -1) + key }; // "05" → "5"
    if (/\)$/.test(e)) return { ...state, expr: e + "*" + key }; // )5 → )×5
    return { ...state, expr: e + key };
  }

  if (key === "pi") {
    if (state.justEvaluated) return { ...state, expr: "π", justEvaluated: false };
    if (trailingNumber(e)) return { ...state, expr: e + "*π" }; // 5π → 5×π
    if (e === "" || endsWithOperator(e) || e.endsWith("(")) return { ...state, expr: e + "π" };
    return state;
  }

  if (key === "(") {
    if (state.justEvaluated) return { ...state, expr: "(", justEvaluated: false };
    if (trailingNumber(e)) return { ...state, expr: e + "*(" }; // 5( → 5×(
    if (e.length >= MAX_EXPR) return state;
    return { ...state, expr: e + "(" };
  }

  if (key === ")") {
    if (openCount(e) <= 0) return state;
    if (endsWithOperator(e) || e.endsWith("(")) return state; // never close into nothing
    return { ...state, expr: e + ")", justEvaluated: false };
  }

  if (key === "%") {
    if (!trailingNumber(e)) return state; // % follows a value, never an operator
    return { ...state, expr: e + "%", justEvaluated: false };
  }

  /* + - * / */
  if (e === "") {
    if (key !== "-") return state; // only a leading minus may start
    return { ...state, expr: "-", justEvaluated: false, error: false };
  }
  if (state.justEvaluated) return { ...state, expr: e + key, justEvaluated: false };
  if (endsWithOperator(e)) return { ...state, expr: e.slice(0, -1) + key }; // replace the operator
  if (e.endsWith("(") && key !== "-") return state; // nothing to add after (
  return { ...state, expr: e + key };
}

/** is there a usable positive result for the "use result" / copy actions? */
export function usableResult(state: CalcState): number | null {
  if (state.error) return null;
  const out = evaluateExpression(state.expr);
  return out.ok && out.value > 0 ? out.value : null;
}

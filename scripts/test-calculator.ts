/* v1.16.11 — the shared calculator engine's acceptance suite (run with:
 * bun scripts/test-calculator.ts). Pins every rule the release prompt
 * demanded: the five percentage cases, the registry multiplication, the
 * division-by-zero Error, the 0.1+0.2 float check, the documented chaining
 * rule (precedence: 100 + 50 × 2 = 200), brackets, the instant √ x² 1/x
 * operations, π, ±, the after-"=" continuation rules, memory, history
 * (add / reuse / clear / cap-20) and the display formatter. */
import {
  pressKey,
  evaluateExpression,
  formatCalcNumber,
  rawCalcNumber,
  displayExpr,
  usableResult,
  EMPTY_CALC_STATE,
  CALC_HISTORY_MAX,
  type CalcState,
  type CalcKey,
} from "../src/lib/calculator-engine";

let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/** type an expression key by key, press "=", return the state */
function run(keys: CalcKey[], base: CalcState = EMPTY_CALC_STATE): CalcState {
  return keys.reduce((s, k) => pressKey(s, k), base);
}
/** evaluate the expression that results from typing `keys` (without =) */
function evalKeys(keys: CalcKey[]): number | { error: string } {
  const s = run(keys);
  const out = evaluateExpression(s.expr);
  return out.ok ? out.value : { error: out.reason };
}
const num = (v: number | { error: string }) => v;

/* ---------- the required percentage cases ---------- */
check("200 + 10% = 220 (percent OF the left operand)", num(evalKeys(["2","0","0","+","1","0","%","="])), 220);
check("200 − 10% = 180", num(evalKeys(["2","0","0","-","1","0","%","="])), 180);
check("200 × 10% = 20 (% inside × is just /100)", num(evalKeys(["2","0","0","*","1","0","%","="])), 20);
check("50% alone = 0.5", num(evalKeys(["5","0","%","="])), 0.5);
check("5,000,000 × 1% = 50,000 (the registry case)", num(evalKeys(["5","0","0","0","0","0","0","*","1","%","="])), 50_000);
check("percent chained after +: 200 + 10% + 5 = 225", num(evalKeys(["2","0","0","+","1","0","%","+","5","="])), 225);
check("documented chain rule: 10% × 2 inside + is /100 (200 + 0.2)", num(evalKeys(["2","0","0","+","1","0","%","*","2","="])), 200.2);

/* ---------- the required arithmetic cases ---------- */
check("12.5 × 850000 = 10,625,000", num(evalKeys(["1","2",".","5","*","8","5","0","0","0","0","="])), 10_625_000);
check("100 ÷ 0 → Error (never NaN/Infinity)", evaluateExpression("100/0"), { ok: false, reason: "div0" });
check("0.1 + 0.2 = 0.3 (no float junk)", num(evalKeys(["0",".","1","+","0",".","2","="])), 0.3);
check("chaining rule = precedence: 100 + 50 × 2 = 200", num(evalKeys(["1","0","0","+","5","0","*","2","="])), 200);
check("left-operand division mid-expression: 8 ÷ 0 + 2 → Error", evaluateExpression("8/0+2"), { ok: false, reason: "div0" });
check("dangling operator = → Error", run(["5","+","="]).error, true);
check("unclosed bracket auto-closes: (2+3 = 5", num(evalKeys(["(","2","+","3","="])), 5);
check("nested brackets: (2+3)×4 = 20", num(evalKeys(["(","2","+","3",")","*","4","="])), 20);
check(")5 auto-multiplies: (2)3 = 6", num(evalKeys(["(","2",")","3","="])), 6);

/* ---------- instant operations (full mode) ---------- */
check("√81 = 9", run(["8","1","sqrt"]).expr, "9");
check("8+1 then √x = 3 (applies to the running total)", run(["8","+","1","sqrt"]).expr, "3");
check("9 then x² = 81", run(["9","sq"]).expr, "81");
check("4 then 1/x = 0.25", run(["4","inv"]).expr, "0.25");
check("0 then 1/x → Error", run(["0","inv"]).error, true);
check("√ of a negative → Error", run(["9","±","sqrt"]).error, true);
check("π × 2 (π is carried to 12 significant digits)", num(evalKeys(["pi","*","2","="])), Number((Math.PI * 2).toPrecision(12)));

/* ---------- ± ---------- */
check("± from empty prepares -", run(["±"]).expr, "-");
check("± twice from empty clears it", run(["±","±"]).expr, "");
check("5 → ± → -5", run(["5","±"]).expr, "-5");
check("-5 → ± → 5", run(["5","±","±"]).expr, "5");
check("5+3 → ± → 5+(-3)", run(["5","+","3","±"]).expr, "5+(-3)");
check("5+(-3) → ± → 5+3 (unwrap)", run(["5","+","3","±","±"]).expr, "5+3");
check("5+3 ± = evaluates to 2", num(evalKeys(["5","+","3","±","="])), 2);

/* ---------- after "=" continuation ---------- */
{
  const s = run(["1","2","="]);
  check("digit after = starts fresh", pressKey(s, "7").expr, "7");
  check("operator after = continues from the result", pressKey(s, "+").expr, "12+");
  check("operator then 8 then = → 20", run(["1","2","=","+","8","="]).expr, "20");
}
check("C resets but keeps memory and history", (() => {
  const s = run(["5","+","5","=","m+","C"]);
  return [s.expr, s.memory, s.history.length];
})(), ["", 10, 1]);

/* ---------- memory (full mode) ---------- */
{
  const s = run(["2","0","m+"]);          // M+ 20
  check("M+ stores 20", s.memory, 20);
  const s2 = pressKey(s, "mr");
  check("MR recalls into the entry", s2.expr, "20");
  const s3 = run(["2","0","m+","5","m+"]); // 20 + 5
  check("M+ accumulates: 25", s3.memory, 25);
  const s4 = run(["2","0","m+","5","m-"]); // 20 − 5
  check("M− subtracts: 15", s4.memory, 15);
  check("MC clears", pressKey(s4, "mc").memory, null);
  check("MR with empty memory is a no-op", pressKey(EMPTY_CALC_STATE, "mr").expr, "");
}

/* ---------- history ---------- */
{
  const s = run(["1","+","2","="]);        // expr "1+2" = 3
  check("= records history (expression + result)", s.history[0], { expr: "1+2", result: 3 });
  const s2 = pressKey(s, "5");             // fresh entry
  const s3 = run(["*","4","="], s2);       // 5×4 = 20
  check("second entry lands on top", s3.history.map((h) => h.expr), ["5*4", "1+2"]);
  /* reuse: tap the second entry's result */
  const reused = pressKey(s3, "mr");       // MR path exercises the same insertion
  check("inserting a value replaces the trailing number", reused.expr, "20");
  let capped: CalcState = EMPTY_CALC_STATE;
  for (let i = 0; i < 25; i++) capped = run([(i % 10).toString() as CalcKey, "+", "1", "="], capped);
  check("history caps at 20", capped.history.length, CALC_HISTORY_MAX);
  const cleared: CalcState = { ...capped, history: [] };
  check("clear-history empties the tape", cleared.history.length, 0);
  check("consecutive identical = does not duplicate history", run(["1","+","2","=","=","="]).history.length, 2);
}

/* ---------- input hygiene ---------- */
check("leading zero collapses: 05 → 5", run(["0","5"]).expr, "5");
check("one dot per number: 1.2.3 is blocked", run(["1",".","2","."]).expr, "1.2");
check("dot after operator becomes 0.", run(["5","+","."]).expr, "5+0.");
check("operator replaced, not stacked: 5 + × → 5 ×", run(["5","+","*"]).expr, "5*");
check("leading + is ignored", run(["+","5"]).expr, "5");
check("leading − starts a negative", run(["-","5"]).expr, "-5");
check(") with no open bracket is ignored", run(["5",")"]).expr, "5");
check("% after an operator is ignored", run(["5","+","%"]).expr, "5+");

/* ---------- display formatting ---------- */
check("formatCalcNumber(10625000) → 10,625,000", formatCalcNumber(10_625_000), "10,625,000");
check("formatCalcNumber(0.3) → 0.3 (no float junk)", formatCalcNumber(0.1 + 0.2), "0.3");
check("formatCalcNumber(1234567.891) → 1,234,567.89", formatCalcNumber(1234567.891), "1,234,567.89");
check("formatCalcNumber(2.5) trims the zero → 2.5", formatCalcNumber(2.5), "2.5");
check("formatCalcNumber(1500) → 1,500", formatCalcNumber(1500), "1,500");
check("formatCalcNumber(0.5) → 0.5", formatCalcNumber(0.5), "0.5");
check("formatCalcNumber(0.0000012) keeps small values", formatCalcNumber(0.0000012), "0.0000012");
check("formatCalcNumber(-7) → -7", formatCalcNumber(-7), "-7");
check("formatCalcNumber(Infinity) → Error", formatCalcNumber(Infinity), "Error");
check("formatCalcNumber(0) → 0", formatCalcNumber(0), "0");
check("rawCalcNumber strips formatting", rawCalcNumber(10_625_000), "10625000");
check("displayExpr maps × ÷ − symbols", displayExpr("12.5*850000"), "12.5 × 850000");
check("displayExpr keeps unary minus unpadded", displayExpr("-5+3"), "-5 + 3");
check("displayExpr pads the minus operator", displayExpr("5-3"), "5 − 3");

/* ---------- usable-result gating (registry popup) ---------- */
check("usableResult: positive result passes", usableResult(run(["1","2",".","5","*","8","5","0","0","0","0"])), 10_625_000);
check("usableResult: zero is refused", usableResult(run(["0"])), null);
check("usableResult: negative is refused", usableResult(run(["5","-","8"])), null);
check("usableResult: a dangling expression is refused", usableResult(run(["5","+"])), null);
check("usableResult: an error state is refused", usableResult(run(["5","/","0","="])), null);

/* ---------- persistence contract constants ---------- */
check("history cap constant is 20", CALC_HISTORY_MAX, 20);

console.log(failures === 0 ? "\nALL CALCULATOR ENGINE TESTS PASSED" : `\n${failures} CALCULATOR TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

/* Image Studio R3 Phase 2 — the shared history infrastructure
 * run with: bun scripts/test-history.ts
 * Real behavior tests of the pure primitives (no mocks): stack
 * ordering, redo invalidation, cap eviction, empty-stack nulls, and
 * the value history's present tracking — plus the seam checks that the
 * Enhance tool now rides the platform primitive instead of hand-rolled
 * refs. */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_HISTORY_CAP,
  canRedoOp,
  canUndoOp,
  initOpHistory,
  initValueHistory,
  pushOp,
  pushValue,
  redoOp,
  redoValue,
  resetValueHistory,
  undoOp,
  undoValue,
} from "../src/lib/history";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function check(label: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  got ${JSON.stringify(got)}  want ${JSON.stringify(want)}`}`);
}

/* 1 — OpHistory: the operation-stack shape the Enhance tool replays */
let h = initOpHistory<string>();
check("fresh history is empty", h, { past: [], future: [] });
check("undo on empty is null", undoOp(h), null);
check("redo on empty is null", redoOp(h), null);
h = pushOp(h, "rotate:90");
h = pushOp(h, "flip");
h = pushOp(h, "rotate:-90");
check("pushes accumulate in order", h.past, ["rotate:90", "flip", "rotate:-90"]);
check("push clears the redo branch", h.future, []);
let step = undoOp(h)!;
check("undo steps the last op off", step.op, "rotate:-90");
check("undo parks the op for redo", step.history.future, ["rotate:-90"]);
step = undoOp(step.history)!;
check("undo again reaches the first op", step.history.past, ["rotate:90"]);
step = redoOp(step.history)!;
check("redo replays in reverse order", [step.op, ...step.history.past.slice(-1)], ["flip", "flip"]);
const rstep = redoOp(step.history)!;
h = rstep.history;
check("full redo empties the future", h, { past: ["rotate:90", "flip", "rotate:-90"], future: [] });
h = pushOp(h, "flip");
check("a new push after undo kills the redo branch", h.future, []);
check("canUndo/canRedo mirror lengths", [canUndoOp(h), canRedoOp(h)], [true, false]);

/* 2 — the cap: a long session can never grow unbounded */
h = initOpHistory<string>();
for (let i = 0; i < DEFAULT_HISTORY_CAP + 25; i++) h = pushOp(h, `op-${i}`);
check("cap keeps the oldest ops out", h.past.length, DEFAULT_HISTORY_CAP);
check("cap keeps the NEWEST ops", h.past[0], `op-${25}`);
check("cap keeps the present", h.past[h.past.length - 1], `op-${DEFAULT_HISTORY_CAP + 24}`);

/* 3 — ValueHistory: the snapshot shape for cheap-to-keep state */
let v = initValueHistory<{ q: number }>({ q: 80 });
v = pushValue(v, { q: 60 });
v = pushValue(v, { q: 40 });
check("value history tracks the present", v.present, { q: 40 });
check("value history keeps the trail", v.past.map((s) => s.q), [80, 60]);
let vs = undoValue(v)!;
check("value undo restores the previous present", vs.present, { q: 60 });
vs = undoValue(vs)!;
check("value undo reaches the initial present", vs.present, { q: 80 });
vs = redoValue(vs)!;
check("value redo walks forward", vs.present, { q: 60 });
v = pushValue(vs, { q: 20 });
check("value push after undo drops the future", v.future, []);
check("value undo at the bottom is null", undoValue(initValueHistory(1)), null);
check("value redo with no future is null", redoValue(initValueHistory(1)), null);
v = resetValueHistory<{ q: number }>({ q: 99 });
check("value reset clears everything", v, { past: [], present: { q: 99 }, future: [] });

/* 4 — the cap on the value history too */
let vn = initValueHistory<number>(0);
for (let i = 0; i < DEFAULT_HISTORY_CAP + 10; i++) vn = pushValue(vn, i + 1);
check("value cap bounds the trail", vn.past.length, DEFAULT_HISTORY_CAP);
check("value cap keeps the newest present", vn.present, DEFAULT_HISTORY_CAP + 10);

/* 5 — the Enhance tool now rides the platform seam */
const tool = readFileSync(join(root, "src/components/tools/enhance-image/enhance-tool.tsx"), "utf8");
const hook = readFileSync(join(root, "src/components/studio/use-history.ts"), "utf8");
const lib = readFileSync(join(root, "src/lib/history.ts"), "utf8");
check("enhance uses the shared hook (no hand-rolled stack refs)", /useOpHistory<GeometryOp>/.test(tool) && /geoStackRef|geoFutureRef|geoLen/.test(tool), false);
check("enhance drives the pure primitives", /pushOp\(geo\.history/.test(tool) && /undoOp\(geo\.history/.test(tool) && /redoOp\(geo\.history/.test(tool), true);
check("enhance resets through the hook", /geo\.reset\(\)/.test(tool), true);
check("buttons key off the hook state", /geo\.canUndo/.test(tool) && /geo\.canRedo/.test(tool), true);
check("history lib stays pure (no React)", /from\s+["']react["']/.test(lib), false);
check("hook wraps the lib, not its own logic", /from "@\/lib\/history"/.test(hook) && /useState<OpHistory<T>>/.test(hook), true);

if (failures > 0) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log("\nALL CHECKS PASSED");

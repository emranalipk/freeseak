/**
 * FreeSeak Image Studio — the shared history/undo infrastructure.
 *
 * v1.12.0 (Image Studio R3, Phase 2): the two shapes every tool needs,
 * as pure functions so engines and tests can use them without React:
 *
 * - OpHistory<T>: an undo/redo stack of OPERATIONS whose present state
 *   the owner derives (replay, re-render, re-query). This is the
 *   non-destructive pattern — the Enhance tool replays its geometry ops
 *   on pristine pixels, so undo can never accumulate loss.
 * - ValueHistory<T>: the classic snapshot stack that OWNS the present
 *   value — for tools whose state is cheap to keep (adjustment
 *   sliders, text, settings).
 *
 * Both cap their growth (DEFAULT_HISTORY_CAP) so a long session can
 * never grow memory without bound. The React bindings live in
 * src/components/studio/use-history.ts; this module stays pure.
 */

/** the history grows no further back than this many entries */
export const DEFAULT_HISTORY_CAP = 100;

/** operations applied so far (oldest first) + operations undone (for redo) */
export interface OpHistory<T> {
  past: T[];
  future: T[];
}

export function initOpHistory<T>(): OpHistory<T> {
  return { past: [], future: [] };
}

/** apply a new operation: it lands on the stack and every redo dies */
export function pushOp<T>(history: OpHistory<T>, op: T, cap: number = DEFAULT_HISTORY_CAP): OpHistory<T> {
  const past = [...history.past, op];
  return { past: past.length > cap ? past.slice(past.length - cap) : past, future: [] };
}

/** step one operation back — null when there is nothing to undo */
export function undoOp<T>(history: OpHistory<T>): { history: OpHistory<T>; op: T } | null {
  if (history.past.length === 0) return null;
  const op = history.past[history.past.length - 1]!;
  return {
    history: { past: history.past.slice(0, -1), future: [...history.future, op] },
    op,
  };
}

/** step one operation forward — null when there is nothing to redo */
export function redoOp<T>(history: OpHistory<T>): { history: OpHistory<T>; op: T } | null {
  if (history.future.length === 0) return null;
  const op = history.future[history.future.length - 1]!;
  return {
    history: { past: [...history.past, op], future: history.future.slice(0, -1) },
    op,
  };
}

export function canUndoOp<T>(history: OpHistory<T>): boolean {
  return history.past.length > 0;
}

export function canRedoOp<T>(history: OpHistory<T>): boolean {
  return history.future.length > 0;
}

/** a snapshot history that owns the present value */
export interface ValueHistory<T> {
  past: T[];
  present: T;
  future: T[];
}

export function initValueHistory<T>(present: T): ValueHistory<T> {
  return { past: [], present, future: [] };
}

/** commit a new present: the old one joins the undo stack, redo dies */
export function pushValue<T>(
  history: ValueHistory<T>,
  present: T,
  cap: number = DEFAULT_HISTORY_CAP,
): ValueHistory<T> {
  const past = [...history.past, history.present];
  return { past: past.length > cap ? past.slice(past.length - cap) : past, present, future: [] };
}

export function undoValue<T>(history: ValueHistory<T>): ValueHistory<T> | null {
  if (history.past.length === 0) return null;
  return {
    past: history.past.slice(0, -1),
    present: history.past[history.past.length - 1]!,
    future: [history.present, ...history.future],
  };
}

export function redoValue<T>(history: ValueHistory<T>): ValueHistory<T> | null {
  if (history.future.length === 0) return null;
  return {
    past: [...history.past, history.present],
    present: history.future[0]!,
    future: history.future.slice(1),
  };
}

/** jump the value history to a brand-new present with empty stacks */
export function resetValueHistory<T>(present: T): ValueHistory<T> {
  return initValueHistory(present);
}

export function canUndoValue<T>(history: ValueHistory<T>): boolean {
  return history.past.length > 0;
}

export function canRedoValue<T>(history: ValueHistory<T>): boolean {
  return history.future.length > 0;
}

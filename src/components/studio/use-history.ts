/**
 * FreeSeak Image Studio — React bindings for the shared history
 * primitives (src/lib/history.ts, which stays pure and testable).
 *
 * v1.12.0 (Image Studio R3, Phase 2): the studio platform ships ONE
 * undo/redo seam. Tools that replay operations (Enhance's non-destructive
 * geometry) use useOpHistory and drive it with the pure pushOp/undoOp/
 * redoOp functions so a long async commit can flip the whole stack
 * atomically. Tools that snapshot cheap values can adopt a value history
 * built on the same primitives later — the library is already tested.
 */
import { useCallback, useState } from "react";
import { initOpHistory, type OpHistory } from "@/lib/history";

/** owns an operation stack for a tool; drive it with the pure functions
 * from @/lib/history (pushOp/undoOp/redoOp) so derived states commit
 * atomically after async work */
export function useOpHistory<T>() {
  const [history, setHistory] = useState<OpHistory<T>>(() => initOpHistory<T>());
  const reset = useCallback(() => setHistory(initOpHistory<T>()), []);
  return {
    history,
    setHistory,
    reset,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}

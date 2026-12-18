"use client";

/**
 * FreeSeak Image Studio — the tool gate hook (v1.16.08, the feature
 * gates' UI side). One read for every panel that lists a tool: the
 * gate, whether it OPENS for this visitor (the owner's preview counts),
 * and the badge text it shows. Pure logic stays in feature-gates.ts —
 * this only joins it to the owner session's reactive state.
 */

import { studioToolGate, gateAllows, gateLabel, type FeatureGate } from "@/lib/feature-gates";
import { useOwnerMode } from "./owner-mode";

export interface ToolGateView {
  gate: FeatureGate;
  /** the entrance opens for this visitor (live, beta, or owner preview) */
  open: boolean;
  /** "Coming soon" / "Beta" — null when no badge is due */
  badge: string | null;
}

export function useToolGate(toolId: string): ToolGateView {
  const unlocked = useOwnerMode((s) => s.unlocked);
  const gate = studioToolGate(toolId);
  return { gate, open: gateAllows(gate, unlocked), badge: gateLabel(gate) };
}

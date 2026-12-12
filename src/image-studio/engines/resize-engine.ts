/**
 * FreeSeak Image Studio — the resize engine (v1.14.0, foundation phase).
 *
 * The dimension/fit maths extracted VERBATIM from the classic Image
 * Resizer component (the M4-B inventory and the directive's section
 * 3.2 both flagged it as component-local). One source of truth now
 * serves the classic tool and the Studio's Resize layer; the behaviour
 * is pinned by scripts/test-studio-engines.ts. The only structural
 * change: the tool's string inputs are parsed by the CALLER — the
 * engine works on numbers, the caller keeps its inputs.
 *
 * Pure functions — no React, no canvas, no DOM.
 */

export type ResizeMode = "percentage" | "oneSide" | "exact" | "fit" | "preset";

export interface ResizeTargetInput {
  mode: ResizeMode;
  /** percentage mode, 1-1000 */
  percent: number;
  /** oneSide mode */
  side: "w" | "h";
  sidePx: number;
  /** exact mode */
  exactW: number;
  exactH: number;
  /** exact mode: cover-crop to the exact size instead of stretching */
  keepAspect: boolean;
  /** fit mode */
  fitW: number;
  fitH: number;
  /** preset mode — the caller resolves its preset table to w/h */
  presetW: number;
  presetH: number;
  allowEnlarging: boolean;
}

export interface TargetDims {
  width: number;
  height: number;
  /** "stretch" scales the pixels, "cover" centre-crops to the exact size */
  fit: "stretch" | "cover";
  suffix: string;
  /** true when the request would enlarge the image and enlarging is off */
  skip: boolean;
  /** the honest user-facing note the classic tool shows */
  note?: string;
}

export function computeResizeTarget(w: number, h: number, input: ResizeTargetInput): TargetDims {
  const { allowEnlarging } = input;
  if (input.mode === "percentage") {
    const tw = Math.max(1, Math.round((w * input.percent) / 100));
    const th = Math.max(1, Math.round((h * input.percent) / 100));
    const enlarged = tw > w || th > h;
    return {
      width: tw,
      height: th,
      fit: "stretch",
      suffix: `-${input.percent}pct`,
      skip: enlarged && !allowEnlarging,
      note: enlarged
        ? allowEnlarging
          ? "Enlarged — small images may soften when scaled up."
          : `Already ${w} × ${h} — growing it to ${input.percent}% needs “Allow enlarging”. Kept the original.`
        : undefined,
    };
  }
  if (input.mode === "oneSide") {
    const tw =
      input.side === "w" ? input.sidePx : Math.max(1, Math.round((w * input.sidePx) / h));
    const th =
      input.side === "h" ? input.sidePx : Math.max(1, Math.round((h * input.sidePx) / w));
    const enlarged = tw > w || th > h;
    return {
      width: tw,
      height: th,
      fit: "stretch",
      suffix: `-${tw}x${th}`,
      skip: enlarged && !allowEnlarging,
      note: enlarged
        ? allowEnlarging
          ? "Enlarged — small images may soften when scaled up."
          : `Already ${w} × ${h} — reaching ${tw} × ${th} needs “Allow enlarging”. Kept the original.`
        : undefined,
    };
  }
  if (input.mode === "exact") {
    const tw = input.exactW;
    const th = input.exactH;
    const enlarged = tw > w || th > h;
    return {
      width: tw,
      height: th,
      fit: input.keepAspect ? "cover" : "stretch",
      suffix: `-${tw}x${th}`,
      skip: enlarged && !allowEnlarging,
      note: enlarged
        ? allowEnlarging
          ? "Enlarged to reach the exact size — quality may soften."
          : `Already ${w} × ${h} — reaching ${tw} × ${th} needs “Allow enlarging”. Kept the original.`
        : input.keepAspect
          ? "Centred crop — the edge is trimmed to hit the exact size."
          : "Stretched to the exact size — proportions may look distorted.",
    };
  }
  if (input.mode === "fit") {
    const scale = Math.min(input.fitW / w, input.fitH / h);
    const tw = Math.max(1, Math.round(w * scale));
    const th = Math.max(1, Math.round(h * scale));
    const enlarged = tw > w || th > h;
    return {
      width: tw,
      height: th,
      fit: "stretch",
      suffix: `-${tw}x${th}`,
      skip: enlarged && !allowEnlarging,
      note: enlarged
        ? `Already fits inside ${input.fitW} × ${input.fitH} — kept the original size.`
        : undefined,
    };
  }
  /* preset: exact social size, centred crop — honour Allow enlarging */
  const presetEnlarged = input.presetW > w || input.presetH > h;
  return {
    width: input.presetW,
    height: input.presetH,
    fit: "cover",
    suffix: `-${input.presetW}x${input.presetH}`,
    skip: presetEnlarged && !allowEnlarging,
    note: presetEnlarged
      ? allowEnlarging
        ? "Enlarged to reach the exact size — quality may soften."
        : `Already ${w} × ${h} — reaching ${input.presetW} × ${input.presetH} needs “Allow enlarging”. Kept the original.`
      : "Centred crop — the edge is trimmed to hit the exact size.",
  };
}

/** the suffix the classic tool appends to the output filename */
export function resizeSuffix(target: TargetDims): string {
  return target.skip ? "" : target.suffix;
}

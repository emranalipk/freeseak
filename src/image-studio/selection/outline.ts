/**
 * FreeSeak — the selection outline tracer (v1.16.07, the owner's report:
 * "with lasso and magic wand it shows rectangle, why not only selected
 * area"). The marching-ants outline must follow the REAL boundary of the
 * selected region — not its bounding box.
 *
 * traceMaskOutline walks the boundary between selected and unselected
 * pixels on the pixel grid (marching-squares edge chaining), returns
 * closed loops in mask-pixel coordinates, simplified so the Path2D stays
 * cheap to stroke every animation frame. A wand selection with several
 * disjoint regions returns one loop per region; a region with a hole
 * returns the hole's loop too.
 *
 * Deterministic, allocation-light, no canvas needed — unit-tested.
 */

export interface OutlinePoint {
  x: number;
  y: number;
}

/** vertex key for the (w+1)×(h+1) grid corner lattice */
const vkey = (x: number, y: number, w: number): number => y * (w + 1) + x;

/**
 * the boundary loops of a coverage mask. `threshold` decides which
 * values count as selected (128 = half coverage — the ants follow the
 * visual edge of a feathered selection).
 */
export function traceMaskOutline(
  mask: { data: Uint8Array; width: number; height: number },
  threshold = 128,
): OutlinePoint[][] {
  const { data, width: w, height: h } = mask;
  if (!w || !h) return [];
  const at = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && data[y * w + x]! >= threshold;

  /* every unit edge of the boundary, keyed by its start vertex; each
     vertex holds at most two outgoing edges (a saddle corner) */
  const outs = new Map<number, number[]>();
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k = vkey(x1, y1, w);
    const list = outs.get(k);
    if (list) list.push(vkey(x2, y2, w));
    else outs.set(k, [vkey(x2, y2, w)]);
  };

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!at(x, y)) continue;
      /* every edge is oriented clockwise around the selected pixel, so
         consecutive boundary edges connect head-to-tail */
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y); /* left side, upward */
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1); /* right side, downward */
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y); /* top side, rightward */
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1); /* bottom side, leftward */
    }
  }
  if (outs.size === 0) return [];

  /* direction encodings for the saddle rule: prefer the sharpest right
     turn so loops never cross themselves at checkerboard corners */
  const dirOf = (from: number, to: number): number => {
    const dx = Math.sign((to % (w + 1)) - (from % (w + 1)));
    const dy = Math.sign(Math.floor(to / (w + 1)) - Math.floor(from / (w + 1)));
    if (dx === 1) return 0;
    if (dy === 1) return 1;
    if (dx === -1) return 2;
    return 3;
  };

  const loops: OutlinePoint[][] = [];
  let totalEdges = 0;
  for (const list of outs.values()) totalEdges += list.length;
  for (const startKey of [...outs.keys()]) {
    while ((outs.get(startKey)?.length ?? 0) > 0) {
      const loop: OutlinePoint[] = [];
      let from = startKey;
      let arrival = -1;
      let guard = 0;
      const limit = totalEdges + 8;
      while (guard++ < limit) {
        loop.push({ x: from % (w + 1), y: Math.floor(from / (w + 1)) });
        const nexts = outs.get(from);
        if (!nexts || nexts.length === 0) break;
        let next: number;
        if (nexts.length === 1) {
          next = nexts.pop()!;
        } else {
          /* saddle: take the rightmost turn relative to the arrival so
             the two boundary lines never cross */
          let best = 0;
          let bestScore = -4;
          for (let i = 0; i < nexts.length; i += 1) {
            const d = arrival >= 0 ? dirOf(from, nexts[i]!) : 0;
            const rel = arrival >= 0 ? (arrival - d + 4) % 4 : 0;
            const score = rel === 3 ? 3 : 1 - rel;
            if (score > bestScore) {
              bestScore = score;
              best = i;
            }
          }
          next = nexts.splice(best, 1)[0]!;
        }
        arrival = dirOf(from, next);
        from = next;
        /* the loop closes only when the start has no unused edge left —
           at a saddle the same polygon continues around */
        if (from === startKey && (outs.get(startKey)?.length ?? 0) === 0) break;
      }
      if (loop.length >= 4) loops.push(simplify(loop, 0.85));
    }
  }
  return loops;
}

/** Douglas–Peucker on a closed loop: keeps the ants cheap to stroke */
function simplify(points: OutlinePoint[], epsilon: number): OutlinePoint[] {
  if (points.length <= 6) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [a, b] = stack.pop()!;
    if (b - a < 2) continue;
    const ax = points[a]!.x;
    const ay = points[a]!.y;
    const bx = points[b]!.x;
    const by = points[b]!.y;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    let worst = -1;
    let worstD = -1;
    for (let i = a + 1; i < b; i += 1) {
      const d = Math.abs(dx * (ay - points[i]!.y) - (ax - points[i]!.x) * dy) / len;
      if (d > worstD) {
        worstD = d;
        worst = i;
      }
    }
    if (worstD > epsilon && worst >= 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  const out: OutlinePoint[] = [];
  for (let i = 0; i < points.length; i += 1) if (keep[i]) out.push(points[i]!);
  return out;
}

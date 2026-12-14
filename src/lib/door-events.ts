/**
 * FreeSeak — the door funnel events (v1.16.04, the master plan's
 * measurement section: "Per door: landings → opens → downloads →
 * shares → returns").
 *
 * WHAT RUNS WHERE: the four funnel stages are recorded locally, per
 * door path — landing (a door page or a deep-link arrival), open (the
 * door applied into the studio), download (an export while a job is
 * active), share (the WhatsApp button). The counters live in
 * localStorage under freeseak-door-funnel.
 *
 * THE HONEST LIMIT: this is the LOCAL half of the measurement — the
 * counters power nothing hidden, send nothing anywhere, and exist so
 * the numbers are readable on demand (a site-wide view needs the
 * analytics token; the plan's monthly door review reads Search
 * Console + these counters). Counting must never break the job it
 * counts: every write is wrapped.
 */

const KEY = "freeseak-door-funnel";

export type DoorStage = 0 | 1 | 2 | 3;
/** landings, opens, downloads, shares — the plan's funnel order */
export const STAGE_NAMES = ["landings", "opens", "downloads", "shares"] as const;

type Funnel = Record<string, [number, number, number, number]>;

function readFunnel(): Funnel {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Funnel;
  } catch {
    return {};
  }
}

/** record one stage tick for a door path (its page href or deep link) */
export function recordDoorEvent(path: string, stage: DoorStage): void {
  try {
    const funnel = readFunnel();
    const counts = funnel[path] ?? [0, 0, 0, 0];
    counts[stage] += 1;
    funnel[path] = counts;
    window.localStorage.setItem(KEY, JSON.stringify(funnel));
  } catch {
    /* counting never breaks the job */
  }
}

/** the readable funnel (for diagnostics and the monthly review) */
export function readDoorFunnel(): { path: string; counts: [number, number, number, number] }[] {
  return Object.entries(readFunnel()).map(([path, counts]) => ({ path, counts }));
}

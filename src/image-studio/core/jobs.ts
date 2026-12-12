/**
 * FreeSeak Image Studio — the job service (v1.15.01, Core completion).
 *
 * ONE progress vocabulary for every long operation in the studio:
 * exports, batch runs, sheet renders. A job is created, stepped,
 * completed, failed or cancelled — and subscribers (the workspace's
 * progress bar) hear about each transition. Pure TypeScript: no React,
 * no DOM, fully unit-testable.
 *
 * The design rule (section 6 of the directive): async work never blocks
 * the interface, but the user is never left guessing either — the job
 * service is the honest "what is happening right now" surface.
 */

export type JobStatus = "running" | "done" | "failed" | "cancelled";

export interface Job {
  id: string;
  label: string;
  status: JobStatus;
  /** units of progress the job declared (files, steps…) */
  total: number;
  done: number;
  startedAt: number;
  finishedAt: number | null;
  /** the honest human note (an error message, or a completion summary) */
  note: string | null;
}

export interface JobHandle {
  readonly id: string;
  /** report progress (defaults to +1 unit) */
  step: (_done?: number) => void;
  /** adjust the declared total mid-flight (batch files discovered late) */
  setTotal: (_total: number) => void;
  note: (_text: string) => void;
  complete: (_note?: string) => void;
  fail: (_reason: string) => void;
  cancel: () => void;
}

type Listener = (_jobs: Job[]) => void;

let idSeq = 0;

export class JobService {
  private jobs = new Map<string, Job>();
  private listeners = new Set<Listener>();
  private order: string[] = [];

  /** create a job and start it — the handle is the runner's interface */
  create(label: string, total: number): JobHandle {
    idSeq += 1;
    const id = `job-${Date.now().toString(36)}-${idSeq}`;
    const job: Job = {
      id,
      label,
      status: "running",
      total: Math.max(1, Math.round(total)),
      done: 0,
      startedAt: Date.now(),
      finishedAt: null,
      note: null,
    };
    this.jobs.set(id, job);
    this.order.push(id);
    this.emit();
    const finish = (status: JobStatus, note: string | null) => {
      const current = this.jobs.get(id);
      if (!current || current.status !== "running") return;
      current.status = status;
      current.finishedAt = Date.now();
      if (note != null) current.note = note;
      if (status === "done") current.done = current.total;
      this.emit();
    };
    return {
      id,
      step: (done) => {
        const current = this.jobs.get(id);
        if (!current || current.status !== "running") return;
        if (done == null) {
          current.done = Math.min(current.total, current.done + 1);
        } else {
          current.done = Math.min(current.total, Math.max(0, Math.round(done)));
        }
        this.emit();
      },
      setTotal: (total) => {
        const current = this.jobs.get(id);
        if (!current || current.status !== "running") return;
        current.total = Math.max(1, Math.round(total));
        current.done = Math.min(current.done, current.total);
        this.emit();
      },
      note: (text) => {
        const current = this.jobs.get(id);
        if (!current || current.status !== "running") return;
        current.note = text;
        this.emit();
      },
      complete: (note) => finish("done", note ?? null),
      fail: (reason) => finish("failed", reason),
      cancel: () => finish("cancelled", "Cancelled — nothing was kept."),
    };
  }

  list(): Job[] {
    return this.order
      .map((id) => this.jobs.get(id))
      .filter((j): j is Job => Boolean(j))
      .map((j) => ({ ...j }));
  }

  /** the active (running) jobs, oldest first */
  running(): Job[] {
    return this.list().filter((j) => j.status === "running");
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.list());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** drop finished jobs from the list (the progress bar's clear button) */
  clearFinished(): void {
    for (const [id, job] of [...this.jobs.entries()]) {
      if (job.status !== "running") {
        this.jobs.delete(id);
        this.order = this.order.filter((o) => o !== id);
      }
    }
    this.emit();
  }

  private emit(): void {
    const snapshot = this.list();
    for (const listener of [...this.listeners]) {
      try {
        listener(snapshot);
      } catch {
        /* a broken subscriber never breaks the job itself */
      }
    }
  }
}

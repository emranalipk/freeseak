/**
 * FreeSeak Image Studio — the job service (v1.15.01, Core completion;
 * v1.16.0 extended for task 2 of the reliability plan).
 *
 * ONE progress vocabulary for every long operation in the studio:
 * previews, exports, batch runs, sheet renders. A job is created,
 * stepped, completed, failed or cancelled — and subscribers (the
 * workspace's progress bar) hear about each transition. Pure TypeScript:
 * no React, no DOM, fully unit-testable.
 *
 * v1.16.0 — jobs are CANCELLABLE, not merely labelled:
 *   • every job carries an AbortSignal; runners check it between stages
 *     and at chunk boundaries (cooperative cancellation — a sequence
 *     number can only hide a late result, a signal stops the work);
 *   • every job declares a POLICY, and each cancellation cause names
 *     which policies it may stop — so a slider moving cancels the live
 *     preview but can never cancel an export the person asked for;
 *   • documentId + documentRevision ride on the job so a runner can
 *     prove it is still current before committing a result.
 */

import { createAbortError } from "@/lib/cancel";

export type JobStatus = "running" | "done" | "failed" | "cancelled";

export type JobType = "preview" | "export" | "thumbnail" | "batch" | "decode" | "sheet" | "other";

/**
 * how a job may be stopped:
 *   live-preview    superseded by the next settings change
 *   thumbnail       dropped as soon as nothing needs it
 *   full-export     stops only on the person's explicit request (or teardown)
 *   batch           stops when the queue is stopped
 *   decode          aborts when the open is cancelled or superseded
 *   untagged        a job nobody labelled: never cancelled implicitly
 */
export type JobPolicy = "live-preview" | "thumbnail" | "full-export" | "batch" | "decode" | "untagged";

export type CancelCause =
  | "settings-changed"
  | "preview-superseded"
  | "thumbnail-unneeded"
  | "document-replaced"
  | "document-closed"
  | "queue-stop"
  | "user-request"
  | "teardown";

export interface Job {
  id: string;
  label: string;
  status: JobStatus;
  type: JobType;
  policy: JobPolicy;
  /** the document the job works on, when it has one */
  documentId: string | null;
  /** the document revision the job was started from (the commit guard) */
  documentRevision: number | null;
  /** units of progress the job declared (files, steps…) */
  total: number;
  done: number;
  startedAt: number;
  finishedAt: number | null;
  /** the honest human note (an error message, or a completion summary) */
  note: string | null;
  /** why a job failed or was cancelled */
  error: string | null;
  /** the cooperative-cancel signal — check it between stages */
  signal: AbortSignal;
}

export interface JobMeta {
  type?: JobType;
  policy?: JobPolicy;
  documentId?: string | null;
  documentRevision?: number | null;
}

export interface JobHandle {
  readonly id: string;
  readonly signal: AbortSignal;
  /** report progress (defaults to +1 unit) */
  step: (_done?: number) => void;
  /** adjust the declared total mid-flight (batch files discovered late) */
  setTotal: (_total: number) => void;
  note: (_text: string) => void;
  complete: (_note?: string) => void;
  fail: (_reason: string) => void;
  /** stop the job: marks it cancelled, then aborts the signal */
  cancel: (_reason?: string) => void;
}

type Listener = (_jobs: Job[]) => void;

/**
 * which jobs a cause may stop. This table is the whole "a slider must
 * not cancel an export" rule — change a policy here, never in a panel.
 */
export function isCancelledBy(policy: JobPolicy, cause: CancelCause): boolean {
  switch (cause) {
    case "settings-changed":
    case "preview-superseded":
      return policy === "live-preview";
    case "thumbnail-unneeded":
      return policy === "thumbnail" || policy === "live-preview";
    case "document-replaced":
      /* an export the person asked for survives a replacement — its
         asset lease keeps the pixels alive until it finishes */
      return policy === "live-preview" || policy === "thumbnail" || policy === "decode";
    case "document-closed":
      /* closing the document ends what it feeds — previews, thumbnails
         and a decode still running — but never an export the person
         asked for: that job holds its own asset lease and finishes on
         the pixels it started from. The batch queue is not tied to the
         document and keeps running */
      return policy === "live-preview" || policy === "thumbnail" || policy === "decode";
    case "queue-stop":
      return policy === "batch";
    case "user-request":
    case "teardown":
      return true;
    default:
      return false;
  }
}

export const CANCELLED_NOTE = "Cancelled — nothing was kept.";

let idSeq = 0;

export class JobService {
  private jobs = new Map<string, Job>();
  private controllers = new Map<string, AbortController>();
  private listeners = new Set<Listener>();
  private order: string[] = [];

  /** create a job and start it — the handle is the runner's interface */
  create(label: string, total: number, meta: JobMeta = {}): JobHandle {
    idSeq += 1;
    const id = `job-${Date.now().toString(36)}-${idSeq}`;
    const controller = new AbortController();
    const job: Job = {
      id,
      label,
      status: "running",
      type: meta.type ?? "other",
      policy: meta.policy ?? "untagged",
      documentId: meta.documentId ?? null,
      documentRevision: meta.documentRevision ?? null,
      total: Math.max(1, Math.round(total)),
      done: 0,
      startedAt: Date.now(),
      finishedAt: null,
      note: null,
      error: null,
      signal: controller.signal,
    };
    this.jobs.set(id, job);
    this.controllers.set(id, controller);
    this.order.push(id);
    this.emit();

    /* returns true when the transition happened (a finished job is final) */
    const finish = (status: JobStatus, note: string | null): boolean => {
      const current = this.jobs.get(id);
      if (!current || current.status !== "running") return false;
      current.status = status;
      current.finishedAt = Date.now();
      if (note != null) current.note = note;
      if (status === "failed" || status === "cancelled") current.error = note;
      if (status === "done") current.done = current.total;
      this.emit();
      return true;
    };

    return {
      id,
      signal: controller.signal,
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
      cancel: (reason) => this.cancelJob(id, reason),
    };
  }

  get(jobId: string): Job | null {
    const job = this.jobs.get(jobId);
    return job ? { ...job } : null;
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
    /* the first report is guarded like every later one: a broken
       subscriber never breaks the service — or the code subscribing */
    try {
      listener(this.list());
    } catch {
      /* ignored on purpose (see emit) */
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * stop one running job regardless of policy (the handle's own cancel
   * and explicit user requests); a finished job is left alone.
   */
  cancelJob(jobId: string, reason?: string): boolean {
    const job = this.jobs.get(jobId);
    const controller = this.controllers.get(jobId);
    if (!job || !controller || job.status !== "running") return false;
    const note = reason ? `Cancelled — ${reason}` : CANCELLED_NOTE;
    if (!this.finishDirect(job, "cancelled", note)) return false;
    /* status first, signal second: a runner woken by the abort already
       sees the job as cancelled and can never overwrite it as "failed" */
    if (!controller.signal.aborted) controller.abort(createAbortError(note));
    return true;
  }

  /**
   * cancel every running job whose POLICY allows `cause`, optionally
   * narrowed to a document. Returns how many jobs were stopped.
   */
  cancelWhere(cause: CancelCause, filter?: { documentId?: string | null; type?: JobType }): number {
    let count = 0;
    for (const job of [...this.jobs.values()]) {
      if (job.status !== "running" || !isCancelledBy(job.policy, cause)) continue;
      if (filter && "type" in filter && filter.type !== undefined && job.type !== filter.type) continue;
      if (filter && "documentId" in filter && job.documentId !== (filter.documentId ?? null)) continue;
      if (this.cancelJob(job.id, cause)) count += 1;
    }
    return count;
  }

  /** stop everything (session teardown) and forget the list */
  reset(): void {
    for (const job of [...this.jobs.values()]) {
      if (job.status === "running") this.cancelJob(job.id, "teardown");
    }
    this.jobs.clear();
    this.controllers.clear();
    this.order = [];
    this.emit();
  }

  /**
   * drop finished jobs from the list (the progress bar's clear button);
   * narrowed to one type, the churn of short jobs (every slider tick
   * creates a preview) is pruned without touching the export results
   * the person may still read.
   */
  clearFinished(filter?: { type?: JobType }): void {
    for (const [id, job] of [...this.jobs.entries()]) {
      /* a running job is never dropped from the books — its runner is
         still stepping it; stop it with cancelJob / cancelWhere */
      if (job.status === "running") continue;
      if (filter && filter.type !== undefined && job.type !== filter.type) continue;
      this.jobs.delete(id);
      this.controllers.delete(id);
      this.order = this.order.filter((o) => o !== id);
    }
    this.emit();
  }

  private finishDirect(job: Job, status: JobStatus, note: string | null): boolean {
    job.status = status;
    job.finishedAt = Date.now();
    if (note != null) job.note = note;
    if (status === "failed" || status === "cancelled") job.error = note;
    this.emit();
    return true;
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

let studioInstance: JobService | null = null;

/** the ONE job service the studio shares (the bridge hands it out; the store uses it directly) */
export function studioJobs(): JobService {
  if (!studioInstance) studioInstance = new JobService();
  return studioInstance;
}

/** tests and teardown */
export function resetStudioJobs(): void {
  studioInstance = null;
}

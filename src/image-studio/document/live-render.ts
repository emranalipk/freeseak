/**
 * FreeSeak Image Studio — one-off document renders (v1.16.0, tasks 2
 * and 3 of the reliability plan).
 *
 * The generators — the passport photo and print sheet, the favicon
 * pack, the Compress panel's size estimate — each need the current
 * document as pixels once. This is the only door they use. It takes an
 * asset lease (the pixels stay alive through a close or a replacement
 * for as long as the render still reads them), runs the render as a JOB
 * with a signal, hands the result to `consume`, and returns every byte
 * to the budget afterwards. A panel can no longer leak an export-size
 * canvas it forgot to release, and a job that was stopped while its
 * encodes ran (canvas.toBlob() offers no stop) delivers nothing.
 */

import { throwIfAborted } from "@/lib/cancel";
import type { JobHandle, JobPolicy, JobType } from "../core/jobs";
import { studioJobs } from "../core/jobs";
import { liveSource, studioAssets, type StudioAsset } from "../assets/asset-manager";
import type { RenderOutput } from "../rendering/render-engine";
import { studioRenderer } from "./document-store";
import type { ImageDocument } from "./document-types";

export interface DocumentRenderJob {
  label: string;
  type: JobType;
  policy: JobPolicy;
  /** "preview" (edge-limited by the memory budget — the default) or the full export pass */
  mode?: "preview" | "export";
  /** the longest edge to ask for in preview mode; the budget may shrink it */
  maxEdge?: number;
}

export interface DocumentRenderTicket<T> {
  /** resolves with `consume`'s result; rejects with the render's or `consume`'s error */
  result: Promise<T>;
  /** stop the job (a no-op once it finished, or if the source was already gone) */
  cancel: (_reason?: string) => void;
}

/**
 * what the caller does with the pixels while they are held. Anything it
 * returns must be its own (a blob, a new canvas) — the rendered canvas
 * is released the moment it ends. `signal` is the job's: pass it to the
 * encodes so a stop ends them at the next boundary.
 */
export type ConsumeRender<T> = (_rendered: RenderOutput, _signal: AbortSignal) => Promise<T> | T;

/**
 * start the render job. The body runs up to its first await
 * synchronously — the job exists (or the start was refused) before this
 * function returns.
 */
export function startDocumentRender<T>(
  doc: ImageDocument,
  asset: StudioAsset | null | undefined,
  job: DocumentRenderJob,
  consume: ConsumeRender<T>,
): DocumentRenderTicket<T> {
  const source = liveSource(asset);
  const assets = studioAssets();
  let handle: JobHandle | null = null;

  const result = (async (): Promise<T> => {
    if (!asset || !source) throw new Error("source-released");
    /* the lease: closing or replacing the document cannot pull the
       pixels out from under this render */
    assets.acquire(asset);
    handle = studioJobs().create(job.label, 1, {
      type: job.type,
      policy: job.policy,
      documentId: doc.id,
      documentRevision: doc.revision,
    });
    let out: RenderOutput | null = null;
    try {
      out = await studioRenderer().render(
        { source, doc, mode: job.mode ?? "preview" },
        { signal: handle.signal, ...(job.maxEdge != null ? { maxEdge: job.maxEdge } : {}) },
      );
      const value = await consume(out, handle.signal);
      /* stopped while `consume` ran: nothing it produced is delivered */
      throwIfAborted(handle.signal);
      handle.complete();
      return value;
    } catch (err) {
      /* a stopped job is already final — fail() is a no-op there */
      if (!handle.signal.aborted) handle.fail(err instanceof Error ? err.message : "The render failed.");
      throw err;
    } finally {
      out?.release();
      assets.release(asset);
    }
  })();

  return {
    result,
    cancel: (reason) => handle?.cancel(reason),
  };
}

/** the convenience form for callers that never need to cancel */
export async function withDocumentRender<T>(
  doc: ImageDocument,
  asset: StudioAsset | null | undefined,
  job: DocumentRenderJob,
  consume: ConsumeRender<T>,
): Promise<T> {
  return startDocumentRender(doc, asset, job, consume).result;
}

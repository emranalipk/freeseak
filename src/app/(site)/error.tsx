"use client";

/**
 * FreeSeak — the site error boundary (v1.16.12b).
 *
 * Next's default screen for an uncaught client-side exception is the bare
 * "This page couldn't load / Reload to try again" — exactly what the owner
 * saw when the standalone tools crashed. This boundary replaces it with
 * the branded recovery page on EVERY route in the (site) group: the tool
 * pages have their own closer-to-the-crash boundary (tool-error-boundary)
 * wrapping the tool stage; this one is the last line of defence.
 */

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, ShieldCheck } from "lucide-react";

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  /* the cause stays in the console for diagnosis — the UI stays calm */
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div
      className="grid min-h-[70vh] place-items-center px-4 py-10"
      style={{
        background:
          "radial-gradient(900px 520px at 50% 30%, rgba(34,106,229,0.14), transparent 65%), #0E1626",
      }}
      data-testid="site-error"
      role="alert"
    >
      <div className="w-full max-w-[480px] rounded-[22px] bg-card px-6 py-7 text-center shadow-[0_30px_80px_rgba(2,6,16,0.55)]">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
          FreeSeak
        </p>
        <h1 className="mt-2 font-display text-[20px] font-bold text-foreground">
          This tool hit a snag
        </h1>
        <p className="mx-auto mt-2 max-w-[380px] text-[13px] leading-relaxed text-muted-foreground">
          Something stopped before finishing — nothing was uploaded and your
          files never left this tab. Trying again usually fixes it.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center gap-2 rounded-[11px] bg-primary px-4 text-[13px] font-bold text-primary-foreground transition hover:opacity-90"
            data-testid="site-error-retry"
          >
            <RefreshCw className="size-4" aria-hidden />
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-10 items-center gap-2 rounded-[11px] border border-border bg-secondary px-4 text-[13px] font-semibold text-foreground transition hover:border-primary/40"
          >
            Reload the page
          </button>
          <Link
            href="/#tools"
            className="inline-flex h-10 items-center rounded-[11px] px-3 text-[13px] font-semibold text-primary underline-offset-2 hover:underline"
          >
            Back to all tools
          </Link>
        </div>
        <p className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-mint-deep dark:text-mint">
          <ShieldCheck className="size-3.5" aria-hidden />
          Processed on your device — nothing is uploaded
        </p>
      </div>
    </div>
  );
}

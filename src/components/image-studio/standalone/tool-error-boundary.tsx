"use client";

/**
 * FreeSeak — the tool-stage error boundary (v1.16.12b).
 *
 * Requirement: a tool crash must NEVER show the bare "This page couldn't
 * load" screen with no way forward. This boundary wraps the whole
 * single-tool stage: if anything inside throws, the person gets a calm
 * in-page card with their way out — try the tool again (remount), reload
 * the page, or go back to the tools — and the honest note that the photo
 * stayed on their device. The cause still reaches the console untouched.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw, RotateCcw, ShieldCheck } from "lucide-react";

interface Props {
  children: ReactNode;
  /** shown in the card so the recovery message names the tool */
  toolName: string;
}

interface State {
  error: Error | null;
  /** bumped to force a fresh mount of the subtree on "try again" */
  attempt: number;
}

export class ToolErrorBoundary extends Component<Props, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    /* the cause stays in the console for diagnosis — the UI stays calm */
    console.error("tool-stage error:", error, info.componentStack);
  }

  private retry = () => {
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render() {
    if (this.state.error) {
      return (
        <div
          className="grid min-h-[420px] place-items-center p-6"
          style={{
            background:
              "radial-gradient(900px 520px at 50% 38%, rgba(34,106,229,0.14), transparent 65%), #0E1626",
          }}
          data-testid="standalone-error"
          role="alert"
        >
          <div className="w-full max-w-[480px] rounded-[22px] bg-card px-6 py-7 text-center shadow-[0_30px_80px_rgba(2,6,16,0.55)]">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-primary">
              {this.props.toolName}
            </p>
            <h2 className="mt-2 font-display text-[20px] font-bold text-foreground">
              This tool hit a snag
            </h2>
            <p className="mx-auto mt-2 max-w-[380px] text-[13px] leading-relaxed text-muted-foreground">
              The tool stopped before finishing — nothing was uploaded and
              your photo never left this tab. Trying again usually fixes it.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={this.retry}
                className="inline-flex h-10 items-center gap-2 rounded-[11px] bg-primary px-4 text-[13px] font-bold text-primary-foreground transition hover:opacity-90"
                data-testid="standalone-error-retry"
              >
                <RotateCcw className="size-4" aria-hidden />
                Try the tool again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-10 items-center gap-2 rounded-[11px] border border-border bg-secondary px-4 text-[13px] font-semibold text-foreground transition hover:border-primary/40"
              >
                <RefreshCw className="size-4" aria-hidden />
                Reload the page
              </button>
            </div>
            <p className="mt-4 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-mint-deep dark:text-mint">
              <ShieldCheck className="size-3.5" aria-hidden />
              Processed on your device — nothing is uploaded
            </p>
          </div>
        </div>
      );
    }
    /* key={attempt}: a retry remounts the whole subtree fresh */
    return <div key={this.state.attempt} className="contents">{this.props.children}</div>;
  }
}

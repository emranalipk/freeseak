"use client";

import { createElement } from "react";
import { CalculatorCore, type UseResultTargets } from "./calculator";
import type { CalcState } from "@/lib/calculator-engine";
import type { CalculatorProps } from "./calculator";

/**
 * v1.16.11 — the Document Picture-in-Picture pop-out (the calculator's
 * third surface). One calculator, moving house: the surface that opens the
 * pop-out hands over its state; closing the window hands it back. The
 * window opens at the standard 320×480, is freely user-resizable, and
 * minimises to a small always-on-top pill (the window shrinks to ~200×64
 * while our UI renders the pill state); clicking the pill restores the
 * user's previous size. Styles are copied into the PiP document (the known
 * Document-PiP styling step) so palette and fonts are identical to the
 * site — no unstyled flash. No transparency is attempted (browser PiP
 * windows are always solid); the browser's own title bar keeps showing the
 * origin — that is a security rule, not a bug.
 */

export function popOutSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "documentPictureInPicture" in window &&
    window.documentPictureInPicture != null
  );
}

export interface CalcPopOutHandle {
  close: () => void;
}

export interface CalcPopOutOptions {
  lang?: "en" | "ur";
  errorLabel?: string;
  initialState: CalcState;
  /** the registry case: the use-result row rides along and acts on the estimator tab behind */
  useTargets?: UseResultTargets;
  onStateChange?: (_s: CalcState) => void;
  /** called once when the window closes — carries the final state home */
  onClosed: (_s: CalcState) => void;
}

const PIP_STANDARD = { width: 320, height: 480 };
const PIP_PILL = { width: 200, height: 64 };

export async function openCalculatorPopOut(opts: CalcPopOutOptions): Promise<CalcPopOutHandle | null> {
  if (!popOutSupported()) return null;
  const pipWin = await window.documentPictureInPicture!.requestWindow(PIP_STANDARD);
  const doc = pipWin.document;

  /* identity: the browser title bar shows the origin regardless (security
     rule — not changeable); the document title is set for browsers that
     surface it */
  doc.title = "FreeSeak (Calculator)";
  const base = doc.createElement("base");
  base.href = window.location.origin + "/";
  doc.head.appendChild(base);
  const viewport = doc.createElement("meta");
  viewport.setAttribute("name", "viewport");
  viewport.setAttribute("content", "width=device-width, initial-scale=1");
  doc.head.appendChild(viewport);

  /* styles: copy every same-origin stylesheet's rules inline; for
     cross-origin sheets (none expected on this site) clone the link so it
     re-fetches from cache. The <base> above keeps font/CSS URLs resolving
     like the site's own pages. */
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join("\n");
      const style = doc.createElement("style");
      style.textContent = rules;
      doc.head.appendChild(style);
    } catch {
      if (sheet.href) {
        const link = doc.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        doc.head.appendChild(link);
      }
    }
  }

  doc.documentElement.lang = opts.lang === "ur" ? "ur" : "en";
  doc.documentElement.dir = opts.lang === "ur" ? "rtl" : "ltr";
  const mount = doc.createElement("div");
  mount.id = "freeseak-calculator-root";
  doc.body.style.margin = "0";
  doc.body.appendChild(mount);

  let latest = opts.initialState;
  let savedSize = { ...PIP_STANDARD };
  let minimised = false;
  const onResize = () => {
    /* remember the user's stretched size across minimise/expand cycles */
    if (!minimised && pipWin.innerWidth > PIP_PILL.width) {
      savedSize = { width: pipWin.innerWidth, height: pipWin.innerHeight };
    }
  };
  pipWin.addEventListener("resize", onResize);

  const root = (await import("react-dom/client")).createRoot(mount);
  root.render(
    createElement(CalculatorCore, {
      mode: "popout",
      lang: opts.lang,
      errorLabel: opts.errorLabel,
      initialState: opts.initialState,
      useTargets: opts.useTargets,
      onStateChange: (s: CalcState) => {
        latest = s;
        opts.onStateChange?.(s);
      },
      onMinimise: () => {
        minimised = true;
        try {
          pipWin.resizeTo(PIP_PILL.width, PIP_PILL.height);
        } catch {
          /* some browsers refuse programmatic resize — the pill UI still renders */
        }
      },
      onExpand: () => {
        minimised = false;
        try {
          pipWin.resizeTo(savedSize.width, savedSize.height);
        } catch {
          /* best effort */
        }
      },
      onRequestClose: () => pipWin.close(),
    } satisfies CalculatorProps),
  );

  const cleanup = () => {
    pipWin.removeEventListener("resize", onResize);
    try {
      root.unmount();
    } catch {
      /* already gone */
    }
    opts.onClosed(latest);
  };
  pipWin.addEventListener("pagehide", cleanup, { once: true });
  try {
    pipWin.focus();
  } catch {
    /* best effort */
  }

  return { close: () => pipWin.close() };
}

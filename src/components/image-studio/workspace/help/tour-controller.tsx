"use client";

/**
 * FreeSeak Image Studio — the tour controller (v1.16.02, the HELP.docx
 * specification §4/§8).
 *
 * The bridge between the store's tour state and the framework's
 * TourRunner. Its three jobs:
 *
 * FOCUS (§8.3: "the tutorial should highlight the relevant controls"):
 * when a step is entered, the controller applies the step's focus —
 * switch the active tab, select the tool, open the panel it explains —
 * through the ordinary store actions. The runner then measures and
 * spotlights the real element. Pure navigation: the document and every
 * edit are untouched.
 *
 * DEMONSTRATION MODE (§8.5): a tour started with demo=true runs on a
 * generated demonstration photo instead of the user's picture. The
 * gate is DERIVED, not stored: a demo tour with no document shows the
 * "creating" state while the effect opens the generated photo; a demo
 * tour over a document with unsaved work shows the confirm dialog
 * (the user's image is never replaced by surprise); either way the
 * runner renders only once the gate resolves.
 *
 * RESUMABILITY (§4.3): the workspace tour's position is recorded as it
 * moves, so an interrupted tour resumes where it left off.
 */

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { TourRunner } from "@/components/help/tour-runner";
import { tourById } from "@/lib/help/help-registry";
import { IMAGE_STUDIO_HELP } from "@/image-studio/help";
import type { TourStep } from "@/lib/help/help-types";

export function TourController() {
  const tour = useStudioDoc((s) => s.tour);
  const document = useStudioDoc((s) => s.document);
  const unexported = useStudioDoc((s) => s.unexported);
  const draftsPending = useStudioDoc((s) => s.draftsPending);
  const setTourState = useStudioDoc((s) => s.setTourState);
  const endTour = useStudioDoc((s) => s.endTour);
  /* the demo gate's resolution, keyed by tour id — set only from async
     callbacks and clicks, so no state is written inside an effect body */
  const [resolvedFor, setResolvedFor] = useState<string | null>(null);
  const attempted = useRef<string | null>(null);
  /* the step whose focus has been applied — focus applies ONCE per entry */
  const appliedStep = useRef<string | null>(null);

  const record = tour.activeTourId ? tourById(IMAGE_STUDIO_HELP, tour.activeTourId) : null;
  const unsaved = Boolean(document) && (unexported || draftsPending);

  /* the demo gate: create the photo (nothing to lose) or wait for the
     confirm (something to lose). Nothing else renders until it settles. */
  const demoResolved = resolvedFor === tour.activeTourId;
  const creating = Boolean(record && tour.demo && !demoResolved && !document);
  const confirming = Boolean(record && tour.demo && !demoResolved && document && unsaved);

  useEffect(() => {
    if (!record || !tour.demo || demoResolved || document) return;
    if (attempted.current === tour.activeTourId) return;
    attempted.current = tour.activeTourId;
    void createDemoPhoto()
      .then((file) => useStudioDoc.getState().openFile(file))
      .then(() => setResolvedFor(tour.activeTourId))
      .catch(() => {
        endTour("skipped");
        useStudioDoc.setState({
          notice: { kind: "error" as const, text: "The demonstration photo could not be created. Try the guided mode on your own picture.", seq: Date.now() },
        });
      });
  }, [record, tour.demo, tour.activeTourId, demoResolved, document, endTour]);

  /* apply the current step's focus: the interface moves FIRST, then the
     runner measures what is now on screen */
  useEffect(() => {
    if (!record || (tour.demo && !demoResolved)) return;
    const step = record.steps[Math.min(tour.stepIndex, record.steps.length - 1)];
    if (!step) return;
    const key = `${record.id}:${step.id}`;
    if (appliedStep.current === key) return;
    appliedStep.current = key;
    applyFocus(step);
  }, [record, tour.stepIndex, tour.demo, demoResolved]);

  /* resumability: the workspace tour's position is remembered (§4.3) */
  useEffect(() => {
    if (!record || record.id !== "tour-workspace") return;
    useStudioDoc.setState((s) => ({
      onboarding: { ...s.onboarding, lastTourStep: { tourId: record.id, step: tour.stepIndex } },
    }));
  }, [record, tour.stepIndex]);

  if (!record) return null;

  const advance = (index: number) => setTourState(record.id, Math.max(0, Math.min(record.steps.length - 1, index)));

  if (creating) {
    return (
      <div className="fixed bottom-16 left-1/2 z-[70] -translate-x-1/2 rounded-full border border-border bg-card px-4 py-2.5 text-[12.5px] font-semibold text-foreground shadow-[0_14px_34px_rgba(2,6,16,0.45)]" data-testid="tour-demo-creating">
        <Loader2 className="mr-1.5 inline size-3.5 animate-spin text-primary" aria-hidden />
        Creating the demonstration photo…
      </div>
    );
  }

  if (confirming) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Run the tutorial on a demonstration photo?"
        className="fixed inset-0 z-[80] grid place-items-center bg-black/45 p-4"
        data-testid="studio-demo-confirm"
        onKeyDown={(e) => {
          if (e.key === "Escape") endTour("skipped");
        }}
      >
        <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-5">
          <h2 className="text-[15px] font-bold">Try it on a demo photo?</h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
            The tutorial would run on a generated demonstration photo, which REPLACES the current
            document — its unsaved work would be lost. Export or save the project first, or run
            the tutorial guided on your own picture.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => endTour("skipped")}>
              Not now
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setResolvedFor(tour.activeTourId)}
              data-testid="studio-demo-confirm-go"
            >
              Continue without the demo photo
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <TourRunner
      tour={record}
      stepIndex={tour.stepIndex}
      onStep={advance}
      onFinish={() => endTour("finished")}
      onSkip={() => endTour("skipped")}
    />
  );
}

function applyFocus(step: TourStep) {
  const st = useStudioDoc.getState();
  if (step.focus?.tab) st.setActiveTab(step.focus.tab as Parameters<typeof st.setActiveTab>[0]);
  if (step.focus?.tool) st.selectTool(step.focus.tool);
  if (step.focus?.openLeft && !st.leftOpen) st.toggleLeft();
  if (step.focus?.openRight && !st.rightOpen) st.toggleRight();
}

/**
 * a generated demonstration photo — a deliberately dark landscape with
 * a real tonal range, built on the device. It enters as an ordinary
 * File through the ordinary open path: every reliability guarantee
 * (cancellable, atomic, budgeted) holds for it too.
 */
async function createDemoPhoto(): Promise<File> {
  const w = 1600;
  const h = 1200;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser blocked the canvas.");
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
  sky.addColorStop(0, "#0d1b2e");
  sky.addColorStop(0.6, "#27405e");
  sky.addColorStop(1, "#4d6a8a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  /* the sun low in the frame */
  const glow = ctx.createRadialGradient(w * 0.72, h * 0.52, 0, w * 0.72, h * 0.52, 260);
  glow.addColorStop(0, "rgba(255, 219, 148, 0.95)");
  glow.addColorStop(0.25, "rgba(255, 190, 110, 0.55)");
  glow.addColorStop(1, "rgba(255, 190, 110, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.beginPath();
  ctx.arc(w * 0.72, h * 0.52, 46, 0, Math.PI * 2);
  ctx.fillStyle = "#ffe0a3";
  ctx.fill();
  /* hills in three depths */
  const hill = (base: number, amp: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, base);
    for (let x = 0; x <= w; x += 40) {
      ctx.lineTo(x, base - Math.sin(x / 260) * amp - Math.sin(x / 90) * (amp / 3));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  hill(h * 0.72, 70, "#1d3047");
  hill(h * 0.82, 90, "#152437");
  hill(h * 0.94, 60, "#0e1a29");
  /* a sprinkle of stars so Denoise has honest noise to calm */
  for (let i = 0; i < 90; i += 1) {
    const x = Math.random() * w;
    const y = Math.random() * h * 0.45;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Your browser could not encode the demonstration photo."));
        return;
      }
      resolve(new File([blob], "Demo photo.png", { type: "image/png" }));
    }, "image/png");
  });
}

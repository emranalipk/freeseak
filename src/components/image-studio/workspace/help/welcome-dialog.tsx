"use client";

/**
 * FreeSeak Image Studio — the first-time welcome (v1.16.02, the
 * HELP.docx specification §3).
 *
 * Shown ONCE, the first time the studio opens (the persisted
 * onboarding facts say when); replayable from the Help Center's
 * guidance settings. The three actions the specification names — Take
 * a Quick Tour, Start Editing, Explore Available Features — plus an
 * honest capability line: what works in THIS release, and that more
 * arrives in future updates (§3.3). Never introduces a tool the user
 * cannot use as though it were available.
 */

import { Compass, Map, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { IMAGE_STUDIO_HELP } from "@/image-studio/help";
import { STUDIO_TABS } from "@/image-studio/registry/studio-tabs";
import { imageToolsForTab } from "@/image-studio/registry/tool-registry";

const AVAILABLE_AREAS = STUDIO_TABS.filter((t) => imageToolsForTab(t.id).length > 0);
const PLANNED_AREAS = STUDIO_TABS.filter((t) => imageToolsForTab(t.id).length === 0);

export function WelcomeDialog() {
  const welcomeOpen = useStudioDoc((s) => s.welcomeOpen);
  const completeWelcome = useStudioDoc((s) => s.completeWelcome);
  const setWelcomeOpen = useStudioDoc((s) => s.setWelcomeOpen);
  const startTour = useStudioDoc((s) => s.startTour);
  const openHelpCenter = useStudioDoc((s) => s.openHelpCenter);
  const onboarding = useStudioDoc((s) => s.onboarding);
  if (!welcomeOpen) return null;

  const resume = onboarding.lastTourStep && !onboarding.tourDone ? onboarding.lastTourStep : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to FreeSeak Image Studio"
      className="fixed inset-0 z-[60] grid place-items-center bg-black/45 p-4"
      data-testid="studio-welcome-dialog"
      onKeyDown={(e) => {
        if (e.key === "Escape") completeWelcome();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-[0_30px_80px_rgba(2,6,16,0.5)]">
        <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-primary">Free forever · Runs on your device</p>
        <h2 className="mt-2.5 font-serif text-[26px] font-semibold leading-[1.1] text-foreground">
          Welcome to FreeSeak Image Studio
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          Your image editing workspace. Adjust, enhance and transform your images with a collection
          of powerful tools — every edit a reversible layer, and nothing ever uploaded.
        </p>

        {/* the honest capability line (§3.3): what works in THIS release */}
        <div className="mt-4 rounded-[13px] border border-border bg-secondary px-3.5 py-3">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Available now</p>
          <p className="mt-1 text-[12px] leading-relaxed text-foreground/90">
            {AVAILABLE_AREAS.map((t) => t.label).join(" · ")}
          </p>
          <p className="mt-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Coming in future updates</p>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            {PLANNED_AREAS.map((t) => t.label).join(" · ")} — listed in the interface, clearly marked as planned.
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-1.5">
          <Button
            type="button"
            size="lg"
            onClick={() => {
              completeWelcome();
              startTour("tour-workspace");
              if (resume) useStudioDoc.getState().setTourState("tour-workspace", Math.min(resume.step, 7));
            }}
            data-testid="studio-welcome-tour"
            className="justify-start gap-2"
          >
            <Map className="size-4" aria-hidden />
            {resume ? `Resume the workspace tour (step ${resume.step + 1} of 8)` : "Take a Quick Tour (3 minutes)"}
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={() => {
              completeWelcome();
              openHelpCenter("gs-intro");
            }}
            data-testid="studio-welcome-explore"
            className="justify-start gap-2"
          >
            <Compass className="size-4" aria-hidden />
            Explore Available Features
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            onClick={() => completeWelcome()}
            data-testid="studio-welcome-start"
            className="justify-start gap-2"
          >
            <Play className="size-4" aria-hidden />
            Start Editing
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setWelcomeOpen(false)}
          className="mt-3 text-[11.5px] font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Not now — I can reopen this from the Help Center any time
        </button>
      </div>
    </div>
  );
}

void IMAGE_STUDIO_HELP;

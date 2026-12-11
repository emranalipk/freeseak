"use client";

import { useState } from "react";
import { ImageOff, RefreshCw } from "lucide-react";
import { ImageDropZone } from "@/components/tools/image-drop";
import { studioWorkspaceTool, studioWorkspaceTools } from "@/lib/studio";
import { useStudioSession } from "@/lib/studio-session";
import { WORKSPACE_TOOL_COMPONENTS } from "./workspace-registry";

/**
 * v1.10.0 (Image Studio R1) — the Studio workspace, mounted on the
 * landing page (/image-tools, decision R5): shared intake and session
 * around a tool body it does not replace.
 *
 * v1.11.0 (Image Studio R2) — the workspace becomes a generic provider
 * host: it renders whatever tool the contract list and the workspace
 * registry agree on, with a switcher built from the contracts. There is
 * no tool-specific branching in this file — adding a workspace tool
 * changes two declarations and one component's props, never this host.
 * A contract/registry disagreement is a build-time error (fail loudly,
 * the M0 drift class).
 */

export function StudioWorkspace() {
  const tools = studioWorkspaceTools();
  const [activeId, setActiveId] = useState<string>(studioWorkspaceTool().id);
  const active = tools.find((t) => t.id === activeId) ?? tools[0]!;
  const Host = WORKSPACE_TOOL_COMPONENTS[active.id];
  if (!Host) {
    throw new Error(
      `studio: workspace tool "${active.id}" has no component in the workspace registry`,
    );
  }
  const file = useStudioSession((s) => s.file);
  const setFile = useStudioSession((s) => s.setFile);
  const clearFile = useStudioSession((s) => s.clearFile);

  const onFiles = (files: File[]) => {
    const image = files.find((f) => f.type.startsWith("image/"));
    if (image) setFile(image);
  };

  return (
    <section
      id="image-studio-workspace"
      aria-label="Image Studio workspace"
      className="mt-10 rounded-2xl border border-border bg-background p-5 sm:p-6"
      data-testid="studio-workspace"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-primary">
            The Studio workspace
          </p>
          <h2 className="mt-1 font-display text-[clamp(19px,2.6vw,24px)] font-extrabold tracking-[-0.02em] text-navy dark:text-secondary-foreground">
            One photo, the whole workspace
          </h2>
          <p className="mt-1.5 max-w-[58ch] text-[13.5px] leading-relaxed text-muted-foreground">
            Drop a photo once and work on it with the tools that live here —
            switch tools without re-uploading. One photo at a time;
            everything runs on your device, so a bigger picture simply uses
            more of your own hardware, never a queue.
          </p>
        </div>
        {file && (
          <button
            type="button"
            onClick={clearFile}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-[12.5px] font-semibold text-muted-foreground transition hover:border-primary hover:text-primary"
            title="Back to the intake — the current photo is dropped from the tab's memory"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Change image
          </button>
        )}
      </div>

      {tools.length >= 2 && (
        <div
          role="group"
          aria-label="Workspace tools"
          className="mt-4 flex flex-wrap items-center gap-2"
          data-testid="studio-switcher"
        >
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === active.id}
              onClick={() => setActiveId(t.id)}
              className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${
                t.id === active.id
                  ? "border-primary bg-secondary text-secondary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground" data-testid="studio-active-line">
        {active.studioLine}
      </p>

      <div className="mt-4">
        {file ? (
          <Host
            sessionFile={file}
            onSessionEmpty={clearFile}
            embedded
          />
        ) : (
          <div className="space-y-2" data-testid="studio-intake">
            <ImageDropZone onFiles={onFiles} />
            <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
              <ImageOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Nothing is uploaded — the photo is read straight from your
              device into this tab, and closing the tab erases every trace.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

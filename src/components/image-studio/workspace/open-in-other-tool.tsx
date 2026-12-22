"use client";

/**
 * FreeSeak — "Open this image in another tool" (v1.16.13b, Part 3.2).
 *
 * The ONE explicit carry-over path between tools (plain navigation always
 * starts clean). Picking a tool renders the current image — with the
 * adjustments still pending, exactly what the export would hold — into a
 * file on this device and hands it to the chosen tool through the session
 * hand-off; the filename stays. Batch is absent on purpose: it takes many
 * files, one image moves here.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { IMAGE_TOOL_IDS } from "@/image-studio/registry/tool-registry";
import { useFileHandoff } from "@/lib/file-handoff";
import { imageToolById } from "@/image-studio/registry/tool-registry";

export function OpenInOtherTool({ currentToolId }: { currentToolId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const targets = IMAGE_TOOL_IDS.filter((id) => id !== currentToolId && id !== "batch-image");

  const openIn = async (target: string) => {
    const st = useStudioDoc.getState();
    if (!st.document || busy) return;
    setBusy(target);
    try {
      const result = await st.renderEditedToBlob();
      if (!result) {
        setBusy(null);
        return;
      }
      useFileHandoff.getState().handOff(result.file, target);
      router.push(`/tools/${target}`);
    } catch {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-[12px] border border-border bg-secondary/40 px-3 py-2.5" data-testid="open-in-other-tool">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-foreground/90">
        <ArrowRightLeft className="size-3.5 text-primary" aria-hidden />
        Open this image in…
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {targets.map((id) => {
          const tool = imageToolById(id);
          if (!tool) return null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => void openIn(id)}
              disabled={busy !== null}
              className="h-7 rounded-full border border-border bg-card px-2.5 text-[12px] font-semibold text-foreground/85 transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
              data-testid={`open-in-${id}`}
            >
              {busy === id ? "Preparing…" : tool.name}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
        Your image travels with everything you applied so far — nothing uploads.
      </p>
    </div>
  );
}

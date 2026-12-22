"use client";

/**
 * FreeSeak Image Studio — the Retouch panel (v1.15.01, wave V1.17).
 *
 * Four brushes (blur / sharpen / desaturate / clone), size and strength,
 * a marquee selection scoping every stroke, and an undo for the
 * uncommitted strokes. Painting happens on the canvas overlay
 * (RetouchCanvasOverlay in canvas-area); the brush settings live in the
 * store's interaction slice, where the overlay reads them — the same
 * one-store contract every panel and overlay follows. Apply commits the
 * drafted strokes as ONE reversible Retouch layer.
 */

import { useEffect } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStudioDoc } from "@/image-studio/document/document-store";
import type { RetouchMode } from "@/lib/retouch-engine";
import { ApplyRow, GroupHeading, SliderRow } from "../controls";

const BRUSHES: { mode: RetouchMode; label: string; hint: string }[] = [
  { mode: "heal", label: "Heal", hint: "Best for small spots, dust, pimples, small objects — the area is filled from around it." },
  { mode: "blur", label: "Blur", hint: "Soften a stranger, a background, a shiny patch." },
  { mode: "sharpen", label: "Sharpen", hint: "Crisp up detail the camera missed." },
  { mode: "smooth", label: "Skin soften", hint: "Gentle smoothing that keeps the skin's own texture." },
  { mode: "dodge", label: "Brighten", hint: "Lighten a shadowed patch." },
  { mode: "burn", label: "Darken", hint: "Deepen a too-bright patch." },
  { mode: "saturate", label: "Saturate", hint: "Boost the colour in a washed-out area." },
  { mode: "desaturate", label: "Desaturate", hint: "Calm a loud colour patch to grey." },
  { mode: "pixelate", label: "Pixelate", hint: "Turn a patch into blocks — baked into the saved file." },
  { mode: "redeye", label: "Red-eye", hint: "Tap the eye's centre; the red is replaced." },
  { mode: "clone", label: "Clone", hint: "Copy a clean area over a flaw." },
];

export function RetouchSettingsPanel() {
  const drafts = useStudioDoc((s) => s.drafts);
  const undoRetouchStroke = useStudioDoc((s) => s.undoRetouchStroke);
  const applyRetouchDraft = useStudioDoc((s) => s.applyRetouchDraft);
  const clearRetouchDraft = useStudioDoc((s) => s.clearRetouchDraft);
  const selection = useStudioDoc((s) => s.selection);
  const setSelection = useStudioDoc((s) => s.setSelection);
  const interaction = useStudioDoc((s) => s.interaction);
  const setInteraction = useStudioDoc((s) => s.setInteraction);
  const draftStrokes = drafts.retouchStrokes ?? [];

  /* the tool owns the canvas pointer while its panel is open */
  useEffect(() => {
    setInteraction({ mode: "retouch-brush" });
    return () => setInteraction({ mode: "none" });
  }, [setInteraction]);

  const brush = interaction.retouchBrush;
  const patchBrush = (p: Partial<typeof brush>) => setInteraction({ retouchBrush: { ...brush, ...p } });
  const brushBlock = (interaction.retouchBrush as { block?: number }).block ?? 12;

  return (
    <div className="flex flex-col gap-2" data-testid="studio-panel-retouch">
      <GroupHeading>Brush</GroupHeading>
      <div className="grid grid-cols-2 gap-1.5">
        {BRUSHES.map((b) => (
          <button
            key={b.mode}
            type="button"
            onClick={() => patchBrush({ mode: b.mode })}
            aria-pressed={brush.mode === b.mode}
            className="rounded-lg border border-border px-2.5 py-1.5 text-[12px] font-semibold text-muted-foreground transition hover:border-primary/50 hover:text-foreground aria-pressed:border-primary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          >
            {b.label}
          </button>
        ))}
      </div>
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        {BRUSHES.find((b) => b.mode === brush.mode)!.hint}
      </p>

      <GroupHeading>Size and strength</GroupHeading>
      <SliderRow id="retouch-size" label="Size" value={Math.round(brush.sizePct * 100)} min={1} max={50} unit="%" defaultValue={8} onChange={(v) => patchBrush({ sizePct: v / 100 })} />
      <SliderRow id="retouch-strength" label="Strength" value={brush.strength} min={1} max={100} unit="%" defaultValue={60} onChange={(v) => patchBrush({ strength: v })} />
      {brush.mode === "clone" && (
        <>
          <SliderRow id="retouch-clone-x" label="Source offset X" value={Number(brush.cloneOffset.x.toFixed(2))} min={-0.5} max={0.5} step={0.02} defaultValue={-0.12} onChange={(v) => patchBrush({ cloneOffset: { ...brush.cloneOffset, x: v } })} />
          <SliderRow id="retouch-clone-y" label="Source offset Y" value={Number(brush.cloneOffset.y.toFixed(2))} min={-0.5} max={0.5} step={0.02} defaultValue={0} onChange={(v) => patchBrush({ cloneOffset: { ...brush.cloneOffset, y: v } })} />
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            The brush copies from this offset — a negative X takes pixels from the LEFT of where you paint.
          </p>
        </>
      )}
      {brush.mode === "pixelate" && (
        <SliderRow
          id="retouch-block"
          label="Block size"
          value={brushBlock}
          min={2}
          max={64}
          unit="px"
          defaultValue={12}
          onChange={(v) => patchBrush({ block: v })}
        />
      )}
      {brush.mode === "redeye" && (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Tap once in the middle of the red part of the eye. A small brush works best — make it smaller with Size above.
        </p>
      )}

      <GroupHeading>Scope</GroupHeading>
      {selection ? (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          A selection is active ({Math.round(selection.w * 100)}% × {Math.round(selection.h * 100)}% of the frame) — strokes are limited to it.{" "}
          <button type="button" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={() => setSelection(null)}>
            Clear selection
          </button>
        </p>
      ) : (
        <p className="text-[12px] leading-relaxed text-muted-foreground">
          Optional: press “Select area” under the canvas and drag a rectangle to limit strokes to it.
        </p>
      )}

      <GroupHeading>Uncommitted strokes</GroupHeading>
      <div className="flex items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" className="h-7 gap-1 px-2 text-[12px]" onClick={undoRetouchStroke} disabled={draftStrokes.length === 0}>
          <Undo2 className="size-3" aria-hidden /> Undo stroke
        </Button>
        <span className="font-mono text-[12px] text-muted-foreground" aria-live="polite">
          {draftStrokes.length}
        </span>
      </div>

      <ApplyRow
        onApply={applyRetouchDraft}
        onReset={clearRetouchDraft}
        applyLabel="APPLY"
        note="What you painted becomes part of the picture — Undo reaches it."
      />
    </div>
  );
}

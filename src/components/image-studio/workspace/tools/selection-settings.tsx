"use client";

/**
 * FreeSeak Image Studio — the SELECTION SETTINGS PANEL (v1.16.05).
 *
 * The right-panel half of the Selection System (the Improved Plan's §4.1):
 * Auto mode first (sensible defaults, one gesture on the canvas),
 * Advanced expands the numbers; the four combining MODES and the
 * commands (all / invert / feather / clear / undo) are visible buttons —
 * modifier keys are shortcuts, never the only way. Numeric position and
 * size fields are primary controls for the rectangle and the ellipse.
 * This panel never touches pixels: it manages the selection only.
 */

import { useRef } from "react";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { planRender } from "@/image-studio/rendering/render-plan";
import { useSelectionStore } from "@/image-studio/selection/selection-store";
import { Button } from "@/components/ui/button";
import { GroupHeading } from "../controls";
import { Trash2, Undo2 } from "lucide-react";

export function SelectionSettingsPanel({ toolId }: { toolId?: string }) {
  const document = useStudioDoc((s) => s.document);
  const active = useSelectionStore((s) => s.active);
  const mode = useSelectionStore((s) => s.mode);
  const setMode = useSelectionStore((s) => s.setMode);
  const wandTolerance = useSelectionStore((s) => s.wandTolerance);
  const setWandTolerance = useSelectionStore((s) => s.setWandTolerance);
  const wandContiguous = useSelectionStore((s) => s.wandContiguous);
  const setWandContiguous = useSelectionStore((s) => s.setWandContiguous);
  const lassoSmoothing = useSelectionStore((s) => s.lassoSmoothing);
  const setLassoSmoothing = useSelectionStore((s) => s.setLassoSmoothing);
  const brushSize = useSelectionStore((s) => s.brushSize);
  const setBrushSize = useSelectionStore((s) => s.setBrushSize);
  const brushAdd = useSelectionStore((s) => s.brushAdd);
  const setBrushAdd = useSelectionStore((s) => s.setBrushAdd);
  const featherRadius = useSelectionStore((s) => s.featherRadius);
  const setFeatherRadius = useSelectionStore((s) => s.setFeatherRadius);
  const invert = useSelectionStore((s) => s.invert);
  const selectAll = useSelectionStore((s) => s.selectAll);
  const clear = useSelectionStore((s) => s.clear);
  const applyFeather = useSelectionStore((s) => s.applyFeather);
  const fillColor = useRef("#f59e0b");
  const gradFrom = useRef("#38bdf8");
  const gradTo = useRef("#0f766e");
  const gradDir = useRef<"h" | "v" | "diag" | "radial">("v");
  const revertLast = useSelectionStore((s) => s.revertLast);
  const plan = document ? planRender(document) : null;

  return (
    <div className="flex flex-col gap-3.5" data-testid="studio-selection-settings">
      {/* the honest status line */}
      <div
        className={`rounded-[11px] border px-3 py-2.5 text-[12px] leading-relaxed ${
          active && active.selectedPixels > 0
            ? "border-primary/40 bg-secondary text-foreground"
            : "border-border bg-muted/40 text-muted-foreground"
        }`}
        data-testid="studio-selection-status"
      >
        {active && active.selectedPixels > 0 ? (
          <>
            <span className="font-semibold">Selection active</span> · {active.selectedPixels.toLocaleString()} px ·{" "}
            {Math.round(active.bounds.w)} × {Math.round(active.bounds.h)} px bounds ·{" "}
            {active.featherRadius > 0 ? `feather ${active.featherRadius} px · ` : ""}
            {active.source}
          </>
        ) : (
          <>
            No selection. Drag on the canvas (or paint with the brush) — the next tone, retouch or privacy
            operation will apply only inside the selection.
          </>
        )}
      </div>

      {/* the modes — visible buttons first (§3.2); Shift = add, Alt = subtract */}
      <div>
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Combine mode</p>
        <div className="mt-1.5 grid grid-cols-4 gap-1" role="radiogroup" aria-label="Selection combine mode">
          {(["replace", "add", "subtract", "intersect"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-[9px] border px-1.5 py-1.5 text-[11px] font-semibold capitalize transition ${
                mode === m
                  ? "border-primary bg-secondary text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`studio-selection-mode-${m}`}
            >
              {m}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Shift-drag adds, Alt-drag subtracts — these buttons are the primary way.
        </p>
      </div>

      {/* per-tool settings */}
      {toolId === "selection-rectangle" || toolId === "selection-ellipse" ? (
        <div>
          <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
            {toolId === "selection-ellipse" ? "Ellipse" : "Rectangle"} — drag on the canvas
          </p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
            Drag the shape on the picture. Hold Shift for a square/circle. Exact numbers come with the
            committed selection — the honest bounds show in the status above.
          </p>
        </div>
      ) : null}

      {toolId === "selection-lasso" ? (
        <div>
          <label className="flex items-center justify-between text-[12px] font-semibold text-foreground">
            Edge smoothing
            <span className="font-mono text-[11px] text-muted-foreground">{lassoSmoothing}</span>
          </label>
          <input
            type="range"
            min={0}
            max={10}
            value={lassoSmoothing}
            onChange={(e) => setLassoSmoothing(Number(e.target.value))}
            className="mt-1.5 w-full accent-primary"
            aria-label="Lasso edge smoothing"
            data-testid="studio-selection-lasso-smoothing"
          />
          <p className="mt-1 text-[11px] text-muted-foreground">
            Cuts the corners of a shaky hand — the shape closes itself when you release.
          </p>
        </div>
      ) : null}

      {toolId === "selection-wand" ? (
        <div className="flex flex-col gap-2.5">
          <label className="flex items-center justify-between text-[12px] font-semibold text-foreground">
            Tolerance
            <span className="font-mono text-[11px] text-muted-foreground">{wandTolerance}</span>
          </label>
          <input
            type="range"
            min={0}
            max={255}
            value={wandTolerance}
            onChange={(e) => setWandTolerance(Number(e.target.value))}
            className="w-full accent-primary"
            aria-label="Magic wand tolerance"
            data-testid="studio-selection-wand-tolerance"
          />
          <label className="flex items-center gap-2 text-[12px] text-foreground">
            <input
              type="checkbox"
              checked={wandContiguous}
              onChange={(e) => setWandContiguous(e.target.checked)}
              className="size-3.5 accent-primary"
              data-testid="studio-selection-wand-contiguous"
            />
            Contiguous — only pixels connected to the click
          </label>
          <p className="text-[11px] text-muted-foreground">
            Reads the preview you see; runs entirely on your device. Turn contiguity off to select every
            matching pixel in the frame.
          </p>
        </div>
      ) : null}

      {toolId === "selection-brush" ? (
        <div className="flex flex-col gap-2.5">
          <label className="flex items-center justify-between text-[12px] font-semibold text-foreground">
            Brush size
            <span className="font-mono text-[11px] text-muted-foreground">{brushSize} px</span>
          </label>
          <input
            type="range"
            min={4}
            max={200}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="w-full accent-primary"
            aria-label="Selection brush size"
            data-testid="studio-selection-brush-size"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setBrushAdd(true)}
              className={`rounded-[9px] border px-2 py-1.5 text-[11.5px] font-semibold transition ${
                brushAdd ? "border-primary bg-secondary text-primary" : "border-border bg-card text-muted-foreground"
              }`}
              data-testid="studio-selection-brush-add"
            >
              Paint in
            </button>
            <button
              type="button"
              onClick={() => setBrushAdd(false)}
              className={`rounded-[9px] border px-2 py-1.5 text-[11.5px] font-semibold transition ${
                !brushAdd ? "border-primary bg-secondary text-primary" : "border-border bg-card text-muted-foreground"
              }`}
              data-testid="studio-selection-brush-remove"
            >
              Erase out
            </button>
          </div>
        </div>
      ) : null}

      {/* v1.16.07 - the SELECTION ACTIONS: Delete / Fill colour / Fill gradient.
          Each commits as ONE reversible pixelEdit layer the engine bakes - the
          same reversibility every studio edit has. Delete makes the contents
          transparent (a JPEG export flattens that to white; PNG keeps it). */}
      <GroupHeading>Selection actions</GroupHeading>
      <div className="flex flex-wrap gap-1.5" data-testid="studio-selection-actions">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-[11.5px]"
          disabled={!active}
          title="Delete the selection's contents (makes them transparent)"
          onClick={() => {
            const sel = useSelectionStore.getState().active;
            if (sel) useStudioDoc.getState().commitPixelEdit({ kind: "erase" }, { data: sel.data, width: sel.width, height: sel.height });
          }}
          data-testid="studio-selection-delete"
        >
          <Trash2 className="mr-1 size-3" aria-hidden />
          Delete
        </Button>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <input
          type="color"
          defaultValue="#f59e0b"
          onChange={(e) => { fillColor.current = e.target.value; }}
          className="size-7 shrink-0 cursor-pointer rounded-[8px] border border-border bg-card"
          aria-label="Fill colour"
          data-testid="studio-selection-fill-color"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 flex-1 text-[11.5px]"
          disabled={!active}
          onClick={() => {
            const sel = useSelectionStore.getState().active;
            if (sel) useStudioDoc.getState().commitPixelEdit({ kind: "fill", fill: { kind: "solid", color: fillColor.current } }, { data: sel.data, width: sel.width, height: sel.height });
          }}
          data-testid="studio-selection-fill-apply"
        >
          Fill colour
        </Button>
      </div>
      <div className="mt-1.5 flex flex-col gap-1.5" data-testid="studio-selection-gradient">
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            defaultValue="#38bdf8"
            onChange={(e) => { gradFrom.current = e.target.value; }}
            className="size-7 shrink-0 cursor-pointer rounded-[8px] border border-border bg-card"
            aria-label="Gradient start colour"
            data-testid="studio-selection-gradient-from"
          />
          <input
            type="color"
            defaultValue="#0f766e"
            onChange={(e) => { gradTo.current = e.target.value; }}
            className="size-7 shrink-0 cursor-pointer rounded-[8px] border border-border bg-card"
            aria-label="Gradient end colour"
            data-testid="studio-selection-gradient-to"
          />
          <select
            defaultValue="v"
            onChange={(e) => { gradDir.current = e.target.value as "h" | "v" | "diag" | "radial"; }}
            className="h-8 flex-1 rounded-[9px] border border-border bg-card px-1.5 text-[11.5px] text-foreground"
            aria-label="Gradient direction"
            data-testid="studio-selection-gradient-dir"
          >
            <option value="v">Vertical</option>
            <option value="h">Horizontal</option>
            <option value="diag">Diagonal</option>
            <option value="radial">Radial</option>
          </select>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-[11.5px]"
          disabled={!active}
          onClick={() => {
            const sel = useSelectionStore.getState().active;
            if (sel) useStudioDoc.getState().commitPixelEdit({ kind: "fill", fill: { kind: "gradient", color: gradFrom.current, colorTo: gradTo.current, direction: gradDir.current } }, { data: sel.data, width: sel.width, height: sel.height });
          }}
          data-testid="studio-selection-gradient-apply"
        >
          Fill gradient
        </Button>
      </div>

      {/* the commands (§4.1) */}
      <div>
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Commands</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[11.5px]"
            disabled={!plan}
            onClick={() => plan && selectAll(plan.outputW, plan.outputH)}
            data-testid="studio-selection-all"
          >
            Select all
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[11.5px]"
            disabled={!active}
            onClick={() => invert()}
            data-testid="studio-selection-invert"
          >
            Invert
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[11.5px]"
            disabled={!active}
            onClick={() => applyFeather()}
            data-testid="studio-selection-feather"
          >
            Feather {featherRadius > 0 ? `${featherRadius} px` : ""}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[11.5px]"
            disabled={!active}
            onClick={() => revertLast()}
            data-testid="studio-selection-undo"
          >
            <Undo2 className="size-3" aria-hidden /> Undo selection
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[11.5px]"
            disabled={!active}
            onClick={() => clear()}
            data-testid="studio-selection-clear"
          >
            Clear
          </Button>
        </div>
        <label className="mt-2.5 flex items-center justify-between text-[12px] font-semibold text-foreground">
          Feather radius
          <span className="font-mono text-[11px] text-muted-foreground">{featherRadius} px</span>
        </label>
        <input
          type="range"
          min={0}
          max={40}
          value={featherRadius}
          onChange={(e) => setFeatherRadius(Number(e.target.value))}
          className="mt-1 w-full accent-primary"
          aria-label="Feather radius"
          data-testid="studio-selection-feather-radius"
        />
        <p className="mt-1 text-[11px] text-muted-foreground">
          Feathering softens the boundary so the next operation blends instead of cutting — measured in
          pixels, previewed before you apply it.
        </p>
      </div>

      {/* where the selection bites (§1: the shared capability) */}
      <div className="rounded-[11px] border border-border bg-muted/30 px-3 py-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
        <span className="font-semibold text-foreground">How it bites:</span> the tone, retouch and privacy
        operations blend only inside this selection — the rest of the picture keeps its pixels exactly.
        Crop, rotate or resize clears the selection honestly (a mask pinned to an old frame would lie).
      </div>
    </div>
  );
}

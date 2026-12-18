"use client";

/**
 * FreeSeak Image Studio — the LAYER PROPERTIES sheet (v1.16.01, the
 * interface specification §5.6): the right panel's content when a layer
 * is selected on the Layers tab. "This allows the user to control
 * individual document elements without leaving the main workspace."
 *
 * Everything shown is real: the layer's own facts (name, kind, state,
 * what it holds) and the operations the document engine supports
 * (rename, duplicate, reorder, delete, edit with the owning tool).
 * Opacity, blend modes, masks and layer effects are named honestly as
 * not supported by this layer kind yet — no fake sliders.
 */

import { useState } from "react";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { renameLayer, removeLayer, duplicateLayer } from "@/image-studio/document/commands";
import { LAYER_DEFINITIONS, layerRank } from "@/image-studio/registry/layer-registry";
import { ImageToolIcon } from "./tool-icon-map";
import type { ImageLayer } from "@/image-studio/document/document-types";

export function LayerPropertiesPanel() {
  const document = useStudioDoc((s) => s.document);
  const selectedLayerId = useStudioDoc((s) => s.selectedLayerId);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");

  if (!document) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-y-auto px-5 pb-6 pt-5" data-testid="studio-layer-properties">
        <p className="text-[12.5px] leading-relaxed text-muted-foreground">
          Open a photo first — its layers appear in the left panel of the Layers tab.
        </p>
      </div>
    );
  }

  const layer = document.layers.find((l) => l.id === selectedLayerId) ?? null;

  if (!layer) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-y-auto px-5 pb-6 pt-5" data-testid="studio-layer-properties">
        <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-primary">Layers</p>
        <h3 className="mt-1 font-serif text-[21px] font-semibold leading-[1.1] text-foreground">Layer properties</h3>
        <p className="mt-3 text-[12.5px] leading-relaxed text-muted-foreground">
          {document.layers.length === 0
            ? "This document has no layers yet — commit an operation from any tool and it becomes one."
            : "Select a layer in the left panel to see and control its properties here."}
        </p>
      </div>
    );
  }

  const act = (fn: () => boolean) => {
    if (!fn()) {
      const err = useStudioDoc.getState().lastCommandError;
      if (err) toast.error(err);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto px-4 pb-6 pt-3.5" data-testid="studio-layer-properties">
      <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-primary">Layers</p>

      {/* name + kind */}
      <div className="mt-1 flex items-start gap-2">
        <ImageToolIcon toolId={layerIdToToolId(layer.type)} className="mt-1.5 size-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          {renaming ? (
            <Input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onBlur={() => {
                const next = renameValue.trim();
                if (next && next !== layer!.name) {
                  act(() => runCommand((doc) => renameLayer(doc, layer!.id, next), `Rename layer to “${next}”`));
                }
                setRenaming(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className="h-8 text-[13px] font-semibold"
              aria-label="Layer name"
            />
          ) : (
            <h3 className="font-serif text-[19px] font-semibold leading-[1.15] text-foreground">{layer.name}</h3>
          )}
          <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-wide text-muted-foreground">
            {layer.type} · stage {layerRank(layer.type)} of {document.layers.length}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setRenaming(true);
            setRenameValue(layer!.name);
          }}
          aria-label="Rename layer"
          title="Rename layer"
          className="mt-0.5 shrink-0 rounded-lg border border-border bg-secondary p-1.5 text-muted-foreground transition hover:text-foreground"
        >
          <Pencil className="size-3.5" aria-hidden />
        </button>
      </div>

      {/* what this layer holds — its own real facts */}
      <div className="mt-3 rounded-[13px] border border-border bg-secondary px-3.5 py-3">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">This layer holds</p>
        <p className="mt-1.5 text-[12px] leading-relaxed text-foreground">{layerSummary(layer)}</p>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          {layer.visible ? "Visible" : "Hidden"} · {layer.locked ? "locked" : "unlocked"} ·{" "}
          {LAYER_DEFINITIONS[layer.type].maxInstances === 1 ? "single-instance" : "stackable"}
        </p>
      </div>

      {/* edit with the owning tool */}
      <button
        type="button"
        onClick={() => selectTool(layerIdToToolId(layer.type))}
        className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-[10px] bg-primary px-3 py-2 text-[12.5px] font-bold text-primary-foreground transition hover:opacity-90"
        data-testid="studio-layer-edit-with-tool"
      >
        <ImageToolIcon toolId={layerIdToToolId(layer.type)} className="size-3.5" aria-hidden />
        Edit with the {layer.type === "privacy" ? "Privacy Guard" : layer.type === "tone" ? "Curves & Levels" : owningToolName(layer.type)} tool
      </button>

      {/* operations */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => act(() => runCommand((doc) => duplicateLayer(doc, layer!.id), `Duplicate “${layer!.name}”`))}
        >
          <Copy className="size-3.5" aria-hidden />
          Duplicate
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => act(() => runCommand((doc) => removeLayer(doc, layer!.id), `Delete “${layer!.name}”`))}
        >
          <Trash2 className="size-3.5" aria-hidden />
          Delete
        </Button>
      </div>

      {/* what the engine does not support yet — said plainly */}
      <div className="mt-3 rounded-[13px] border border-dashed border-border bg-muted/40 px-3.5 py-3">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">
          Opacity, blend modes, layer masks, grouping and layer effects are not supported by this
          layer kind yet — they arrive with the compositing tools, and the interface is ready for
          them. Reordering lives in the layer list (left panel); every layer operation is one
          undoable step.
        </p>
      </div>
    </div>
  );
}

/** a sentence of the layer's own parameters — its real contents */
function layerSummary(layer: ImageLayer): string {
  switch (layer.type) {
    case "transform":
      return `A ${layer.rotation}° rotation with ${layer.flipH ? "horizontal" : "no horizontal"} and ${layer.flipV ? "vertical" : "no vertical"} flips.`;
    case "pixelEdit": {
      const action = layer.op === "erase" ? "deleted the selection's contents" : layer.op === "fill" ? "filled the selection" : "moved the selection contents";
      return `A selection action — ${action}; one reversible layer Undo reaches.`;
    }
    case "crop":
      return `A crop at ${Math.round(layer.rect.x)}, ${Math.round(layer.rect.y)} of ${Math.round(layer.rect.w)} × ${Math.round(layer.rect.h)} px${layer.straightenDeg ? `, straightened ${layer.straightenDeg}°` : ""}.`;
    case "tone": {
      const l = layer.settings.levels;
      const curvePoints = layer.settings.curve.master.length + layer.settings.curve.r.length + layer.settings.curve.g.length + layer.settings.curve.b.length;
      return `A tonal map: input black ${l.inBlack}, white ${l.inWhite}, gamma ${l.inGamma}${curvePoints ? `, a ${curvePoints}-point curve` : ""} (mode: ${layer.settings.mode}).`;
    }
    case "enhance": {
      const s = layer.settings as unknown as Record<string, unknown>;
      const keys = Object.keys(s ?? {}).filter((k) => typeof s[k] === "number" && s[k] !== 0);
      return `An enhancement pass${keys.length ? ` with ${keys.length} tuned setting${keys.length > 1 ? "s" : ""}` : ""} — reversible, never baked into the photo.`;
    }
    case "retouch":
      return `${layer.strokes.length} brush stroke${layer.strokes.length > 1 ? "s" : ""} (blur, sharpen, desaturate or clone).`;
    case "privacy":
      return `${layer.regions.length} redaction region${layer.regions.length > 1 ? "s" : ""} — blurred, pixelated or blacked out, baked into every export.`;
    case "resize":
      return `An output-dimension change — the document's single resize to ${layer.settings.mode} target.`;
  }
}

function owningToolName(type: ImageLayer["type"]): string {
  switch (type) {
    case "transform":
    case "crop":
      return "Crop";
    case "enhance":
      return "Enhance";
    case "tone":
      return "Curves & Levels";
    case "retouch":
      return "Retouch";
    case "privacy":
      return "Privacy Guard";
    case "pixelEdit":
      return "Selection";
    case "resize":
      return "Resize";
  }
}

/** a layer type is edited by the tool that owns it — registry lookup */
function layerIdToToolId(type: ImageLayer["type"]): string {
  switch (type) {
    case "transform":
    case "crop":
      return "crop-image";
    case "enhance":
      return "enhance-image";
    case "tone":
      return "tone-image";
    case "retouch":
      return "retouch-image";
    case "privacy":
      return "privacy-guard";
    case "pixelEdit":
      return "selection-rectangle";
    case "resize":
      return "resize-image";
  }
}

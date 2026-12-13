"use client";

/**
 * FreeSeak Image Studio — the right panel: Layers and History (v1.14.0).
 *
 * Two tabs, one editing area (section 8). The layer list shows the
 * original asset as a PROTECTED source entry — never deletable, never
 * destructively editable — followed by the ordered layer stack with
 * visibility, lock, rename, duplicate, delete and same-type reordering;
 * every refusal explains itself (aria-live). The history tab lists
 * document changes with undo/redo and jump-to-state.
 */

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Layers as LayersIcon,
  History as HistoryIcon,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { setLayerState, removeLayer, duplicateLayer, reorderLayer, renameLayer } from "@/image-studio/document/commands";
import { LAYER_DEFINITIONS } from "@/image-studio/registry/layer-registry";
import { ImageToolIcon } from "./tool-icon-map";
import { HistoryPanel } from "./history-panel";

export function RightPanel() {
  const rightTab = useStudioDoc((s) => s.rightTab);
  const setRightTab = useStudioDoc((s) => s.setRightTab);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const requestClose = useStudioDoc((s) => s.requestClose);
  /* the badge follows the document (v1.16.0: it used to read the store
     once, outside React, and never changed) */
  const layerCount = useStudioDoc((s) => s.document?.layers.length ?? 0);

  return (
    <aside className="flex h-full flex-col overflow-y-auto" aria-label="Layers and history" data-testid="studio-right-panel-root">
      <div className="flex-none px-4 pt-3.5">
        <div className="flex gap-0.5 rounded-[11px] border border-border bg-secondary p-[3px]" role="tablist" aria-label="Right panel tabs">
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === "layers"}
            onClick={() => setRightTab("layers")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-semibold transition ${
              rightTab === "layers" ? "bg-card text-foreground shadow-[0_1px_5px_rgba(32,41,56,0.14)]" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <LayersIcon className="size-3.5" aria-hidden />
            Layers
            <span className="rounded-full bg-accent px-1.5 py-0.5 font-mono text-[9px] text-primary">{layerCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={rightTab === "history"}
            onClick={() => setRightTab("history")}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-semibold transition ${
              rightTab === "history" ? "bg-card text-foreground shadow-[0_1px_5px_rgba(32,41,56,0.14)]" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <HistoryIcon className="size-3.5" aria-hidden />
            History
          </button>
        </div>
      </div>
      {rightTab === "layers" ? <LayerList /> : <HistoryPanel />}

      {/* the FreeSeak receipt: the session's honest totals + the exit */}
      <div className="mt-auto flex-none border-t border-border px-4 py-3" data-testid="studio-receipt">
        <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3">
          <p className="flex items-baseline justify-between font-mono text-[10px] font-bold tracking-[0.14em] text-foreground">
            FREESEAK <span className="text-[8.5px] text-muted-foreground">PAID IN FULL</span>
          </p>
          <p className="mt-1.5 flex items-baseline justify-between text-[11.5px] text-muted-foreground">
            <span>Edits this session</span>
            <span className="font-mono font-bold text-foreground">{historyDepth.past}</span>
          </p>
          <p className="mt-1 flex items-baseline justify-between text-[11.5px] text-muted-foreground">
            <span>Uploaded to servers</span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">0 files</span>
          </p>
        </div>
        <button
          type="button"
          onClick={requestClose}
          className="mt-2 w-full rounded-[10px] border border-border px-3 py-2 text-[12px] font-semibold text-muted-foreground transition hover:border-destructive/40 hover:text-destructive"
          data-testid="studio-close-doc"
        >
          Close this document
        </button>
      </div>
    </aside>
  );
}

function LayerList() {
  const document = useStudioDoc((s) => s.document)!;
  const selectedLayerId = useStudioDoc((s) => s.selectedLayerId);
  const selectLayer = useStudioDoc((s) => s.selectLayer);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const act = (fn: () => boolean) => {
    /* refusals surface through the store's aria-live region + a toast */
    if (!fn()) {
      const err = useStudioDoc.getState().lastCommandError;
      if (err) toast.error(err);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-1.5 px-2 pb-3" data-testid="studio-layer-list">
      {/* the protected source asset — visually distinct, never editable */}
      <div
        className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/50 px-2.5 py-2"
        data-testid="studio-original-asset"
        aria-label="Original image (protected source)"
      >
        <ImageIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-muted-foreground">
          {document.asset.fileName}
        </span>
        <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wide text-secondary-foreground">
          Source
        </span>
      </div>

      {document.layers.length === 0 && (
        <p className="px-1 py-2 text-[12px] leading-relaxed text-muted-foreground">
          No edits yet — commit an operation from a tool and it becomes a
          reversible layer here.
        </p>
      )}

      {document.layers.map((layer, index) => {
        const selected = layer.id === selectedLayerId;
        return (
          <div
            key={layer.id}
            className={`rounded-lg border px-2 py-1.5 transition ${
              selected ? "border-primary bg-secondary/60" : "border-border bg-card"
            }`}
            data-testid="studio-layer-item"
          >
            <div className="flex items-center gap-1.5">
              <ImageToolIcon toolId={layerIdToToolId(layer.type)} className="size-3.5 shrink-0 text-primary" aria-hidden />
              {renamingId === layer.id ? (
                <Input
                  autoFocus
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  onBlur={() => {
                    /* an empty or unchanged name leaves the layer alone */
                    const next = renameValue.trim();
                    if (next && next !== layer.name) {
                      act(() => runCommand((doc) => renameLayer(doc, layer.id, next), `Rename layer to “${next}”`));
                    }
                    setRenamingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  }}
                  className="h-6 text-[12px]"
                  aria-label="Layer name"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => selectLayer(layer.id)}
                  className="min-w-0 flex-1 truncate text-left text-[12px] font-semibold text-foreground"
                  aria-pressed={selected}
                  title={layer.name}
                >
                  {layer.name}
                </button>
              )}
              <span className="font-mono text-[9.5px] uppercase text-muted-foreground">{layer.type}</span>
            </div>
            <div className="mt-1 flex items-center gap-0.5">
              <IconAction label={layer.visible ? "Hide layer" : "Show layer"} onAct={() => act(() => runCommand((doc) => setLayerState(doc, layer.id, { visible: !layer.visible }), layer.visible ? `Hide “${layer.name}”` : `Show “${layer.name}”`))}>
                {layer.visible ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
              </IconAction>
              <IconAction label={layer.locked ? "Unlock layer" : "Lock layer"} onAct={() => act(() => runCommand((doc) => setLayerState(doc, layer.id, { locked: !layer.locked }), layer.locked ? `Unlock “${layer.name}”` : `Lock “${layer.name}”`))}>
                {layer.locked ? <Lock className="size-3.5" aria-hidden /> : <LockOpen className="size-3.5" aria-hidden />}
              </IconAction>
              <IconAction label="Rename layer" onAct={() => { setRenamingId(layer.id); setRenameValue(layer.name); }}>
                <Pencil className="size-3.5" aria-hidden />
              </IconAction>
              <IconAction label="Duplicate layer" onAct={() => act(() => runCommand((doc) => duplicateLayer(doc, layer.id), `Duplicate “${layer.name}”`))}>
                <Copy className="size-3.5" aria-hidden />
              </IconAction>
              <IconAction
                label={`Move layer ${index > 0 ? "up" : ""}`}
                disabled={index === 0}
                onAct={() => act(() => runCommand((doc) => reorderLayer(doc, layer.id, "up"), `Move “${layer.name}” up`))}
              >
                <ArrowUp className="size-3.5" aria-hidden />
              </IconAction>
              <IconAction
                label={`Move layer ${index < document.layers.length - 1 ? "down" : ""}`}
                disabled={index === document.layers.length - 1}
                onAct={() => act(() => runCommand((doc) => reorderLayer(doc, layer.id, "down"), `Move “${layer.name}” down`))}
              >
                <ArrowDown className="size-3.5" aria-hidden />
              </IconAction>
              <IconAction label="Delete layer" onAct={() => act(() => runCommand((doc) => removeLayer(doc, layer.id), `Delete “${layer.name}”`))}>
                <Trash2 className="size-3.5" aria-hidden />
              </IconAction>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function IconAction({
  label,
  onAct,
  disabled,
  children,
}: {
  label: string;
  onAct: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-6 w-6 p-0"
      onClick={onAct}
      disabled={disabled}
      aria-label={label}
      title={label}
    >
      {children}
    </Button>
  );
}

/** a layer type is edited by the tool that owns it — registry lookup
    (v1.15.01: the three wave layer types join the map) */
function layerIdToToolId(type: keyof typeof LAYER_DEFINITIONS): string {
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
    case "resize":
      return "resize-image";
  }
}

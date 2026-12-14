"use client";

/**
 * FreeSeak Image Studio — the LEFT PANEL (v1.16.01, the interface
 * specification §4): tool discovery and tool selection.
 *
 * "The Left Panel helps users choose WHAT to do; the Right Panel
 * controls HOW." Its contents follow the active top tab — only the
 * tools of the selected functional area, never the whole catalogue.
 * Real tools come from the tool registry; the specification's groups
 * whose engines FreeSeak does not ship yet render in place, clearly
 * disabled and honestly labelled (never presented as available).
 *
 * Behaviours (§4.2): collapsible categories, cross-tab search (finding
 * "Brightness" on the Transform tab says it lives in Edit and navigates
 * there on click), recently used tools, favourites, and a collapse
 * control of the panel's own. On the Layers tab the panel becomes the
 * layer list + document history — the layer management area.
 */

import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Pencil,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { imageToolsForTab, imageToolById } from "@/image-studio/registry/tool-registry";
import { PLANNED_TAB_CATEGORIES, studioTabById, type StudioTabId } from "@/image-studio/registry/studio-tabs";
import { searchTools, TOOL_SEARCH_ENTRIES } from "@/image-studio/registry/tool-search";
import { setLayerState, removeLayer, duplicateLayer, reorderLayer, renameLayer } from "@/image-studio/document/commands";
import { LAYER_DEFINITIONS } from "@/image-studio/registry/layer-registry";
import { ImageToolIcon, StudioTabIcon } from "./tool-icon-map";
import { HistoryPanel } from "./history-panel";

export function LeftPanel() {
  const activeTab = useStudioDoc((s) => s.activeTab);
  const [query, setQuery] = useState("");
  const searching = query.trim().length > 0;
  const tab = studioTabById(activeTab);

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="studio-left-panel-root">
      {/* A. the panel header: area name, search, collapse */}
      <div className="flex-none border-b border-border px-3.5 pb-2.5 pt-3" data-testid="studio-left-panel-header">
        <div className="flex items-center gap-1.5">
          <StudioTabIcon tabId={tab.id} className="size-3.5 text-primary" aria-hidden />
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-foreground" data-testid="studio-left-panel-area">
            {tab.label}
          </p>
        </div>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all tools…"
            aria-label="Search all Image Studio tools"
            className="h-8 pl-8 text-[12.5px]"
            data-testid="studio-tool-search"
          />
          {searching && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear the tool search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* the panel body: search results, or the tab's tool groups */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {searching ? <SearchResults query={query} /> : activeTab === "layers" ? <LayersTabBody /> : <TabToolsBody tab={activeTab} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* search — across every tab, with the tab each result belongs to     */
/* ------------------------------------------------------------------ */

function SearchResults({ query }: { query: string }) {
  const results = useMemo(() => searchTools(query), [query]);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const favouriteToolIds = useStudioDoc((s) => s.favouriteToolIds);
  const toggleFavourite = useStudioDoc((s) => s.toggleFavourite);

  if (results.length === 0) {
    return (
      <p className="px-4 py-3 text-[12.5px] leading-relaxed text-muted-foreground" data-testid="studio-search-empty">
        No tool matches “{query}”. {TOOL_SEARCH_ENTRIES.length} tools are searched — every tab, including the ones not built yet.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-1 p-2" data-testid="studio-search-results">
      {results.map((r) => {
        const tool = imageToolById(r.id);
        const tab = studioTabById(r.tab);
        return (
          <li key={r.id}>
            <div
              className={`flex items-center gap-1.5 rounded-[10px] border px-2.5 py-2 ${r.available ? "border-border bg-card" : "border-dashed border-border bg-muted/40"}`}
            >
              <button
                type="button"
                onClick={() => selectTool(r.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                title={r.available ? `${r.category} — ${tab.label} tab` : `Not available yet — it belongs to the ${tab.label} tab`}
              >
                <ImageToolIcon toolId={r.id} className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-[12.5px] font-semibold ${r.available ? "text-foreground" : "text-muted-foreground"}`}>
                    {r.name}
                  </span>
                  <span className="block truncate font-mono text-[9.5px] uppercase tracking-wide text-muted-foreground">
                    {tab.label} · {r.category}
                    {!r.available && " · not built yet"}
                  </span>
                </span>
              </button>
              {tool && (
                <button
                  type="button"
                  onClick={() => toggleFavourite(r.id)}
                  aria-label={favouriteToolIds.includes(r.id) ? `Unfavourite ${r.name}` : `Favourite ${r.name}`}
                  aria-pressed={favouriteToolIds.includes(r.id)}
                  className="shrink-0 text-muted-foreground transition hover:text-primary"
                  data-testid="studio-favourite-toggle"
                >
                  <Star className={`size-3.5 ${favouriteToolIds.includes(r.id) ? "fill-primary text-primary" : ""}`} aria-hidden />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* the tab's body: favourites, recent, real categories, planned ones  */
/* ------------------------------------------------------------------ */

function TabToolsBody({ tab }: { tab: StudioTabId }) {
  const selectedToolId = useStudioDoc((s) => s.selectedToolId);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const recentToolIds = useStudioDoc((s) => s.recentToolIds);
  const favouriteToolIds = useStudioDoc((s) => s.favouriteToolIds);
  const toggleFavourite = useStudioDoc((s) => s.toggleFavourite);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggleCategory = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const realTools = imageToolsForTab(tab);
  const planned = PLANNED_TAB_CATEGORIES[tab] ?? [];

  /* group the real tools by their registry panel label */
  const groups: { label: string; note?: string; tools: { id: string; name: string; available: boolean }[] }[] = [];
  for (const t of realTools) {
    const existing = groups.find((g) => g.label === t.panel);
    if (existing) existing.tools.push({ id: t.id, name: t.name, available: true });
    else groups.push({ label: t.panel, tools: [{ id: t.id, name: t.name, available: true }] });
  }
  for (const p of planned) {
    if (p.tools.length > 0) groups.push({ label: p.category, note: p.note, tools: p.tools.map((t) => ({ id: t.id, name: t.name, available: false as const })) });
    else groups.push({ label: p.category, note: p.note, tools: [] });
  }

  const recent = recentToolIds.map((id) => imageToolById(id)).filter((t): t is NonNullable<typeof t> => Boolean(t)).slice(0, 5);
  const favourites = favouriteToolIds.map((id) => imageToolById(id)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  return (
    <div className="flex flex-col gap-2 p-2">
      {favourites.length > 0 && (
        <ToolCategory label="Favourites" collapsed={false} onToggle={() => undefined} disableToggle>
          {favourites.map((t) => (
            <ToolRow key={t.id} id={t.id} name={t.name} selected={t.id === selectedToolId} onSelect={selectTool} starred onStar={toggleFavourite} />
          ))}
        </ToolCategory>
      )}
      {recent.length > 0 && tab !== "home" && (
        <ToolCategory label="Recently used" collapsed={false} onToggle={() => undefined} disableToggle>
          {recent.map((t) => (
            <ToolRow key={t.id} id={t.id} name={t.name} selected={t.id === selectedToolId} onSelect={selectTool} starred={favouriteToolIds.includes(t.id)} onStar={toggleFavourite} />
          ))}
        </ToolCategory>
      )}
      {groups.map((g) => {
        const key = `${tab}:${g.label}`;
        const isCollapsed = collapsed.has(key);
        return (
          <ToolCategory key={key} label={g.label} note={g.note} collapsed={isCollapsed} onToggle={() => toggleCategory(key)}>
            {g.tools.map((t) => (
              <ToolRow
                key={t.id}
                id={t.id}
                name={t.name}
                selected={t.id === selectedToolId}
                onSelect={selectTool}
                available={t.available}
                starred={t.available && favouriteToolIds.includes(t.id)}
                onStar={toggleFavourite}
              />
            ))}
            {g.tools.length === 0 && !g.note && (
              <p className="px-2.5 py-1.5 text-[11.5px] leading-relaxed text-muted-foreground">Nothing here yet.</p>
            )}
          </ToolCategory>
        );
      })}
      {groups.length === 0 && (
        <p className="px-2.5 py-2 text-[12.5px] leading-relaxed text-muted-foreground">
          This area has no tools yet.
        </p>
      )}
    </div>
  );
}

function ToolCategory({
  label,
  note,
  collapsed,
  onToggle,
  disableToggle = false,
  children,
}: {
  label: string;
  note?: string;
  collapsed: boolean;
  onToggle: () => void;
  disableToggle?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section data-testid="studio-tool-category">
      <button
        type="button"
        onClick={disableToggle ? undefined : onToggle}
        aria-expanded={disableToggle ? true : !collapsed}
        className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left transition hover:bg-secondary"
      >
        {disableToggle ? (
          <span className="w-3.5" aria-hidden />
        ) : collapsed ? (
          <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
        ) : (
          <ChevronLeft className="size-3.5 text-muted-foreground" aria-hidden />
        )}
        <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</span>
      </button>
      {!collapsed && (
        <>
          {note && <p className="px-2.5 pb-1 text-[11px] leading-relaxed text-muted-foreground">{note}</p>}
          <div className="flex flex-col gap-0.5 pb-1">{children}</div>
        </>
      )}
    </section>
  );
}

function ToolRow({
  id,
  name,
  selected,
  onSelect,
  available = true,
  starred,
  onStar,
}: {
  id: string;
  name: string;
  selected: boolean;
  onSelect: (_id: string) => void;
  available?: boolean;
  starred?: boolean;
  onStar: (_id: string) => void;
}) {
  return (
    <div
      className={`flex items-center gap-1.5 rounded-[10px] border px-2 py-1.5 transition ${
        selected && available ? "border-primary bg-secondary/70" : available ? "border-transparent bg-card hover:border-primary/40" : "border-dashed border-border bg-muted/40"
      }`}
      data-testid="studio-tool-row"
    >
      <button
        type="button"
        onClick={() => onSelect(id)}
        aria-pressed={selected && available}
        aria-disabled={!available || undefined}
        className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-not-allowed"
        title={available ? undefined : "Not built yet — it arrives with the tools phase; the interface is ready for it."}
      >
        <ImageToolIcon toolId={id} className={`size-4 shrink-0 ${available ? "text-primary" : "text-muted-foreground"}`} aria-hidden />
        <span className={`min-w-0 flex-1 truncate text-[12.5px] font-semibold ${available ? "text-foreground" : "text-muted-foreground"}`}>{name}</span>
        {!available && (
          <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wide text-muted-foreground" data-testid="studio-planned-badge">
            planned
          </span>
        )}
      </button>
      {available && (
        <button
          type="button"
          onClick={() => onStar(id)}
          aria-label={starred ? `Unfavourite ${name}` : `Favourite ${name}`}
          aria-pressed={starred || undefined}
          className="shrink-0 text-muted-foreground transition hover:text-primary"
        >
          <Star className={`size-3.5 ${starred ? "fill-primary text-primary" : ""}`} aria-hidden />
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* the Layers tab body: the layer list + the document history         */
/* ------------------------------------------------------------------ */

function LayersTabBody() {
  const document = useStudioDoc((s) => s.document);
  const selectedLayerId = useStudioDoc((s) => s.selectedLayerId);
  const selectLayer = useStudioDoc((s) => s.selectLayer);
  const selectTool = useStudioDoc((s) => s.selectTool);
  const runCommand = useStudioDoc((s) => s.runCommand);
  const requestClose = useStudioDoc((s) => s.requestClose);
  const historyDepth = useStudioDoc((s) => s.historyDepth);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const act = (fn: () => boolean) => {
    /* refusals surface through the store's aria-live region + a toast */
    if (!fn()) {
      const err = useStudioDoc.getState().lastCommandError;
      if (err) toast.error(err);
    }
  };

  const pickLayer = (id: string) => {
    selectLayer(id);
    /* the right panel becomes that layer's property sheet */
    selectTool("layer-properties");
  };

  return (
    <div className="flex flex-col gap-2 p-2" data-testid="studio-layers-tab-body">
      <ToolCategory label="Layers" collapsed={false} onToggle={() => undefined} disableToggle>
        {document ? <LayerListInner document={document} selectedLayerId={selectedLayerId} renamingId={renamingId} renameValue={renameValue} setRenamingId={setRenamingId} setRenameValue={setRenameValue} pickLayer={pickLayer} act={act} runCommand={runCommand} /> : <p className="px-2.5 py-1.5 text-[12px] leading-relaxed text-muted-foreground">Open a photo and its layer stack lives here.</p>}
      </ToolCategory>
      <ToolCategory label="History" collapsed={false} onToggle={() => undefined} disableToggle>
        <HistoryPanel />
      </ToolCategory>
      {document && (
        <div className="mt-1 px-1">
          <div className="rounded-[13px] border border-border bg-secondary px-3.5 py-3" data-testid="studio-receipt">
            <p className="flex items-baseline justify-between font-mono text-[10px] font-bold tracking-[0.14em] text-foreground">
              FREESEAK <span className="text-[8.5px] text-muted-foreground">PAID IN FULL</span>
            </p>
            <p className="mt-1.5 flex items-baseline justify-between text-[11.5px] text-muted-foreground">
              <span>Edits this session</span>
              <span className="font-mono font-bold text-foreground">{historyDepth.past}</span>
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
      )}
    </div>
  );
}

function LayerListInner({
  document,
  selectedLayerId,
  renamingId,
  renameValue,
  setRenamingId,
  setRenameValue,
  pickLayer,
  act,
  runCommand,
}: {
  document: NonNullable<ReturnType<typeof useStudioDoc.getState>["document"]>;
  selectedLayerId: string | null;
  renamingId: string | null;
  renameValue: string;
  setRenamingId: (_id: string | null) => void;
  setRenameValue: (_v: string) => void;
  pickLayer: (_id: string) => void;
  act: (_fn: () => boolean) => void;
  runCommand: ReturnType<typeof useStudioDoc.getState>["runCommand"];
}) {
  return (
    <div className="flex flex-1 flex-col gap-1.5 px-0" data-testid="studio-layer-list">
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
                  onClick={() => pickLayer(layer.id)}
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

/** a layer type is edited by the tool that owns it — registry lookup */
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

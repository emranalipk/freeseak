"use client";

/**
 * FreeSeak Image Studio — the TOP TABS (v1.16.01, the interface
 * specification §3): the primary navigation between the studio's
 * functional areas. One workspace, one document — switching a tab
 * changes WHAT KIND of work the left panel offers, never the document
 * itself: no reload, no reset, no discarded edit (the specification's
 * core rule, enforced by the store's design).
 *
 * The ten recommended tabs plus "Deliver" (the honest home of the
 * output and generator tools the studio already ships). The strip is
 * registry-driven — STUDIO_TABS is the single list. v1.16.04 (the
 * master plan's W1): a tab renders only when the tool registry holds a
 * real tool for it — the planned-tool wall is gone, and a future area's
 * tab lights up the day its first tool ships. Tabs scroll horizontally
 * on narrow screens (§9) and the strip is a proper tablist (§ a11y:
 * role=tablist, arrow-key travel, Home/End).
 */

import { STUDIO_TABS, type StudioTabId } from "@/image-studio/registry/studio-tabs";
import { imageToolsForTab } from "@/image-studio/registry/tool-registry";
import { useStudioDoc } from "@/image-studio/document/document-store";
import { gateAllows, studioToolGate } from "@/lib/feature-gates";
import { ownerUnlocked } from "@/image-studio/ui/owner-mode";
import { HelpTooltip } from "@/components/help/help-tooltip";
import { StudioTabIcon } from "./tool-icon-map";

export function TopTabs() {
  const activeTab = useStudioDoc((s) => s.activeTab);
  const setActiveTab = useStudioDoc((s) => s.setActiveTab);
  const openHelpCenter = useStudioDoc((s) => s.openHelpCenter);
  const tooltipsEnabled = useStudioDoc((s) => s.helpPreferences.tooltipsEnabled);
  const tooltipDelayMs = useStudioDoc((s) => s.helpPreferences.tooltipDelayMs);
  const documentOpen = useStudioDoc((s) => s.status === "ready");

  return (
    <nav
      aria-label="Studio functional areas"
      onKeyDown={(e) => {
        /* the tablist keyboard contract (the master plan's W1): Arrow
           keys walk the areas, Home/End jump, and the walk follows
           VISUAL order — only tabs that render (content tabs) are in
           the list, so the walk never lands on a hidden area. */
        const tabs = STUDIO_TABS.filter((t) => t.id === "home" || t.id === "layers" || imageToolsForTab(t.id).length > 0).map((t) => t.id);
        const at = tabs.indexOf(activeTab);
        const move = (next: number) => {
          const id = tabs[(next + tabs.length) % tabs.length]!;
          e.preventDefault();
          setActiveTab(id as StudioTabId);
          window.requestAnimationFrame(() => {
            window.document.querySelector<HTMLButtonElement>(`[data-testid="studio-tab-${id}"]`)?.focus();
          });
        };
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") move(at + (e.key === "ArrowRight" ? 1 : -1));
        else if (e.key === "Home") move(0);
        else if (e.key === "End") move(tabs.length - 1);
      }}
      className="flex flex-none items-stretch gap-1 overflow-x-auto border-b border-border bg-card px-3 py-[6px] [scrollbar-width:thin] sm:px-4 [&::-webkit-scrollbar]:hidden"
      data-testid="studio-top-tabs"
    >
      {STUDIO_TABS.filter((tab) => tab.id === "home" || tab.id === "layers" || imageToolsForTab(tab.id).length > 0).map((tab) => {
        const active = tab.id === activeTab;
        return (
          <HelpTooltip
            key={tab.id}
            term={tab.label}
            definition={tab.description}
            onOpenArticle={() => openHelpCenter(`area-${tab.id}`)}
            enabled={tooltipsEnabled}
            delayMs={tooltipDelayMs}
          >
            <button
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => {
                setActiveTab(tab.id);
                /* v1.16.07 — the owner: "I am litterely unable to find Auto
                   Tune… then how the user will find them?" Landing on a tab
                   now selects that area's FIRST WORKING TOOL, so the left
                   panel and its settings are never empty — the Enhance tab
                   opens straight onto Auto Tune & Enhance. */
                if (tab.id !== "home" && tab.id !== "layers") {
                  /* v1.16.08 — the auto-select lands on the first tool the
                     feature gates OPEN for this visitor: a gated tool is
                     never auto-selected (the owner's preview counts). */
                  const tools = imageToolsForTab(tab.id).filter((t) => gateAllows(studioToolGate(t.id), ownerUnlocked()));
                  const cur = useStudioDoc.getState().selectedToolId;
                  if (tools.length > 0 && !tools.some((t) => t.id === cur)) {
                    useStudioDoc.getState().selectTool(tools[0]!.id);
                  }
                }
              }}
              title={tab.description}
              className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[11px] px-3 py-2 text-[12.5px] font-semibold transition ${
                active
                  ? "bg-accent text-foreground shadow-[inset_0_0_0_1px_rgba(34,106,229,0.45)] [&_svg]:text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
              data-testid={`studio-tab-${tab.id}`}
            >
              <StudioTabIcon tabId={tab.id} className="size-4" aria-hidden />
              {tab.label}
              {!documentOpen && tab.id === "home" && (
                <span className="sr-only">(the studio starts here)</span>
              )}
            </button>
          </HelpTooltip>
        );
      })}
    </nav>
  );
}

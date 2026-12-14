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
 * registry-driven — STUDIO_TABS is the single list; the strip renders
 * whatever it holds. Tabs stay visible at all times and scroll
 * horizontally on narrow screens (§9).
 */

import { STUDIO_TABS } from "@/image-studio/registry/studio-tabs";
import { imageToolsForTab } from "@/image-studio/registry/tool-registry";
import { useStudioDoc } from "@/image-studio/document/document-store";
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
      className="flex flex-none items-stretch gap-1 overflow-x-auto border-b border-border bg-card px-3 py-[6px] [scrollbar-width:thin] sm:px-4 [&::-webkit-scrollbar]:hidden"
      data-testid="studio-top-tabs"
    >
      {STUDIO_TABS.map((tab) => {
        const active = tab.id === activeTab;
        const hasTools = imageToolsForTab(tab.id).length > 0;
        return (
          <HelpTooltip
            key={tab.id}
            term={tab.label}
            definition={`${tab.description} ${hasTools ? "" : "Its tools are planned, not built yet — clearly marked, never presented as available."}`}
            onOpenArticle={() => openHelpCenter(`area-${tab.id}`)}
            enabled={tooltipsEnabled}
            delayMs={tooltipDelayMs}
          >
            <button
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setActiveTab(tab.id)}
              title={tab.description}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[11px] px-3 py-2 text-[12.5px] font-semibold transition ${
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

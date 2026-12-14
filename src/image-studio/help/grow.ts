/**
 * FreeSeak Image Studio — the GROWING HELP builder (v1.16.05).
 *
 * The help system's growth contract (the HELP.docx §6 single-source rule,
 * kept as code): every tool in the registry gets a help record — the
 * hand-written ones keep theirs; any tool WITHOUT one receives a record
 * GROWN from its registry definition (name, description, capabilities,
 * availability). Add a tool, and its documentation exists — the Help
 * Center's Tools category, search and the right panel's Help section all
 * pick it up with no further edits. Hand-written records remain the
 * standard for flagship tools; grown records are honest summaries, and
 * they say so.
 */

import type { ToolHelpRecord } from "@/lib/help/help-types";
import { IMAGE_TOOL_DEFINITIONS } from "@/image-studio/registry/tool-registry";
import { imageToolIsAvailable } from "@/image-studio/help";

export function growToolHelp(handWritten: ToolHelpRecord[]): ToolHelpRecord[] {
  const recorded = new Set(handWritten.map((r) => r.toolId));
  const grown = IMAGE_TOOL_DEFINITIONS.filter((t) => !recorded.has(t.id)).map((t) =>
    growRecord(t.id, t.name, t.description, imageToolIsAvailable(t.id)),
  );
  /* registry order, so the Help Center lists tools the way the tabs do */
  const order = new Map(IMAGE_TOOL_DEFINITIONS.map((t, i) => [t.id, i]));
  return [...handWritten, ...grown].sort(
    (a, b) => (order.get(a.toolId) ?? 9999) - (order.get(b.toolId) ?? 9999),
  );
}

/** the first sentence of the definition's description — never invented */
function firstSentence(text: string): string {
  const cut = text.search(/[.!?](\s|$)/);
  return (cut > 0 ? text.slice(0, cut + 1) : text).trim();
}

function growRecord(toolId: string, name: string, description: string, available: boolean): ToolHelpRecord {
  return {
    toolId,
    summary: firstSentence(description),
    simple: {
      what: `${description}${available ? "" : " (This area is planned — the article describes the plan, never a working feature.)"}`,
      howToUse: [
        `Open ${name} from its tab in the studio.`,
        "Set the controls — every change previews live before anything is committed.",
        "Apply (or generate) — the result becomes part of the document, reversible through history.",
        "Export from the Deliver tab; the export runs the same pipeline the preview showed.",
      ],
    },
    technical: {
      detailed: `Grown from the tool's registry definition (no hand-written record yet — this summary is generated, and it says so). The definition reads: ${description} The tool runs entirely on your device through the studio's shared engine and memory budget; nothing uploads.`,
      settings: [],
    },
    recommended: `Use ${name} for the job its description names — pick it from the left panel under its tab.`,
    mistakes: [
      "Changing settings after Apply — the committed layer is edited through history, not the panel.",
      "Reading a grown record as full documentation — it summarises the registry definition honestly; the tool's own controls explain themselves.",
    ],
    tips: [
      "The preview and the export run the same pipeline — what you saw is what you get.",
      "Everything stays on the device; there is no upload step to worry about.",
    ],
    relatedTools: [],
    relatedTutorials: [],
    limitations: available
      ? "This record is generated from the registry definition; it grows with the tool but does not replace hand-written documentation for flagship tools."
      : "Planned — the engine has not shipped, so the tool cannot be selected yet.",
    keywords: [toolId.replace(/-/g, " "), name.toLowerCase()],
  };
}

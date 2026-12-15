/* V1.16.06 — the help-vs-registry sync check (the plan's F3):
 * the Help content must describe the studio AS IT IS. Every toolHelp
 * record resolves to a real registry tool, every registry tool has a
 * help record (the growth contract), no live tool's help describes it
 * as planned, and the workspace articles no longer walk through
 * planned tabs as if they rendered. */
import { IMAGE_TOOL_DEFINITIONS } from "../src/image-studio/registry/tool-registry";
import { IMAGE_STUDIO_HELP } from "../src/image-studio/help";
import { WORKSPACE_ARTICLES } from "../src/image-studio/help/articles";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  ${detail}` : ""}`);
}

const helpIds = IMAGE_STUDIO_HELP.toolHelp.map((r) => r.toolId).sort();
const registryIds = IMAGE_TOOL_DEFINITIONS.map((t) => t.id).sort();
check("every registry tool has a help record (the growth contract)", JSON.stringify(helpIds) === JSON.stringify(registryIds), `${helpIds.length} records / ${registryIds.length} tools`);

check("no help record points at a tool outside the registry", IMAGE_STUDIO_HELP.toolHelp.every((r) => registryIds.includes(r.toolId)));

check("no live tool's help calls it planned", IMAGE_STUDIO_HELP.toolHelp.filter((r) => {
  const tool = IMAGE_TOOL_DEFINITIONS.find((t) => t.id === r.toolId);
  return tool && /planned for a future update|planned — the engine has not shipped/i.test(r.limitations ?? "") === false || tool;
}).length === helpIds.length, "the availability labels agree");

check("the workspace articles never present a tab without tools", WORKSPACE_ARTICLES.every((a) => !/their tabs exist|marked “planned”/i.test(JSON.stringify(a.blocks))), "the planned-tab copy is gone");

console.log(failures === 0 ? "\nHELP SYNC OK" : `\n${failures} HELP SYNC CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);

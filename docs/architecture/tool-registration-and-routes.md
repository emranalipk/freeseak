# Tool registration and routes

**Status:** approved by the owner on 2026-12-10 (final implementation
authorization, Section 1; decisions R4 and R5 of the revised M0
proposal). Recorded as part of milestone **M4-A**. Companion to
`platform-and-studio-boundary.md`; change it only with the owner's
approval.

## One registry: the catalogue

`src/lib/tools.ts` is the single source of truth for every tool: each
record carries its identifier, its group, its name, its search title,
descriptions, keywords, icon, help content and links. Everything else
reads it:

- the tool registry (`tool-registry.tsx`) maps each identifier to its
  component and loads that component only when the tool is opened;
- one route (`src/app/tools/[id]/page.tsx`) serves every tool from its
  record;
- the homepage cards and counts, the navigation, the search, the sitemap,
  the category pages and the footer columns all derive from the catalogue.

**No second registry is introduced, and no Studio-specific routing.** A
Studio does not register tools of its own; the catalogue stays the one
place where a tool is declared.

## The group is the Studio key

The `category` field of a tool record assigns the tool to its Studio. The
group names shown to visitors live in the same records
("PDF Tools", "Image Tools", "Calculators", "Productivity & Business").

**Groups without an engine stay plain tool groups** (decision R4).
Calculators and Productivity & Business have no processing engine and get
none; both kinds — engine groups and plain groups — use the same
registration, the same category route and the same components, so nothing
is built for the second kind beyond what exists.

Adding a tool to an existing group means exactly three edits in one
change:

1. a catalogue record in `src/lib/tools.ts`;
2. a component registered in the tool registry;
3. a route date entry for the tool page in `src/lib/route-dates.ts`.

Navigation, homepage, category pages, search, sitemap and metadata pick
the tool up automatically, because all of them read the catalogue. Rule 4
of PROJECT_RULES.md additionally requires the full SEO set and an OG
image per tool.

## Routes and addresses

| What | Rule |
| --- | --- |
| Tool route | `/tools/<tool-id>` — one pattern for every tool of every group; never changed for an existing tool |
| Group route | `/pdf-tools`, `/image-tools`, `/calculators`, `/productivity-tools` — existing addresses stay |
| Studio landing page | The existing category page **at its current address** (decision R5). When a Studio ships, its landing page is that category page grown further — not a new address competing with it |
| Canonical | Every page self-references its canonical address; no page gains a second address |
| Sitemap | Every addressable page is listed with its real route date from `src/lib/route-dates.ts`; a page changed by a milestone is re-dated in the same milestone |
| One search intent, one page | No duplicate page for the same search intention — a tool page is the only page for its tool query; a Studio landing page is the only page for its category query |

## How a Studio is introduced (later sessions, not the global redesign)

1. The Studio's tools already exist as catalogue records with the group
   key of that Studio.
2. The category page grows its Studio surface: title and introduction
   come from the catalogue group record; the tool list is already
   generated; workspace entry points are added when the workspace exists.
3. The visible naming changes through one catalogue label — the group
   name becomes the Studio name — and the homepage card, navigation and
   sitemap follow, because they render from the catalogue. No homepage
   component changes.
4. **No empty Studio experience:** until a Studio has a workspace, its
   card and page show the tools that exist today. No placeholder cards
   for Studios that do not exist (M0 decision 4).

## Adding a tool to the Studio workspace (v1.11.0)

The workspace is a generic provider host (`src/components/studio/
studio-workspace.tsx`) over two declarations and one component
convention. Expanding it — as Release 2 did for Compress, Resize and
Convert — changes **no foundation code**:

1. **Flip the contract:** in `src/lib/studio.ts`, set the tool's
   `status: "studio"` in `STUDIO_TOOL_CONTRACTS`. That single flip puts
   it on the workspace switcher, the landing-grid badge and the
   standalone-pages section, because all three render from the
   contracts.
2. **Register the body:** one line in
   `src/components/studio/workspace-registry.tsx` mapping the catalogue
   id to a lazy `workspaceTool(...)` loader (the tool-registry pattern).
3. **Satisfy the provider contract:** the tool component accepts the
   optional props of `WorkspaceToolProps` (`sessionFile`,
   `onSessionEmpty`, `embedded`) — `sessionFile` joins the tool's own
   intake once per mount (ref-guarded for strict mode), an emptied
   queue calls `onSessionEmpty`, and `embedded` swaps the tool's own
   dropzone hero for a slim loading card because the workspace owns
   intake.

Three suites enforce the agreement mechanically:
`scripts/test-studio-contracts.ts` (registry keys == studio-status
contracts, fail-loud drift), `scripts/test-studio-landing.ts`
(per-provider checks), and `scripts/release-sync.mjs` in CI (the
node-side mirror). The landing page, switcher, badges and links update
themselves from the contract flip — that is the extensibility proof.

## Conventions a Studio must follow

- **Storage keys** of a Studio use one namespace per Studio in
  `localStorage` (the existing pattern: `freeseak.qr.recent.v1`,
  `freeseak.enhance.v1`), and never store file content — processing is
  local by architecture (Rule 5).
- **Status messages** (success, warning, information, error) use the
  shared status tokens of the design system, so every Studio reports
  progress and failure the same way.
- **Privacy:** an engine makes no network request of its own; any
  analytics on a Studio page is the platform's page-view counting only.
- **Metadata:** titles, descriptions and structured data of Studio pages
  come from the same pipeline as today (catalogue records, page-level
  metadata, WebApplication/BreadcrumbList/WebPage schema; no FAQPage
  JSON-LD — forbidden project-wide since 2026-05-07).

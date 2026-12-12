# Platform and Studio boundary

**Status:** approved by the owner on 2026-12-10 (final implementation
authorization, Section 1; decisions R2, R3, R4 and R5 of the revised M0
proposal). Recorded as part of milestone **M4-A**. This document is the
reference for every later session; change it only with the owner's
approval.

FreeSeak is the mother platform. PDF Studio, Image Studio, Audio Studio
and Video Studio are its specialised product areas, and further Studios
may follow. The hierarchy is:

```
FreeSeak (mother platform: brand, tokens, components, routes, catalogue, privacy)
  └─ Studio (PDF / Image / Audio / Video / …)   ← the landing page + workspace
       └─ Studio engine                          ← pure processing modules
            └─ Individual tools                  ← one product per tool
```

Each Studio owns its specialist engine and its tools. There is **no
universal processing engine** and no framework that Studios must fit into.

## Who owns what

| Area | FreeSeak foundation owns | Each Studio owns |
| --- | --- | --- |
| Visual language | Palette tokens, typography, spacing, corner radius, semantic status colours (success / warning / information / error) | Nothing of its own — it uses the tokens; a Studio-specific colour becomes a token only when that Studio needs it |
| Shared components | Button, input, dialog, accordion, select, command menu, cards, search field | Workspace components built from these: panels, preview areas, queues |
| Theme | Theme provider, three-state control, colour values in both themes | Nothing beyond using the tokens |
| Navigation and routes | Header, footer, mobile menu, the tool route pattern, the group route pattern | The content of its own landing page and workspace inside its route |
| Catalogue and search | Tool records, group records, the search function | Supplies its tool records; may add filters for its own tools |
| Accessibility | Rules, focus styles, contrast-checked tokens, reduced-motion rule, minimum target sizes | Accessibility of its own workspace, checked with the same rules |
| Privacy | The principle, the site's statements, the analytics policy, the checks that no request carries file content | Engines that make no network request; storage keys in its own namespace |
| File handling | Conventions: accepted files, size limits, error wording, hand-over between tools | Decoding, processing and encoding for its medium |
| Shared media primitives | Low-level helpers used by more than one group (reading an image file, orientation, encoding, archiving) | Nothing — these stay platform code |
| Processing engine | Nothing | All processing modules for its medium |
| Search visibility | Metadata rules, canonical convention, sitemap, route dates, preflight checks | Accurate titles, descriptions and content for its own pages |
| Build, test, release | Build scripts, preflight, version files, one-archive delivery | Tests for its engine with fixed sample files |

## The dependency rule

**The foundation never imports Studio code, and an engine never imports
React.**

- The first half keeps the platform independent of any product built on
  it, so a Studio can change, be added or be removed without touching the
  site.
- The second half keeps processing testable with plain scripts and fixed
  sample files — the property that makes an engine reusable by several
  tools and by a Studio workspace.

**Test:** each milestone report includes the read-only import scan of the
delivered archive: no file under `src/app` or `src/components/site` may
import a processing module of a tool domain, and no engine module may
import `react`. An automatic check inside the build is added when the
first processing module moves out of a component — not before.

## What counts as an engine module

A module counts as engine code only when it meets **all five** criteria:

1. It imports no React and renders nothing: no markup, no hooks, no
   component state.
2. It takes bytes or typed structures as input and returns bytes or typed
   structures as output.
3. It reports failure through typed errors that the interface can
   translate into a message, not through interface state.
4. It can be exercised by a command-line script with fixed sample files,
   without opening a browser (the existing `scripts/test-*.ts` show the
   method).
5. It makes no network request of its own — this keeps the privacy
   principle true for every Studio.

Everything else in a tool is Studio interface (drop zones, option panels,
previews, progress, result panels), built from the shared components of
M1 and holding only the state needed to run the tool.

## Shared media primitives

`src/components/tools/image-utils.ts` (reading image files, orientation,
format resolution, canvas encoding, archives) is used by PDF tools, image
tools and productivity tools alike. **Test:** a module used by more than
one group and containing no medium-specific algorithm is platform code.
Such helpers stay in the foundation; the engines hold the specialised
processing (enhancement, resizing, compression for images; document
assembly, annotation, recognition for PDF).

## The image pipeline, history, export and preview layers (v1.12.0)

Since Release 3 the "shared media primitives" of the image group are
PLATFORM code at `src/lib/image-pipeline.ts` — the canonical four-stage
pipeline every image engine and tool shares:

1. **prepare** — decode a file upright (`decodeFile`: createImageBitmap →
   `<img>` → HEIC wasm fallback) with the EXIF JPEG and HEIC-container
   orientation parsers; canvas primitives (`canvas2d`, `drawImageData`,
   `scaleImageData`) promoted out of the enhance engine.
2. **transform** — the tool's OWN engine (never the pipeline, never a
   component): enhance ops, resize maths, target-size search.
3. **encode** — `encodeImage` (from an `<img>`), `encodeCanvas` (from
   pixels — engine outputs, previews, clipboard), `canvasToObjectUrl`.
4. **export** — `outputFilename`, `brandFilename`, `downloadBlob`,
   `loadJsZip`, `zipAndDownload`.

`src/lib/history.ts` is the shared undo/redo layer (`OpHistory` for
non-destructive replay — the Enhance tool rides it — and `ValueHistory`
for snapshot state), with React bindings in
`src/components/studio/use-history.ts`. `src/components/studio/
use-object-urls.ts` is the shared preview-URL lifecycle: every blob URL
a tool creates is Set-guarded and swept on unmount (before v1.12.0 no
workspace tool cleaned up on unmount — a real leak). Since v1.13.0 the
crop/straighten geometry is an engine at `src/lib/crop-straighten.ts`
(the 300-case property test imports the real code — the M4-B
"test re-implements it" gap is closed). v1.14.0 (the foundation
directive) rebuilds the workspace into a document platform under
`src/image-studio/`: a schema-versioned ImageDocument with typed layer
operations evaluated by a pure render plan + DOM render engine, tool
and layer registries, an asset manager, an export manager and a
zustand document store whose history rides `src/lib/history.ts`. The
old provider host (studio-workspace / workspace-registry /
studio-session) is retired; the classic tools stand alone on their
pages and the Studio consumes the same engines through the document
model. `src/lib/studio.ts` still owns the catalogue contracts (all eleven
image tools open in the workspace — v1.15.01); the studio registries never
duplicate them.

**The layer-direction rule is enforced, not aspirational:** no module in
`src/lib` may import from `src/components` (the R3 promotion removed the
one historical violation — the engine importing the UI-layer image
helpers). The rule is scanned by `scripts/test-image-pipeline.ts` and by
`scripts/release-sync.mjs` in CI; a violation is a red build. New tools
get prepare/encode/export/history/preview-lifecycle for free and write
only their transform.

## Migration strategy (M4-B plans the details)

Extraction without rewriting — existing, working code moves into the
engine layer one tool at a time; no tool is ever unavailable:

1. **Freeze behaviour first:** fixed sample files and expected outputs
   are recorded per tool before any code moves.
2. **Classify before moving:** each module is engine, interface or mixed;
   pure modules stay as they are and are only documented as engine code.
3. **Move one tool at a time:** processing functions move unchanged into
   an engine module and the component calls them. No algorithm is
   improved during a move.
4. **Keep the outside unchanged:** identifiers, routes, titles,
   descriptions, canonical addresses and help content stay exactly as
   they are.
5. **Build the Studio around working tools:** the workspace is a new
   container reusing the tool components; it does not replace them.
6. **Release per tool:** each extraction is a separate, revertible
   release with its sample tests, lowest-risk tools first.

## Decided now vs deferred

Decided now (this document): the dependency rule; the catalogue as the
single registry with the group field as the Studio key (no field or route
is renamed); the five engine criteria; the Studio landing page is the
existing category page at its current address; shared media primitives
stay platform code; groups without an engine remain plain tool groups;
Studio storage keys use one namespace; status messages use the status
tokens of M1.

Deferred to Studio development (must not be built early): the workspace
design of each Studio; workspace–engine interfaces; Audio Studio and
Video Studio products; hand-over of results between tools inside a
Studio; Studio-specific colour tokens; an automatic import check in the
build (until the first module moves); a test-runner package (the built-in
runner of the current Node version suffices when engine work starts).

# FreeSeak V1.16.07 — Handoff

**Release theme: the owner's v1.16.06 feedback, fixed item by item and verified in the browser.**

## 1. The ants follow the REAL region (the "lasso/wand show rectangle" report)

The overlay stroked the selection's BOUNDS BOX for lasso, wand and brush — the code comment even said "the honest bounds box". v1.16.07 adds a marching-squares boundary walker (`src/image-studio/selection/outline.ts`): unit boundary edges oriented clockwise so they chain head-to-tail (the first attempt paired wrong at corners — the gate caught it), saddles resolved by the rightmost turn so loops never cross, Douglas-Peucker simplification, cached per selection state because the ants animate on rAF. Multi-region wand selections draw every loop; holes are traced. Verified in the browser (the wand's ants hug the red building) and pinned in `scripts/test-pixel-edit.ts`.

## 2. Selection actions: Delete, Fill colour, Fill gradient (+ the Delete key)

A new rank-6 `pixelEdit` layer type (after redaction — a redaction can never be displaced back into view; before resize) with a pure engine: the selection mask travels RLE-encoded on the layer; erase (feather-honest alpha reduction), fill (solid / 4 gradient directions across the region's bounds), move (lift → vacate → stamp, clipped at the edge). The render plan and stage gained the `pixelEdit` stage; the layer registry validates; layer-properties and the left panel describe the type. The panel's SELECTION ACTIONS group and the Delete/Backspace key both go through `commitPixelEdit` — one reversible layer per action, notices state it. Erase makes pixels TRANSPARENT: JPEG export flattens to white (stated on the button's tooltip), PNG/WebP keep it.

## 3. Auto Tune findable

A tab click now auto-selects the tab's first working tool when the current tool is elsewhere — the Enhance tab lands directly on the tool renamed **Auto Tune & Enhance**, one click from any tab, the one-click button in view. Verified in the browser.

## 4. Close file

`requestClose` + the confirm dialog existed since the doors work; the visible entry point did not. The header now carries **Close** next to Reset view, enabled with a document open; the dialog asks before discarding unexported work (verified).

## 5. The Move tool

In the bottom bar next to Hand (mutually exclusive with it): drag the selected region's contents — the tint + the traced ants preview the offset live (cached loops re-projected per frame); release commits the move as one reversible layer. Without a selection it explains itself via the notice ("make a selection first") instead of doing nothing.

## Verification

- `test-pixel-edit` gate: tracer (loops/holes/feather/determinism) + engine (RLE round-trip, erase, fill, gradients, move+clip, determinism).
- Browser: nine checks — tab auto-select onto Auto Tune, the wand's region selection, Delete, gradient fill, the Move pill, the move commit, the Close button + dialog — zero page errors.
- All suites green; the rank chain now transform<crop<tone<enhance<retouch<privacy<pixelEdit<resize; release-sync pins 1.16.07.

## Known limits (honest)

- Move operates on the FLAT composed image (one base photo) — there are no user layers of pixels to move; the selection is the unit, like Photoshop's move on a flattened document.
- Erase to transparent flattens to white in JPEG exports (the pipeline's encoder decision; PNG keeps transparency).

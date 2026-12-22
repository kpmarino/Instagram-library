# Global Collection Types and Compact Metadata Settings

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented locally; human review pending
**Last Updated:** 2026-12-22

## Intent and User Corrections

The user requested single-line property rows, inline editing in the same row as creation, the label Add, a compact default-type field, more distinct helper/placeholder text, separate General and Metadata pages, and globally defined collection types with their own metadata. Existing captured data must inform the work.

This is one connected correction to the collection-settings model and its interface. It introduces no dependencies, media acquisition, AI enrichment or broad refactoring. Work remains local in `codex/collection-settings`.

## Findings from Captured Data

A read-only transaction inspected primary collection counts, owner metadata keys, source metadata keys and frequent caption hashtags.

| Observation                                                                                               | Consequence                                                                                                                  |
| --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Food contains 196 posts; Nails contains 106                                                               | Use shared Food/Nails types and verify the real collection structure, instead of relying on a single synthetic post          |
| Food frequently includes easyrecipes, recipe, cooking, dessert, eggs and vegan                            | Food metadata needs its own vocabulary; these tags inform possible fields, not inferred field values                         |
| Nails frequently includes nailart, nails, chromenails, naildesign and gelx                                | Design/Technique are useful type-owned examples for verification, without filling values on posts                            |
| Owner custom metadata consists only of creator/caption overrides on one Food post; item_metadata is empty | Preserve source/owner text and allow deliberate metadata setup; do not pretend inferred fields already exist                 |
| The captured configuration has 16 active palette names                                                    | Keep associations in a bounded selection area rather than pushing Save below a long unbounded list                           |
| Places to visit was a user example, not an existing captured collection                                   | Include it as an editable initial type; do not claim a captured Places collection or classify individual posts automatically |

The revised preview uses a separate local PostgreSQL QA copy named `instagram_collection_types_qa_20261222`. It includes all 1,131 saved-item rows, of which the personal collection posts total 302, plus collections, filing, metadata and palette names. Media objects, authentication credentials, the active capture queue and provider setup were not copied. The source database was not migrated or edited.

After browser testing, a read-only comparison confirmed all 1,131 source/copied records match for URL/source identity, title, notes, creator/caption, source/owner JSON, hashtags, related links, save time and workflow/favorite/pin/Trash state. Updated time is excluded because the existing filing trigger runs while establishing the QA copy. A temporary, unassigned type used to verify create/rename was removed from QA by its exact generated ID; no source data was changed.

## Model and Migration

Migration 0028 adds global `collection_types`, collection/type memberships and type-scoped metadata definitions. It backfills the previous label array into shared definitions and memberships before removing that array. Initial names Food, Nails and Places to visit come from the user's examples. Collections without an existing assignment are matched only by exact name, ignoring case.

Properties resolve global → assigned types → explicit collection override. Same-key type definitions must agree unless an explicit collection override resolves the difference. Ambiguous assignments and definition changes are blocked, including for empty collections. Existing-value impact checks apply to type assignments and type-owned property edits; incompatible values are never coerced or deleted. Reset is offered only when an unambiguous inherited definition exists.

No type-specific property values are filled on captured posts. Design and Technique were created only as QA definition examples for Nails through the actual interface.

## Design Critique and Pattern

Applied design-critique, design-system and frontend-app-builder using its scoped existing-system refinement exception. No new Image Gen concept was needed: the user's corrections and [before screenshot](before.png) are the reference for this refinement, superseding the earlier concept's two-line property rows and combined page.

| Finding                                                       | Change and purpose                                                                             |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Type/scope occupy a second line and Edit opens a distant form | Put property/type/actions on one line and replace that row with edit controls                  |
| Add property / Save property text adds visual weight          | Use Add for the blank row and labelled Save/Cancel icons in the edited row                     |
| Different action widths shift columns                         | Use the same name/type/64px-action grid for read, edit and add states                          |
| Default-type select stretches across the panel                | Limit its field to 224px with an adjacent Save action                                          |
| Helper and placeholder text look alike                        | Helpers use semantic foreground; placeholders retain muted color plus italic styling           |
| General/Metadata links are scroll anchors                     | Give them separate addressable page states and render only the selected form                   |
| Collection types are editable labels local to one collection  | Select shared global types; define each type's metadata under main Settings → Collection types |

Reuse existing shadcn Card, Field, Input, NativeSelect and Button primitives, Geist typography, semantic theme tokens and lucide icons. No theme-wide contrast override or new design system was introduced.

## Browser Verification

Used the built-in browser at the existing desktop viewport and 390 × 844. Compared saved before/after images using `view_image` for copy, hierarchy, row alignment, typography, palette, helper/placeholder distinction and scrolling. No external browser fallback was used.

Verified workflows:

1. Open Nails settings through its gear using the captured-data QA copy; General contains type selection, hashtags and palette associations, without metadata controls.
2. Open main Settings → Collection types, then Nails; create Technique and Design with the Add row.
3. Edit Technique in its existing row, save Boolean and then restore String; verify its row updates without a separate editor below.
4. Open the collection Metadata page and verify it inherits both Nails properties, labelled as type-owned.
5. Open an inline collection override, verify controls stay in the same row, then cancel without changing data.
6. Assign two types in General, save, then restore the original Nails-only selection; metadata values remain unchanged.
7. Create and rename a temporary QA type through the interface; verify its stable link ID, then remove only that unassigned fixture.

Measured the default-type field at 224px. At a 390px viewport, the document scroll width is 390px. The edited row and Add row share exactly the same column widths (108px, 104px, 64px) and column positions. Focus enters the inline type selector; Tab advances to Save. Helper text is foreground-colored; placeholder styling is muted and italic. The actual Geist font loads in the isolated preview.

During verification the dev server retained old module output after edits. Restarting the isolated preview cleared it; final measurements and screenshots use the fresh process. Worktree dependencies were copied locally to avoid a font asset being rejected by Vite's file-serving boundary; no package or Vite access policy was changed.

[Light metadata](metadata-light.png), [dark metadata](metadata-dark.png), [inline editing](metadata-inline.png), [mobile metadata](metadata-mobile.png), [mobile inline editing](metadata-mobile-inline.png), [General](general.png), [global types](types.png).

These screenshots verify the user's revised layout within the existing system. No human design/code approval or comprehensive security audit is claimed.

## Checks and Limits

Regression coverage includes shared type metadata and rename identity, global/type/collection inheritance, incompatible assignments, impact confirmation, cross-type conflicts with and without collection overrides, and atomic migration of existing labels/filing/post metadata. Migration 0028 was exercised both as an upgrade from 0027 and in the isolated PostgreSQL QA copy.

Final functional checks passed: `npm test` (287 tests across 36 files), `npm run typecheck` and `npm run build`. Documentation and formatting checks (`npm run docs:check`, `npm run format:check`) and `git diff --check` also passed.

Primary runtime/database migration remains pending. Automatic collection hashtag groups, generic typed search/post inputs and later backlog work remain outside this correction. Existing metadata names stay stable keys; inline editing changes the declared type and scope override.

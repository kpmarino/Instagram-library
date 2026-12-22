# Metadata Table Component Audit

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented locally; human review pending
**Last Updated:** 2026-12-22

## Scope and Reference

The user requested correct use of existing shadcn/ui components, composition before custom components, DRY implementation and research into established design systems and Astryx. The user confirmed the affected surface is Collection settings / metadata fields. This isolated worktree starts at the collection-settings branch and uses its existing QA database. No production database changes or migration are required.

This is a scoped existing-system fix under frontend-app-builder, using design-critique and design-system. The [rendered before reference](before.jpg) and the user's component-first requirements replace a new Image Gen concept. The docs-writer skill applies to these notes and the reusable component standard.

## Findings Before Implementation

- Rows imitate a table using a custom three-column grid, without semantic headers.
- Source names sit immediately beside property names, making the two hard to distinguish.
- Type values sit far from property names without column labels to guide scanning.
- Source names disappear at mobile widths.
- The installed shadcn Table already provides the required semantic structure, row separators and hover treatment.
- The same editor serves global, collection-type and collection settings; preserve this shared ownership.

## Implementation Specification

- Retain the Settings navigation, Card composition, Properties heading, existing text, compact Add row and inline editing.
- Compose installed Table, TableHeader, TableHead, TableBody, TableRow and TableCell. Use Property, Type, Source and Actions column headings.
- Use native table semantics and explicit row/column scope. Keep forms inside cells, associating selects and submit buttons with their form IDs across cells.
- Reuse Field, FieldGroup, FieldLabel, Input, NativeSelect, Button and Empty. Do not introduce a new UI primitive or dependency.
- Use existing Geist typography and semantic background, card, foreground, muted, border and ring tokens. Use Button variants and sizes for controls.
- Retain single-line property rows, preserve every source label, and contain horizontal overflow inside a keyboard-focusable table region on narrow screens. Keep every column in normal table flow so scrolling does not overlay controls.
- Preserve loading/error/impact-confirmation behavior in the owning MetadataSettings component. Disable row actions during saves; support Escape to cancel and return focus to the initiating edit control.
- Share table column geometry across read, edit and Add states. Keep stable metadata keys read-only and preserve scope/inheritance logic.

## Research

- [shadcn Table](https://ui.shadcn.com/docs/components/base/table): installed semantic table composition fits these comparable records.
- [shadcn Data Table](https://ui.shadcn.com/docs/components/base/data-table): the advanced recipe composes Table with TanStack Table; sorting, filtering and pagination are not required for this small editor.
- [shadcn Field](https://ui.shadcn.com/docs/components/base/field): compose labels, controls and help text.
- [shadcn registry directory](https://ui.shadcn.com/docs/directory): community components and blocks are available through registry namespaces; the directory is not a quality ranking.
- [IBM Carbon data-table guidance](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines): clear headers, consistent row anatomy, and separating table-wide controls from record actions.
- [Astryx](https://github.com/meta/astryx) and its [official site](https://astryx.atmeta.com/): cohesive React components, themes and composed page patterns; the site currently identifies the system as beta. Its composition-first approach is relevant, while replacing this project's chosen system would require a separate migration decision.

The shadcn package is installed, with Base UI Nova configured in components.json. No shadcn MCP tools are exposed, and no shadcn server appears in the local Codex MCP configuration. The plugin directory search also returned no shadcn plugin. The installed CLI can provide registry search and documentation without an MCP connection. No MCP configuration was changed.

## Verification

Used the built-in browser against the isolated preview at 1280 × 720 (the before reference's native size), the default desktop viewport and 390 × 844. No external browser fallback was needed. Inspected the saved before and latest desktop/mobile/empty-state images with view_image. Dark-mode evidence was also captured and inspected. No Image Gen asset was required by the scoped existing-system exception.

### Comparison Ledger

| Comparison                | Before evidence                                                      | Final evidence and result                                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Content hierarchy         | [Before](before.jpg): name and source touch, with no column headings | [Desktop](desktop.jpg): Property, Type, Source and Actions headings; source has its own column                                                              |
| Layout and spacing        | Custom grid imitates record rows                                     | Installed Table rows/cells share one colgroup across read, edit and Add states                                                                              |
| Typography and icons      | Geist, compact text, lucide controls                                 | Same loaded Geist family and theme typography; Button controls size their lucide icons                                                                      |
| Palette and containers    | Existing background, Card and border tokens                          | Same tokens and Card framing; [dark](dark.jpg) uses the inherited semantic palette                                                                          |
| Responsive behavior       | Source is hidden on mobile                                           | [Mobile](mobile.jpg) retains all columns with contained horizontal scrolling; document width and scroll width both measure 390px                            |
| Inline controls and focus | Grid swaps name/type/action contents                                 | [Mobile editing](mobile-inline.jpg) and [desktop editing](desktop-inline.jpg): selectors, Save and Cancel remain aligned; Escape restores edit-button focus |
| Empty state               | Blank Add-only list                                                  | [Global empty state](global-empty.jpg) uses the installed Empty composition with a clear next step                                                          |

The first browser pass exposed two issues that were corrected: React reused the clicked Edit button as a submit button, causing an immediate save; distinct keyed button identities now preserve the intended click. A sticky Actions experiment overlaid mobile controls, so the final table keeps normal column flow and horizontal scrolling.

The above-the-fold copy comparison retains the existing page title, navigation, Card title, helper, Properties and Add labels. Intentional additions are the four table headings and the global empty-state guidance. The repeated source text in the Add row labels the scope of a new definition. Existing property names remain read-only text during editing rather than a redundant read-only input.

### Exercised Workflows

1. Open Settings → Collection types → Nails through the interface and inspect its existing Design/Technique definitions.
2. Open Technique editing and verify focus enters its selector without saving. Tab reaches Save. Change String to Boolean, save with Enter, reload and verify persistence; restore String.
3. Cancel using Escape and the Cancel button; verify focus returns to Edit Technique.
4. Submit the Add row with the existing Design/String key; verify one definition remains, the form clears and focus returns to the new-name field. No extra fixture definition was created.
5. Open global Metadata with no definitions; verify Empty and native required-name validation, including focus and the browser's missing-value message.
6. Reach Nails settings from the library, open Metadata, create an unchanged-type collection override, verify Source becomes Collection and the inherited-reset action appears, then restore the inherited Nails definition. No collection override remains from this check.
7. At 390px, scroll the region using ArrowLeft and access actions through the horizontal table scroll. The region measures 316px with 448px of table content. Keyboard focus can reveal offscreen controls without widening the page.
8. Inspect semantic column scopes, row headings, field labels, disabled saving controls and native form associations. No forms are invalid children of table/tr/tbody. Edit forms own their selector/submit button; Add owns its input/selector/submit button.

The final rendered implementation was verified against the written component specification, user correction and saved before reference for copy, layout, typography, palette, spacing, icons and responsive behavior. No material mismatch remains within this scoped correction. Horizontal scrolling on narrow screens is intentional. A full screen-reader audit and human design/code approval were not performed.

### Checks and Delivery

Final checks passed after the interaction fixes: npm test (287 tests across 36 files), npm run typecheck, npm run build, npm run docs:check, npm run format:check and git diff --check. No source database migration, queue operation, media retrieval, external publishing, library migration or MCP configuration change was performed. UI mutations were confined to the existing QA database; tested definition types and inheritance were restored.

Work is local on codex/shadcn-metadata, based on c72558f in codex/collection-settings. The main runtime still serves main. The user confirmed the metadata scope before delivery. This correction covers that shared editor; it is not an app-wide redesign.

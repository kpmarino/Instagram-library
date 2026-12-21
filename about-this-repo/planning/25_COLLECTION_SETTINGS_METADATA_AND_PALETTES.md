# Collection Settings, Metadata and Palettes

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft requirements; implementation not started; open to further additions
**Last Updated:** 2026-12-20

## Outcome and Scope

Make collections useful workspaces for organizing and finding posts, with their own settings, custom metadata and associated color resources. Keep global defaults visible and understandable while allowing collection overrides and efficient bulk editing.

The requirements below come directly from the user's December 20 request. They are planned work, not implemented capabilities or human design approval. This update records intent; implementation requires a separate request. The user expects to add more requirements later.

Batch mode is the user's requested default for the planning conversation. This does not define an application batch mode or change the library's browsing defaults.

## Requested Requirements

### Collection and Global Settings

- Give each collection its own settings page for managing hashtags, choosing its collection type and associating resources such as color palettes.
- Open collection settings through an icon beside the collection name. Open global settings through the main Settings entry.
- Support settings at both global and collection scope where applicable. Show inherited global values as placeholders in collection settings, with helper text explaining inheritance and overrides. A side-by-side presentation is an alternative to evaluate during design.
- Prioritize space efficiency, readability and good UX. Follow the project's required design skills, existing shadcn components and tokens when designing these surfaces; no layout is settled by this brief.

### Collection Hashtags and Search Filters

- When a collection is selected, make its hashtags available in the filter. Whether they are automatically applied remains an open question.
- Let the owner add search filters for color, design, pattern, technique and other custom metadata properties.
- Support custom metadata definitions globally and for individual collections so filters reflect the relevant fields.

### Metadata Definitions and Bulk Editing

- Give each custom metadata property a name and a declared type, such as string or integer.
- Support a default property type at global and collection scope. Use string when no other default is configured.
- Keep the property's technical type hidden during ordinary post editing while using it to select the input control and validate values. Property definition settings still need a way to choose the type.
- Allow bulk metadata editing for selected posts, extending the existing editor to use defined properties and suitable input controls.
- Preserve existing owner metadata and unrelated fields when introducing definitions or changing selected values. Type conversion and bulk clear behavior need explicit rules before implementation.

### Palette Purpose and Post Palettes

- Define what a palette is for, with examples such as nails, gel and digital. Whether these are multiple labels or separate dimensions remains open.
- Associate relevant palettes or other resources with collections.
- Allow custom palettes on individual posts, including colors chosen from associated palettes and colors added with an eyedropper and/or color wheel. The exact combination of color controls remains open.
- Keep per-post choices and existing shared palette data intact when editing associations. Decide whether selected shared colors are copied or remain linked before implementation.

### Color Extraction and Advanced AI

- Support reading colors from images and video. Evaluate code-based extraction alongside optional AI; AI is an advanced mode.
- Investigate supported access through an AI subscription account or an API. Provider support, sign-in, costs and allowed account use are feasibility questions, not promised integrations.
- Extend the existing deterministic image extraction where useful. Video frame selection or sampling needs separate work; current batch image analysis skips videos.
- Keep AI optional and distinguish approximate image/video colors from calibrated product colors. Proposed AI work is recorded here as requested future scope; no provider connection, paid call or enrichment is authorized by this planning update.

## Existing Foundations

The following observations are based on current source inspection, not a new runtime verification.

| Area         | Existing behavior and evidence                                                                                                                                | Planned extension                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Collections  | Basic collection fields in `src/db/schema/index.ts`; actions in `src/services/library/collections.server.ts` and `src/components/library/collection-menu.tsx` | Collection settings, type, hashtags and resource associations  |
| Metadata     | Arbitrary JSON metadata; individual editing in `src/components/library/link-dialog.tsx`                                                                       | Named definitions, declared types and scoped defaults          |
| Bulk editing | Selected-item JSON metadata editing in `src/components/library/bulk-edit-dialog.tsx`; merge/replace support in `src/services/workspace/workspace.server.ts`   | Typed field editing with clear preserve/set/clear behavior     |
| Filters      | Collection and hashtag filtering in `src/services/library/items.server.ts`                                                                                    | Collection-owned hashtag options and metadata filters          |
| Palettes     | Reusable color sets, swatches and saved region analyses in `src/db/schema/index.ts`                                                                           | Purpose, collection association and composed post palettes     |
| Extraction   | Deterministic clustering in `src/domain/colors/color.ts`; image-region analysis in `src/components/library/color-panel.tsx`                                   | Video analysis and optional advanced AI                        |
| AI           | Adapter gateway and budgets in `src/services/ai/gateway.server.ts`                                                                                            | Verified provider access, concrete drivers and supported media |

Existing swatch collections remain distinct from personal post collections. Any proposed unification or conversion needs its own decision; a new collection type must not silently move or duplicate owner content. See [Swatch Collections and Capture Metadata](21_SWATCH_COLLECTIONS_AND_CAPTURE_METADATA.md).

## Inheritance Example to Resolve

The requested fallback is collection default type → global default type → string when a property has no explicit type. This example illustrates the fallback; rules for later default changes still need a decision.

| Situation when defining a property                           | Effective type |
| ------------------------------------------------------------ | -------------- |
| No global or collection default                              | String         |
| Global default is integer; collection inherits               | Integer        |
| Global default is integer; collection explicitly uses string | String         |
| Property explicitly declares integer                         | Integer        |

An inherited value must remain distinguishable from a collection override. Placeholder text must have an accessible explanation; existing values must not be silently reinterpreted when a default changes.

## Proposed Delivery Order and Verification

This order is a proposal, subject to the decisions below. It introduces no dates or implementation authorization.

1. **Definitions and settings:** settle collection types, palette purposes, property definitions and inheritance; add PostgreSQL/Drizzle migrations and source-independent validation. Verify global fallback, collection overrides, reset-to-inherit behavior and preservation of legacy JSON values.
2. **Find and edit posts:** expose collection hashtags and typed metadata filters; extend the bulk editor. Verify filter combinations before pagination, mixed selected values, explicit clearing, validation and preservation of untouched fields.
3. **Palette workflows:** associate shared resources and compose palettes on individual posts. Verify shared-palette changes follow the chosen copy/link rule and retain owner choices.
4. **Code-based color analysis:** extend image tooling and settle video frame behavior. Verify deterministic results on fixture images and videos, bounded processing and handling of unavailable media.
5. **Advanced AI feasibility and integration:** verify supported account/API routes before choosing a driver. Require explicit activation, server-only credentials, agreed budgets, provenance and owner review of generated suggestions.

For implementation, inspect the rendered UI first and apply the required design-critique, design-system and frontend-app-builder skills. Verify desktop/mobile workflows, keyboard/focus, scrolling and saved screenshots. Run `npm test`, `npm run typecheck` and `npm run build`; schema changes require aligned migrations and architecture docs. Documentation changes require `npm run docs:check` and `npm run format:check`. Automated checks do not constitute human design approval.

## Open Questions

1. **Collection hashtags:** should selecting a collection only show its hashtags as filter choices, automatically apply them, or both? Showing choices avoids unexpectedly hiding untagged collection posts.
2. **Types and purposes:** should collection types and palette purposes be editable labels, multiple labels, or controlled choices? Nails, gel and digital can describe different dimensions.
3. **Metadata inheritance and changes:** can a collection override a global property's definition, or only its defaults? Should later default/type changes affect existing properties and values, or only new definitions? The proposal is to preserve stored values and validate explicit conversions.
4. **Bulk edits:** should the editor support preserve, set and clear per field, with merge as the default? Existing replace behavior must remain an explicit choice if retained.
5. **Post palettes and controls:** should selected shared colors be copied into a post palette or stay linked? Should both eyedropper and color wheel be included? Copying preserves the chosen post colors when a shared palette changes.
6. **Video analysis:** should colors come from a selected frame/region, representative frames across the video, or both? Which AI account/provider should the later feasibility investigation assess?

## Review State

User-requested backlog additions are captured. Detailed behavior and delivery order remain draft. No application code, database schema, runtime settings or AI connections changed. No human design approval is recorded.

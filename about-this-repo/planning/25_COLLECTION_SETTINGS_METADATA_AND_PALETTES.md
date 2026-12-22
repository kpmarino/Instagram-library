# Collection Settings, Metadata and Palettes

**Project:** Instagram Library
**Owner:** Keily
**Status:** Accepted current backlog; first functional slice implemented locally for review; open to further additions
**Last Updated:** 2026-12-22

## Outcome and Scope

Make collections useful workspaces for organizing and finding posts, with their own settings, custom metadata and associated color resources. Keep global defaults visible and understandable while allowing collection overrides and efficient bulk editing.

The requirements below come directly from the user's December 20 request. They are planned work, not implemented capabilities or human design approval. The user subsequently asked to begin work; the first functional slice is implemented locally as recorded below. The user expects to add more requirements later.

Batch mode is the user's requested default for the planning conversation. This does not define an application batch mode or change the library's browsing defaults.

## Backlog Groups and Precedence

Functionality is the first priority. UI and UX are the other main product groups, in that order of precedence. Each feature slice includes the UI and UX needed to make it usable, accessible and safe; visual polish and broader experience refinements follow working behavior.

Engineering reviews support this product order. Their priority is security, test assertion quality, dependency necessity/exposure, then maintainability and shared patterns. Review the affected area as work reaches it; broad cleanup must not become a prerequisite for unrelated functionality. Confirmed safety or data-loss issues can block affected work. See [review priorities and change rules](26_ENGINEERING_QUALITY_AND_SECURITY_REVIEW.md).

## Functionality — First Priority

### Collection Settings and Metadata Definitions

- Give each collection its own settings for hashtags, multiple shared collection types with their own metadata definitions and associated resources such as color palettes.
- Support global settings and collection overrides where applicable. Allow collection metadata definitions to override global definitions.
- Give each custom metadata property a name and declared type, such as string or integer. Support a default property type at global and collection scope; use string when neither defines a default.
- Use the property's type to select the input control and validate values. Warn before a type change affects existing values, explain the impact and block the change until incompatible existing values are fixed.
- Preserve existing owner metadata when introducing definitions or changing defaults.

### Search and Bulk Editing

- Selecting a collection both exposes its hashtags as filter choices and applies them automatically. Match any configured collection hashtag.
- Allow additional filters for color, design, pattern, technique and other global or collection metadata properties.
- Extend bulk editing for selected posts to defined properties and their input controls.
- Keep is the default for each bulk-edit field. Set and Clear act on pending changes; top-level actions affect all changes while preserving untouched fields and unrelated metadata.

### Palette Purpose, Associations and Post Palettes

- Give palettes multiple custom purpose labels, such as nails, gel and digital. Associate palettes or other resources with collections.
- Support custom palettes on individual posts, using colors from associated palettes, an eyedropper and a color wheel.
- Copy shared colors into post palettes so source palette edits or removal do not alter the independent post copy.

### Color Extraction and Advanced AI

- Read colors from images and representative frames across video. Extend existing deterministic image extraction; video sampling requires new work because current batch analysis skips videos.
- Keep AI as optional advanced mode. Make the account/provider configurable for all AI usage, using API access or subscription access where the provider permits it.
- Verify provider support, sign-in, costs and allowed account use before promising an integration. Distinguish approximate image/video colors from calibrated product colors.
- This backlog records requested future AI scope. No provider connection, paid call or enrichment starts with this documentation update.

## UI — Second Priority

- Provide a collection settings page reached through an icon beside the collection name. Global settings remain under the main Settings entry.
- Expose metadata definition names/types and scoped defaults in settings. Hide technical types during ordinary post editing while presenting the appropriate input field.
- Show inherited global values as placeholders in collection settings. A side-by-side presentation is an alternative to evaluate during design.
- After a bulk-edit value changes, show per-change Set and Clear icons. Provide Set and Clear buttons at the top for all changes.
- Provide both eyedropper and color-wheel controls for post palettes. Reuse existing shadcn components, semantic tokens and suitable shared primitives.

## UX — Third Priority

- Prioritize space efficiency, readability and intent-driven flows. Explain inheritance, overrides and reset behavior with helper text; make warning and validation feedback actionable.
- Make collection filtering and pending bulk changes understandable so users can predict what will be shown or changed. Keep untouched data safe by default.
- Preserve keyboard/focus behavior and responsive usability throughout feature delivery. Detailed layouts remain subject to the project's required design process; no layout is approved by this brief.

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

## Metadata Inheritance

The requested fallback is collection default type → global default type → string when a property has no explicit type. Collections inherit global definitions, then definitions from their assigned global collection types. Explicit collection definitions override both. Conflicting types for one key require an explicit collection override or adjusted type definitions; no silent winner is selected. Warn when a type change would affect existing values, and block the change until incompatible values are fixed.

| Situation when defining a property                           | Effective type |
| ------------------------------------------------------------ | -------------- |
| No global or collection default                              | String         |
| Global default is integer; collection inherits               | Integer        |
| Global default is integer; collection explicitly uses string | String         |
| Property explicitly declares integer                         | Integer        |

An inherited value must remain distinguishable from a collection override. Placeholder text must have an accessible explanation; existing values must not be silently reinterpreted when a default changes.

## Functional Delivery Order and Verification

The user accepted this backlog and subsequently prioritized functionality, UI and UX. The functional sequence below follows dependencies; each slice includes its necessary UI, UX and focused verification. It introduces no dates or implementation authorization.

1. **Definitions and settings:** add global collection types with type-owned metadata, palette purpose labels, property definitions, collection overrides and inherited defaults with PostgreSQL/Drizzle migrations and source-independent validation. Verify fallback, reset-to-inherit, impact warnings, blocking of incompatible type changes and preservation of legacy JSON values.
2. **Find and edit posts:** expose and automatically apply collection hashtags, add typed metadata filters and extend the bulk editor. Verify any-hashtag matching and filter combinations before pagination, mixed values, Keep by default, per-change Set/Clear icons, top-level Set/Clear actions, validation and preservation of untouched fields.
3. **Palette workflows:** associate shared resources and compose independent post palettes using copied colors, an eyedropper and a color wheel. Verify source palette removal or edits do not change the post copy.
4. **Code-based color analysis:** extend image tooling and analyze representative video frames. Verify deterministic results on fixture images and videos, bounded sampling/processing and handling of unavailable media.
5. **Advanced AI feasibility and integration:** provide configurable account/provider selection for all AI use and verify API or permitted subscription routes before implementing drivers. Require explicit activation, server-only credentials, agreed budgets, provenance and owner review of generated suggestions.

For implementation, inspect the rendered UI first and apply the required design-critique, design-system and frontend-app-builder skills. Verify desktop/mobile workflows, keyboard/focus, scrolling and saved screenshots. Run `npm test`, `npm run typecheck` and `npm run build`; schema changes require aligned migrations and architecture docs. Documentation changes require `npm run docs:check` and `npm run format:check`. Automated checks do not constitute human design approval.

## Planning Readiness

The current requirements questions are resolved. Collection hashtag filters match any configured hashtag. Type changes that affect existing values show a warning and remain blocked until incompatible values are fixed.

The user accepted the current backlog and delivery order on December 21, 2026. The backlog remains open for further user additions. Provider access feasibility, supported subscription routes and detailed UI design are verification tasks for the relevant future phase; no specific provider compatibility is promised.

## Additional Engineering Review Backlog

The user added [maintainability, dependency, test-quality and security reviews](26_ENGINEERING_QUALITY_AND_SECURITY_REVIEW.md) to the backlog. The supporting brief records shared primitives and intent-driven UX, dependency necessity and placement (including global tools), package justifications and local alternatives, assertion quality and defensive security scope. These reviews have not started. Their order is security, test assertion quality, dependency necessity/exposure, then maintainability/shared patterns, supporting the product priorities above.

## Intent and Boundaries of Every Code Change

Every code change must be discrete and have a stated intent, a bounded scope and verification tied to that intent. Keep unrelated changes separate so a reviewer can understand the outcome and assess or revert it independently.

A refactor must identify a concrete improvement in efficiency, complexity or safety and explain how to verify it. Shared primitives and consolidation are means to that improvement, not goals by themselves. Do not refactor solely to change style, reduce line count or make code different. Preserve behavior and owner data unless a separate functional change explicitly requires otherwise.

## Review State

User-requested backlog additions and all follow-up answers are captured. The user explicitly accepted this as the current backlog, keeping it open for later additions. Requirements questions are resolved. This acceptance does not authorize implementation or approve a design. The first settings/definition slice is now implemented locally under the subsequent begin-work request. The primary runtime/database and AI connections are unchanged. No human design approval is recorded.

## Delivery Progress — Collection Settings Foundation

Implemented locally on `codex/collection-settings`: collection settings entry/page, multiple type labels, stored hashtags, palette associations, global/collection property definitions and defaults, impact confirmation, incompatible-value blocking, and validation of existing bulk JSON edits/membership moves. Migration 0027 was exercised in tests and an isolated PostgreSQL QA database. The primary library database/runtime was not changed.

This completes the settings/definition foundation, not the entire backlog. Automatic collection hashtag groups, typed search/post input controls, the new bulk Set/Clear interaction, palette purposes/post palettes, video color sampling, advanced AI and the broader reviews remain pending. See [implementation and verification evidence](../.working/audits/2026-12-22-collection-settings/README.md). Human design/code review remains pending.

## Collection Type and UI Correction — December 22

The user clarified that collection types are global reusable definitions with their own metadata sets, for example Food, Nails and Places to visit. A collection selects types; it does not define free-form type labels. Multiple type assignments remain supported. Metadata resolves global → assigned types → collection override, with explicit conflict checks and the existing value-impact safeguards.

The user also requested single-line property rows, editing in that same row, the action label Add, a compact default-type control, more distinct helper/placeholder text, and separate General/Metadata pages. These corrections are implemented locally with migration 0028. The captured library (196 Food posts and 106 Nails posts) and existing palette names informed the correction; no post metadata values were inferred. See [verification and data findings](../.working/audits/2026-12-22-collection-types/README.md).

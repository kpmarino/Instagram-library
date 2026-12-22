# Collection Settings, Metadata and Palettes

**Project:** Instagram Library
**Owner:** Keily
**Status:** Accepted current backlog; implementation not started; open to further additions
**Last Updated:** 2026-12-22

## Outcome and Scope

Make collections useful workspaces for organizing and finding posts, with their own settings, custom metadata and associated color resources. Keep global defaults visible and understandable while allowing collection overrides and efficient bulk editing.

The requirements below come directly from the user's December 20 request. They are planned work, not implemented capabilities or human design approval. This update records intent; implementation requires a separate request. The user expects to add more requirements later.

Batch mode is the user's requested default for the planning conversation. This does not define an application batch mode or change the library's browsing defaults.

## Requested Requirements

### Collection and Global Settings

- Give each collection its own settings page for managing hashtags, assigning multiple custom collection type labels and associating resources such as color palettes.
- Open collection settings through an icon beside the collection name. Open global settings through the main Settings entry.
- Support settings at both global and collection scope where applicable. Show inherited global values as placeholders in collection settings, with helper text explaining inheritance and overrides. A side-by-side presentation is an alternative to evaluate during design.
- Prioritize space efficiency, readability and good UX. Follow the project's required design skills, existing shadcn components and tokens when designing these surfaces; no layout is settled by this brief.

### Collection Hashtags and Search Filters

- When a collection is selected, both show its hashtags as filter choices and apply them automatically. A post matches when it has any configured collection hashtag.
- Let the owner add search filters for color, design, pattern, technique and other custom metadata properties.
- Support custom metadata definitions globally and for individual collections so filters reflect the relevant fields.

### Metadata Definitions and Bulk Editing

- Give each custom metadata property a name and a declared type, such as string or integer.
- Support a default property type at global and collection scope. Use string when no other default is configured.
- Keep the property's technical type hidden during ordinary post editing while using it to select the input control and validate values. Property definition settings still need a way to choose the type.
- Allow bulk metadata editing for selected posts, extending the existing editor to use defined properties and suitable input controls.
- Allow collection definitions to override global metadata definitions. Warn before a type change affects existing values. Block the type change until incompatible existing values are fixed.
- Keep is the default for every field in bulk editing. After a value changes, provide per-change Set and Clear icons. Also provide Set and Clear buttons at the top that affect all changes, preserving untouched fields and unrelated metadata.
- Preserve existing owner metadata when introducing definitions. A type-change warning must explain the affected values before applying the change.

### Palette Purpose and Post Palettes

- Define what a palette is for using multiple custom labels, such as nails, gel and digital. Collection types also support multiple custom labels.
- Associate relevant palettes or other resources with collections.
- Allow custom palettes on individual posts, including colors chosen from associated palettes and colors added with both an eyedropper and a color wheel.
- Copy selected shared colors into a post palette so its colors remain available if the shared palette is removed. Preserve the independent post copy when the source palette changes.

### Color Extraction and Advanced AI

- Support reading colors from images and video. Evaluate code-based extraction alongside optional AI; AI is an advanced mode.
- Make the AI account/provider configurable for all AI usage. Support API access or subscription account access where the provider permits that use. Verify provider support, sign-in, costs and allowed account use before promising a concrete integration.
- Extend the existing deterministic image extraction where useful. Analyze representative frames across a video; sampling needs separate work because current batch image analysis skips videos.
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

## Metadata Inheritance

The requested fallback is collection default type → global default type → string when a property has no explicit type. Collection definitions can override global definitions. Warn when a type change would affect existing values, and block the change until incompatible values are fixed.

| Situation when defining a property                           | Effective type |
| ------------------------------------------------------------ | -------------- |
| No global or collection default                              | String         |
| Global default is integer; collection inherits               | Integer        |
| Global default is integer; collection explicitly uses string | String         |
| Property explicitly declares integer                         | Integer        |

An inherited value must remain distinguishable from a collection override. Placeholder text must have an accessible explanation; existing values must not be silently reinterpreted when a default changes.

## Delivery Order and Verification

The user accepted this as the current backlog, including the delivery order below. It introduces no dates or implementation authorization.

1. **Definitions and settings:** add multiple custom type/purpose labels, property definitions, collection overrides and inherited defaults with PostgreSQL/Drizzle migrations and source-independent validation. Verify fallback, reset-to-inherit, impact warnings, blocking of incompatible type changes and preservation of legacy JSON values.
2. **Find and edit posts:** expose and automatically apply collection hashtags, add typed metadata filters and extend the bulk editor. Verify any-hashtag matching and filter combinations before pagination, mixed values, Keep by default, per-change Set/Clear icons, top-level Set/Clear actions, validation and preservation of untouched fields.
3. **Palette workflows:** associate shared resources and compose independent post palettes using copied colors, an eyedropper and a color wheel. Verify source palette removal or edits do not change the post copy.
4. **Code-based color analysis:** extend image tooling and analyze representative video frames. Verify deterministic results on fixture images and videos, bounded sampling/processing and handling of unavailable media.
5. **Advanced AI feasibility and integration:** provide configurable account/provider selection for all AI use and verify API or permitted subscription routes before implementing drivers. Require explicit activation, server-only credentials, agreed budgets, provenance and owner review of generated suggestions.

For implementation, inspect the rendered UI first and apply the required design-critique, design-system and frontend-app-builder skills. Verify desktop/mobile workflows, keyboard/focus, scrolling and saved screenshots. Run `npm test`, `npm run typecheck` and `npm run build`; schema changes require aligned migrations and architecture docs. Documentation changes require `npm run docs:check` and `npm run format:check`. Automated checks do not constitute human design approval.

## Planning Readiness

The current requirements questions are resolved. Collection hashtag filters match any configured hashtag. Type changes that affect existing values show a warning and remain blocked until incompatible values are fixed.

The user accepted the current backlog and delivery order on December 21, 2026. The backlog remains open for further user additions. Provider access feasibility, supported subscription routes and detailed UI design are verification tasks for the relevant future phase; no specific provider compatibility is promised.

## Additional Engineering Review Backlog

The user added [maintainability, dependency, test-quality and security reviews](26_ENGINEERING_QUALITY_AND_SECURITY_REVIEW.md) to the backlog. The supporting brief records shared primitives and intent-driven UX, dependency necessity and placement (including global tools), package justifications and local alternatives, assertion quality and defensive security scope. These reviews have not started; their priority relative to the feature sequence remains unassigned.

## Review State

User-requested backlog additions and all follow-up answers are captured. The user explicitly accepted this as the current backlog, keeping it open for later additions. Requirements questions are resolved. This acceptance does not authorize implementation or approve a design. No application code, database schema, runtime settings or AI connections changed. No human design approval is recorded.

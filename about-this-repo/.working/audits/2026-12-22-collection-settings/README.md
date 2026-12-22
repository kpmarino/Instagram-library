# Collection Settings Foundation — Verification

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented locally; human review pending
**Last Updated:** 2026-12-22

## Intent and Scope

Deliver the first functional backlog slice: collection settings and typed metadata definitions with global inheritance and safe type changes. Keep the scope separate from generic filters, the redesigned bulk editor, post palettes and advanced color analysis. No dependency was added or reclassified.

Worktree: `.worktrees/collection-settings`, branch `codex/collection-settings`. The primary checkout and live library database remain unchanged. The preview uses synthetic data in the separate local PostgreSQL database `instagram_collection_settings_qa_20261222`, on port 3001. It runs Vite directly, so the automatic capture worker is not started.

## Initial UI Critique

Inspected the existing library and Settings → Appearance in the built-in browser before implementation. [Initial settings screenshot](before-settings.png).

| Finding                                                                              | Impact                                                      | Response                                                                                              |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Collection rows expose an overflow menu but no direct settings destination           | Settings are not discoverable beside a collection           | Add a labelled gear link next to the name, retaining the existing actions menu                        |
| Settings already has a readable sidebar/content hierarchy and established tokens     | A separate new shell would duplicate navigation and styling | Extend the existing settings route and primitives                                                     |
| Existing metadata controls require raw JSON; there is no definition/inheritance view | Owners cannot inspect property scope or input type          | Add explicit definition rows and scoped default controls                                              |
| Collection and global settings can be confused                                       | Users could unintentionally change the whole library        | Show the collection name, scope on rows, Use global, helper text and an explicit global-settings link |
| Dense tables and inline forms can overflow narrow screens                            | Small-screen editing would require sideways scrolling       | Use wrapping definition rows and stack the form at mobile widths                                      |

## Design System and Reference

Used design-critique, design-system and frontend-app-builder. [Concept](concept.png) was generated with the built-in Image Gen tool before UI implementation; it is an implementation reference, not a human-approved design. [Full generation prompt](CONCEPT_PROMPT.md). The generation brief requested the existing sage settings shell, collection general fields, inherited default type, scoped definitions and property creation form. No generated raster is shipped as application UI.

Information order: collection identity → general settings/resources → scoped default → definition list → property form → impact/error/status feedback. The two forms save independently to preserve a collection draft while editing definitions.

Reuse: shadcn Card, Field, Input, NativeSelect and Button; Geist typography, existing semantic background/card/border/muted/primary/destructive tokens; lucide settings/edit/reset icons. `PropertyTypeSelect` shares the scoped default control; `MetadataPropertyEditor` owns definition editing separately from collection drafts. No new tokens or styling system were introduced.

States covered: loading, no definitions, inherited/global property, local override, reset to global, save in progress, successful save, compatible-impact confirmation and incompatible-value error. Forms use associated labels, disabled fieldsets while saving, live status/error text and real links for navigation.

## Browser Verification and Fidelity Ledger

Used the built-in browser, not a Playwright browser fallback. Checked the existing desktop viewport, 1428 × 1101 (the generated reference dimensions) and 390 × 844. Reset viewport overrides after checking. Inspected the saved reference and final implementation screenshots with `view_image`.

| Comparison          | Evidence and result                                                                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copy and hierarchy  | Collection settings heading and collection identity precede General and Metadata. Added association labels are directly requested product content; helper copy states hashtags are stored for later filter work |
| Shell and container | Preserved the existing max-width app shell, sidebar and single main panel; no nested card grid                                                                                                                  |
| Typography          | Retained existing heading/label/body styles rather than introducing a second scale; mobile labels and helpers wrap without clipping                                                                             |
| Palette and icons   | Sage light tokens match the reference direction. Also inspected the existing dark theme; settings/edit/reset use the existing lucide family                                                                     |
| Form layout         | Desktop property form uses columns; mobile stacks fields and the primary action. Definition rows show type/scope together instead of a fixed three-column table to prevent horizontal overflow                  |
| Save boundaries     | Save collection precedes the property section because definitions are saved separately; this is an intentional functional adaptation from the concept's bottom save button                                      |
| Scrolling and focus | Mobile anchor navigation reaches metadata. Tab from Property name focuses property-type. Read-only DOM measurements showed viewport width 390 and document scroll width 375, with no horizontal overflow        |

[Desktop implementation](desktop.png), [mobile General](mobile-general.png), [mobile Metadata](mobile-metadata.png), [blocked type change](blocked-type-change.png). The first mobile screenshot captured during viewport transition was discarded; final images were inspected after the viewport settled.

Actual workflows exercised:

1. Open collection settings using the new gear beside Nails.
2. Save multiple collection labels, a palette association and an integer default; revisit and verify persistence.
3. Define Coats using the collection default; confirm the warning for its existing compatible numeric value.
4. Attempt an integer definition for Technique containing a string; verify the change is blocked and no definition/value is changed.
5. Add a global Finish property, verify collection inheritance, override it locally as Boolean, then reset it to the global String definition.
6. After separating editor ownership, edit Coats from Integer to Number, confirm the impact and verify the saved type and reset form.

The implementation was compared against the generated reference with the listed functional/responsive adaptations. No remaining material clipping, overflow or inaccessible primary control was observed in the checked views. Human visual/code approval remains pending; no agency sign-off is claimed.

## Data and Security Verification

Migration 0027 applied successfully to the isolated PostgreSQL database. PGlite tests execute the complete migration chain. New mutations remain behind owner authentication, same-origin checks and the existing editing feature gate. Metadata validation is shared with bulk JSON edits and collection moves; no string-to-number coercion or silent source-value rewrite occurs. Trashed posts remain included in type-impact checks.

Regression tests cover reserved keys, safe integers, default inheritance and preservation, local overrides, confirmation without premature writes, incompatible/legacy values, atomic bulk rejection, membership moves, reset-to-global rejection and cascade/data preservation. They also cover retaining an already associated palette in Trash without allowing a new association to it, plus authentication/origin/feature enforcement.

The initial post fixture returned its row before a membership trigger changed updatedAt; it now rereads the persisted fixture before comparisons. Collection deletion explicitly permits the documented timestamp change while asserting the rest of the post is preserved. These corrections retain meaningful data-preservation assertions.

## Checks and Remaining Work

Passed: all 283 tests across 35 test files, `npm run typecheck`, `npm run build`, `npm run docs:check`, `npm run format:check` and `git diff --check`. The client build was also checked for the server configuration/metadata SQL markers `DATABASE_URL`, `OWNER_PASSWORD_HASH`, `metadata_properties` and `741930`; none were present. This targeted check does not constitute a full security audit.

Remaining: automatic collection hashtag groups, typed post/filter inputs, per-change/top-level bulk Set/Clear, palette purposes and post palettes, video sampling, AI provider integration and the broader engineering reviews. Only synthetic data was used; primary-data migration and real-owner acceptance remain separate verification steps.

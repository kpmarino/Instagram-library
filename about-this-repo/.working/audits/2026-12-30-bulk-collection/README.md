# Combined Collection Selection

The owner requested one dropdown supporting search/scroll, entering a new name
and saving it on focus leaving the field. The [rendered baseline](before.jpg)
had a native select and a separate name/Create control. Blurring the name left
Unfiled selected; import knew only the selected ID.

Apply design-critique, design-system and frontend-app-builder's small existing-UI
exception. Preserve the dialog, Links field, buttons, Geist and semantic tokens.
Use the official shadcn Base UI Combobox/Input Group with Field. No Image Gen
concept or custom primitive is needed.

## Interaction Specification

One labelled field offers Unfiled, saved collections and a Create option for an
unmatched trimmed name. Bound and scroll the popup. Use Base UI's keyboard/pointer
selection. Leaving the control/popup or Enter without a highlighted option commits
the draft. Case-insensitive exact matches reuse the existing ID; blank means
Unfiled. Escape restores the prior choice. Failed saves retain the draft/error.

The shared picker serves bulk imports and moving posts/creating collections.
Form submission joins any pending save and uses the returned ID. Import/move
cannot proceed after creation failure. Collection creation is saved separately,
as with the prior Create button. Import/checkpoint recovery locks the choice.

## Component Research

- [Official shadcn Combobox](https://ui.shadcn.com/docs/components/base/combobox)
  and configured registry: add Combobox/Input Group, preserve existing primitives.
- [Base UI API](https://base-ui.com/react/components/combobox) and installed types:
  controlled input, values, filtering and keyboard behavior.
- [basecn creatable example](https://basecn.dev/docs/components/combobox-baseui)
  and [flowkit-ui](https://flowkit-ui.vzkiss.com/docs): relevant community options;
  official primitives already support the required feature composition.

## Verification Plan

Use an isolated PostgreSQL QA database. Exercise blur, immediate submit, exact-case
reuse, existing search results, Escape, failed-save retry, keyboard navigation,
long-list scrolling and mobile. Inspect baseline/final screenshots with view_image
for copy, spacing, typography, colors and responsive overflow. Record results and
actual PR review state with delivery; automated checks imply no human approval.

## Completed Browser and Database Checks

The built-in browser exercised the actual app/API against an isolated PostgreSQL
database with 62 initial collections. No capture worker ran in that QA preview.
No owner collections, notes, media or dedicated account profile were used by QA.

- Blur saved Baking ideas; a mixed-case exact name reused its single record.
- Search for 60, ArrowDown/Enter selected Reference 60 without creating 60.
- The 1,828-pixel list scrolled inside its 252-pixel viewport. Clearing selected
  Unfiled; Escape restored the prior choice without saving discarded drafts.
- Holding the collection-creation advisory lock delayed save for 35 seconds.
  A single direct Import click showed Saving/Importing, with zero new collections
  and zero saved posts while blocked. After release, exactly one collection was
  created, and the link was filed there with one durable capture entry.
- A collection inserted outside the open dialog caused a genuine API conflict.
  Import stopped, retained the draft and displayed the error. Renaming/retrying
  saved the next post in Recovered QA, without an Unfiled intermediate import.
- Pointer Create, Enter, standalone Done and immediate Move each created one
  named collection. A later duplicate import retained the moved collection,
  owner title and note, with no duplicate media queue entry.

The initial workflow verification had two imported posts and two durable capture entries.
SQL assertions verified correct membership, preserved owner metadata, one record
per created name, and no 60/Discard QA/Ba collections.

Final project checks passed: 315 tests across 40 files, TypeScript, production
build, documentation lint/link checks, formatting and live PostgreSQL/API smoke
checks. Browser scenarios above were exercised manually through the built-in
browser, with database assertions; they are distinct from the automated unit/API
suite. Mobile checks used desktop viewport emulation; a physical touch device and its software keyboard were unavailable. To check that platform, type a new name, tap Links and Import, then confirm the saved name and destination.

## Visual Comparison

Saved [desktop](desktop.jpg), [mobile](mobile.jpg) and
[mobile search](mobile-search.jpg) views were inspected with `view_image`, as was
the baseline. Browser viewport checks used the default desktop and 390 × 844.

| Comparison             | Result                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Information order      | One Collection field precedes Links; the duplicate name/Create row is removed.                                                 |
| Copy                   | Dialog title/import explanation, Links help and action labels retained; collection help explains blur saving.                  |
| Typography and spacing | Existing Geist, Field, Input Group and form gap tokens retained.                                                               |
| Palette                | Semantic tokens retained; isolated QA inherited dark/system mode while the primary baseline used its owner's light preference. |
| Controls               | Existing buttons remain; combobox uses official chevron/check icons, a named trigger and one input Tab stop.                   |
| Responsive layout      | Mobile dialog and popup fit without horizontal overflow; footer actions remain reachable.                                      |

The small existing-system specification was faithfully verified. No material
visual mismatch remains. No human design approval is implied.

## PR Review Follow-Up

Automated code review identified a saved-name collision with the synthetic
Unfiled choice. The problem was reproduced through a real QA import: typing the
saved name UNFILED resulted in no membership. Name resolution now checks saved
IDs first; the explicit no-membership option is labelled Unfiled (no collection).
Blank text and explicit option selection remain no-membership actions.

Four automated regression tests cover saved Unfiled precedence, blank text,
Unfiled fallback and normal trimmed/new names. Browser/API/SQL retests verified
that both Import and Move target the saved UNFILED record when typed, while the
explicit no-collection choice clears membership. The QA database then contained
four imported test posts. No primary owner data was touched.

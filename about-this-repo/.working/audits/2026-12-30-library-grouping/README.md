# Collection Grouping and Date Search Verification

## Scope and Design Findings

The owner requested grouping to the left of Sort, based on filters, author and month, plus date-range/single-date search. In a clarification the owner selected original Instagram post date. The inspected main gallery had search and four native filter controls, then a result count, Sort and Browse mode. It had no grouping sections/date filter. Adding another always-expanded form would increase vertical noise, especially on mobile. Preserve the existing shell, gallery cards, theme, collection sidebar and responsive columns.

Design specification: compose installed shadcn NativeSelect, Button, Input and Field primitives. Put Group by directly before Sort in DOM/visual order, wrapping in the same order on mobile. Default None. Add an explicit original-post-date button beneath search with a toggled inline form, Single date/Date range, labelled native date fields, Apply/Cancel/Clear and visible applied dates. Use semantic foreground/muted/border/ring/background tokens and existing Geist sizes. Group headings are h2 with a divider and honest loaded/total counts. Unknown dates/authors/hashtags have explicit fallback sections. Loading hides prior group data; API errors keep Retry, empty filters show No matching items. This is a bounded existing-system refinement; the frontend skill's small-fix exception applies, so the existing screenshot is the visual reference and no generated concept is needed. No human design approval is claimed.

Research: inspected official [Native Select](https://ui.shadcn.com/docs/components/base/native-select), Input and Date Picker registry items/examples, [date composition](https://ui.shadcn.com/docs/components/base/date-picker), the [directory](https://ui.shadcn.com/docs/directory), and relevant [community date examples](https://shadcnstudio.com/docs/components/date-picker). Calendar/Popover and community date widgets add unnecessary dependencies for two native calendar-date inputs. Feature-specific composition supplies the applied/draft/filter behavior; no custom primitive is needed. No dependency change.

## Evidence and Fidelity Ledger

Browser/IAB was used throughout. Images are direct browser screenshots saved locally and inspected with view_image; baseline is the existing interface, with intended additions defined above. Desktop used the browser's default viewport (1007×1232 at baseline, 1265×712 during QA); mobile was 390×844. Default viewport override was restored. Primary uses saved light theme; isolated QA uses system dark, without changing owner preferences.

| Comparison                      | Evidence                                                                 | Result                                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell and gallery structure     | [Before](before.jpg), [desktop](desktop.jpg)                             | Preserved sidebar, header, cards and responsive columns; QA contains disposable link-only fixtures                                                                   |
| Toolbar order                   | Desktop and [mobile groups](mobile-groups.jpg)                           | Group by before Sort, then Browse; wraps vertically without page overflow                                                                                            |
| Typography and hierarchy        | Same screenshots                                                         | Existing Geist/control sizes; h2 group title and muted loaded/total counts distinguish content from operations                                                       |
| Palette and borders             | Same screenshots                                                         | Existing semantic tokens; light baseline/dark QA difference follows independent settings                                                                             |
| Date form and responsive layout | [Mobile dates](mobile-dates.jpg), [desktop date form](desktop-dates.jpg) | Screenshot review found squeezed date fields; fixed to full-width rows on mobile and rechecked 309px input widths                                                    |
| Copy and icons                  | Before/after                                                             | Existing copy retained; requested Group by/date labels, group names and explanatory unknown-date text added; existing Lucide CalendarDays and native-select chevrons |

No remaining material visual mismatches against this scoped specification. Faithfully verified for these desktop/mobile surfaces; this is agent verification, not human design approval.

## Functional Evidence

An isolated PostgreSQL database `instagram_grouping_qa_20261230` contained 34 disposable posts, two known authors, mixed statuses/media/archive states, two original dates and unknowns. No capture worker or remote Instagram requests ran against QA. Primary owner data and queue state were not mutated.

- Author group crosses pages: page one 25/28; page two remaining authors/unknowns. Sort inside the group and page reset verified.
- Switching Author to Month initially reproduced an Invalid time value crash from stale author keys during the fetch. Fixed with request/result matching and defensive month labels, restarted the preview, then repeated the actual switch successfully.
- Original March 1, 2024 single date returned four posts despite all fixtures being saved December 30, 2026. Select all selected four. Text search Reference 29 narrowed to one and cleared prior selection.
- Inclusive February 29–March 1 range returned 32, both endpoints included. Combined Done filter returned 11. Reversed range remained unapplied through native form validation. Clear restored 34 and Unknown post date displayed two.
- Media, Archive and First hashtag groups rendered, as did None. Infinite scrolling reached 34/34 with unknown dates last. Scrolling a pending Load more into view automatically loaded it; an automated click then opened a card occupying its old position, which was closed. No capture action occurred.
- Escape discarded date draft and focused the trigger. Tab from Group by moved to Sort. Native select choice changes were exercised with the browser's select operation; synthesized arrow-key selection did not change the macOS native menu. Manual arrow-key selection and a physical mobile/software-keyboard check remain unverified in this environment; check by tabbing to Group by, opening the native menu, choosing Author with arrows/Enter, then entering/applying a range on an actual phone. Date fields and focus were tested in the emulated mobile viewport.
- PGlite/HTTP regression tests cover normalized authors, all group kinds, grouping before pagination, pinned ordering, group totals, filtered Select all, valid leap-day/inclusive/open-ended bounds, invalid leap days/month days/missing years and API 400 validation.
- PostgreSQL live API smoke verifies migrations, pgvector, session authentication, CSRF, persistence, duplicate owner metadata, bulk import/durable scheduling and concurrent retry deduplication. No download-success claim is made by scheduling tests.

## Checks and Review

Full automated suite: 321 tests across 41 files passed. Typecheck, production build and live PostgreSQL API smoke passed. Docs and format checks passed. The disposable QA server/database/environment are removed after verification. Agent self-review only at this point; human and external PR review are pending. No new migration or acquisition scope.

## PR Review Correction

PR #11 code review identified a retained mount callback in capture polling: enabling grouping after mount still allowed the original callback to take the flat items-read path. Reproduced in a second disposable three-post database by mounting the flat gallery, choosing Author, then changing a completed fixture job to cancelled without running a worker. The next poll changed the heading to Unknown author. Corrected the parent callback to read a stable ref containing the current grouped/date-constrained reload requirement. Also ignore late flat card reads after the library query changes.

Restarted the preview with the correction and repeated the same real polling sequence: Author stayed @author with three posts. Then applied March 1, 2024 in flat mode, changed one fixture's captured date to March 2 and changed job progress; the next poll reloaded the date-constrained list and removed that post (two matching cards). No source requests, worker or production mutation occurred. Full 321-test suite and typecheck passed again; build/docs/format checks repeated before publishing the correction. Code/security re-review of the corrected head is requested separately; human approval remains pending.

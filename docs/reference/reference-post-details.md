# Post Details Pattern

## Information Order

The library detail modal shows the author in its fixed header, with Original post on the right when a source URL exists. Its accessible description identifies the modal purpose without adding floating operational copy. Unknown authors are labelled honestly.

The scrollable body contains a distinct custom title only when it differs from the caption-derived first line, one labelled Description block, a Hashtags section, optional Your notes, Collections and Saved fields, then Media. The source caption and owner metadata are retained unchanged. Auto-derived titles are suppressed visually rather than removed from storage.

Hashtag buttons open matching/similar filter options. Choosing an option closes the detail modal, resets query/collection/status filters, applies the tag/match mode and returns to page one. Long tag labels truncate within their buttons while accessible names retain the complete value.

## Media and Capture Controls

Media is displayed before editable per-file settings. Each file retains its always-visible management menu, whole-image/video presentation, source-file link and a Media settings disclosure for workflow, alt text and color matching.

Capture status, visible file count, completeness, hidden/archived capture management, Instagram helper/recording and local-file upload live in a distinct Capture & uploads disclosure, collapsed initially. Operational explanations stay beside those controls. Expanding the disclosure intentionally reveals content; button rows do not introduce accidental wrapping into the header.

## Components, States and Accessibility

This pattern uses existing Dialog, Button, DropdownMenu, Separator, Field and Alert components and semantic theme tokens. Header/footer remain outside the body scroller. The bounded, keyboard-focusable description has overscroll containment to prevent wheel chaining to the body. Dialog retains focus management and keyboard dismissal, and busy upload/recording states prevent accidental closure.

Loading and media failures remain visible; retry loading does not change post metadata. No description or no hashtags produces a clear empty value. Image/video settings retain existing validation and save behavior. This layout change requires no database migration.

## Review Process

Use the [project design guidance](../../AGENTS.md) for future UI work. The scoped [modal audit](../../about-this-repo/.working/audits/2026-10-12-post-details-design.md) records the user’s brief, critique findings and component pattern. Implementation and automated verification remain pending human review.

## Image Capture Versus Video Recording

Inside Capture & uploads, Image capture and video recording contains three separately labelled flows: Normal image refresh, Browser-assisted images & slides, and Record video playback. Normal refresh reads the public response without running Instagram JavaScript. The helper reads an already rendered page, waits for unresolved video/cover state, navigates slides and downloads images/covers; it does not capture original videos. Recording is a separate user-picked tab workflow. Post type is shown with an explicit unconfirmed slide count rather than guessing completeness from image/video classification.

A user-observed uncropped CDN image may appear only after the browser loads the page. Waiting for DOM content can resolve this in a rendered browser, but waiting on an already downloaded HTML response cannot. Ordinary still/slide capture without per-post helper steps remains a requested browser-rendering integration, not an implemented capability.

## Object Identifiers

Each saved-item card and its detail dialog expose the saved-item UUID as `data-object-id`. Individual archived-media rows expose their asset UUID with the same attribute; color-swatch cards expose the swatch UUID. Post details display a selectable Object ID below the saved/collection metadata so a problem report can identify the exact object regardless of sorting or position. These attributes reuse existing database keys and require no migration.

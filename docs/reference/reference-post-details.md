# Post Details Pattern

## Information Order

The library detail modal starts with the archived media slider at the top of its scrollable body. Images and saved videos share one horizontally scrollable, snap-aligned track; the full image stays contained. Previous/Next buttons, a current/total counter and keyboard Left/Right/Home/End navigation provide alternatives to swiping. Only the active slide is keyboard-accessible, and leaving a video pauses playback. Motion honors system and application reduced-motion preferences.

Below the slider, Open media links to the selected stored file. Format, file size, workflow and alt text appear as read-only values; Edit media reveals labelled fields with explicit Save media and Cancel actions. The management menu retains color matching and recoverable hide/archive/restore actions.

Post details follows the media: author, source link, workflow, a distinct custom title when it differs from the caption-derived first line, Description, Hashtags, optional Your notes and alt text, custom metadata, Collections, Saved and Object ID. Unknown authors and absent metadata are labelled honestly. Edit replaces these read-only post fields with the existing metadata form in place. Cancel discards unsaved edits; Save changes persists through the owner API and refreshes the read view. Source URLs remain immutable item identities; editing preserves captured source originals. Auto-derived titles are suppressed visually rather than removed from storage.

Hashtag buttons open matching/similar filter options. Choosing an option closes the detail modal, resets query/collection/status filters, applies the tag/match mode and returns to page one. Long tag labels truncate within their buttons while accessible names retain the complete value.

## Media and Capture Controls

Gallery cards display a labelled video-camera icon for saved video files or known video/mixed post types, including posts whose video has not yet been saved. Clicking the icon opens Details directly on the first saved video slide; clicking the card preview still starts at the first media file. If a known video post has no saved video, Details shows the available media with a clear notice. Image-only and unknown posts do not receive a video badge. Card titles use up to two lines, with quieter footer actions and shared semantic theme tokens. Search, filters and sort controls wrap on narrow screens; shared input/select surfaces follow the card background and border tokens.
Capture status, visible file count, completeness, hidden/archived capture management, Instagram helper/recording and local-file upload live in a distinct Capture & uploads disclosure, collapsed initially. Operational explanations stay beside those controls. Expanding the disclosure intentionally reveals content; button rows do not introduce accidental wrapping into the header.

## Components, States and Accessibility

This pattern uses existing Dialog, Button, DropdownMenu, Separator, Field and Alert components and semantic theme tokens. The accessible dialog title remains available to assistive technology without adding a visible header above media. The Close footer remains outside the body scroller. The bounded, keyboard-focusable description has overscroll containment to prevent wheel chaining to the body. Dialog retains focus management and keyboard dismissal, and busy upload/recording states prevent accidental closure.

Loading and media failures remain visible; retry loading does not change post metadata. No description or no hashtags produces a clear empty value. Image/video fields use explicit saves, with loading/error feedback and busy states. This layout change requires no database migration.

## Review Process

Use the [project design guidance](../../AGENTS.md) for future UI work. The scoped [modal audit](../../about-this-repo/.working/audits/2026-10-12-post-details-design.md) records the user’s brief, critique findings and component pattern. Implementation and automated verification remain pending human review.

## Image Capture Versus Video Recording

Inside Capture & uploads, Image capture and video recording contains three separately labelled flows: Normal image refresh, Browser-assisted images & slides, and Record video playback. Normal refresh reads the public response without running Instagram JavaScript. The helper reads an already rendered page, waits for unresolved video/cover state, navigates slides and downloads images/covers; it does not capture original videos. Recording is a separate user-picked tab workflow. Post type is shown with an explicit unconfirmed slide count rather than guessing completeness from image/video classification.

A user-observed uncropped CDN image may appear only after the browser loads the page. Waiting for DOM content can resolve this in a rendered browser, but waiting on an already downloaded HTML response cannot. Ordinary still/slide capture without per-post helper steps remains a requested browser-rendering integration, not an implemented capability.

## Object Identifiers

Each saved-item card and its detail dialog expose the saved-item UUID as `data-object-id`. Individual archived-media rows expose their asset UUID with the same attribute; color-swatch cards expose the swatch UUID. Post details display a selectable Object ID below the saved/collection metadata so a problem report can identify the exact object regardless of sorting or position. These attributes reuse existing database keys and require no migration.

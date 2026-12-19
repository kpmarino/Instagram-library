# Post Details Pattern

## Information Order

The fixed header shows a custom title when it differs from the caption-derived first line. Otherwise, it shows the creator handle or Saved post. The Edit button opens the post editor.

The media slider sits beside the scrollable metadata panel starting at a viewport width of 1024 CSS pixels. On smaller screens the metadata follows the media in a single scrollable column. The panel shows the caption, hashtags, and notes when present, followed by Collections and Saved. The Original post link appears in the panel when a source URL exists.

Hashtag buttons open matching/similar filter options. Choosing an option closes the detail modal, resets query/collection/status filters, applies the tag/match mode and returns to page one. Long tag labels truncate within their buttons while accessible names retain the complete value.

## Media and Capture Controls

The gallery and detail viewer place videos first, with capture order preserved within each media type. Previous and next buttons, Left and Right arrow keys while focused on the slider, and horizontal swipes change the active slide. The viewer shows the full image or video and provides a link to open the selected file. Selected-file settings are available under Capture & uploads and require an explicit save.

Capture status, visible file count, completeness, hidden/archived capture management, Instagram helper/recording and local-file upload live in a distinct Capture & uploads disclosure, collapsed initially. Operational explanations stay beside those controls. Expanding the disclosure intentionally reveals content; button rows do not introduce accidental wrapping into the header.

## Components, States and Accessibility

This pattern uses existing Dialog, Button, DropdownMenu, Separator, Field and Alert components and semantic theme tokens. The fixed header stays visible while content scrolls. The dialog manages focus and supports keyboard dismissal. Busy upload or recording states prevent accidental closure.

Loading and media failures remain visible; retry loading does not change post metadata. The slider shows empty and unavailable states. This layout requires no database migration.

## Review Process

Use the [project design guidance](../../AGENTS.md) for future UI work. The scoped [modal audit](../../about-this-repo/.working/audits/2026-10-12-post-details-design.md) records the user’s brief, critique findings and component pattern. Implementation and automated verification remain pending human review.

## Image Capture Versus Video Recording

Inside Capture & uploads, Image capture and video recording contains three separately labelled flows: Normal image refresh, Browser-assisted images & slides, and Record video playback. Normal refresh reads the public response without running Instagram JavaScript. The helper reads an already rendered page, waits for unresolved video/cover state, navigates slides and downloads images/covers; it does not capture original videos. Recording is a separate user-picked tab workflow. Post type is shown with an explicit unconfirmed slide count rather than guessing completeness from image/video classification.

The unattended capture worker can also load a rendered post and traverse its available slides. See [rendered-page acquisition](reference-capture-queue.md#rendered-page-acquisition) for how the worker handles partial captures.

## Object Identifiers

Each saved-item card and its detail dialog expose the saved-item UUID as `data-object-id`. The active media slide exposes the asset UUID with the same attribute, and color-swatch cards expose the swatch UUID. Expand Capture & uploads to find the saved post’s selectable Object ID under Capture status. These attributes reuse existing database keys and require no migration.

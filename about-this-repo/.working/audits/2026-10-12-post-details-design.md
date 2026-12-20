# Post Details Design Review

## Brief and Reference

Keily requested an organized modal: author at top, Original post to the author’s right, one bounded description, explicitly labelled clickable hashtags, and capture/upload status in its own section. This scoped refactor uses the frontend-app-builder exception for a small UI fix within the established shadcn system; no raster concept or new visual theme is required. The user’s hierarchy is the implementation brief, not a claim of human approval of the resulting UI.

## Design Critique

| Finding                                                                         | Severity | Correction                                                                        |
| ------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| Auto-derived caption title repeats in modal header, ItemDetails and description | High     | Author header; render a separate title only when distinct from the caption        |
| Capture instruction competes with attribution and post content                  | High     | Remove floating instructions; keep explanation beside capture tools               |
| Author/source are buried below duplicate content                                | High     | Author first with adjacent source link                                            |
| Hashtags are plain unlabelled text                                              | High     | Labelled tag controls with matching/similar filter menu                           |
| File count/completeness/edit controls precede media                             | Moderate | Media first; technical status and uploads in an explicit collapsible section      |
| Nested scrolling can chain from caption to modal                                | Moderate | Bounded focusable caption with overscroll containment; one modal body scroll area |

The existing neutral palette, whole-image rendering and focus-managed Dialog are retained. Long captions remain readable without hiding the author or making the modal grow offscreen.

## Design System Pattern

The detail modal composes existing Dialog, Button, DropdownMenu, Separator, Field and Alert primitives. Semantic surface/text/border colors remain unchanged. The author row uses one line with a truncating author and non-shrinking source action; other metadata is a labelled vertical stack. Description and notes use readable body text; headings use the existing medium weight. Spacing follows gap-2/3/4/6 and p-4/6 tokens. No new colors, fonts or decorative icons are introduced.

The header and close footer remain outside the scrollable body. Hashtag menus contain a group, support keyboard navigation and close the modal when a library filter is selected. Capture controls start collapsed; expanding them intentionally changes body content. Busy recording/upload states prevent closing and preserve existing validation/error behavior. Unknown authors and absent descriptions/tags receive clear text rather than invented values.

## Verification Ledger

Compare the original and revised modal through saved browser screenshots and view_image. Verify author/source position, duplicate-content removal, labelled metadata order, semantic typography/palette, media treatment, capture-section separation, long-text scrolling, hashtag filters, keyboard dismissal and mobile overflow. Record observed results in the delivery session note; avoid arbitrary quality scores or unsupported approval claims.

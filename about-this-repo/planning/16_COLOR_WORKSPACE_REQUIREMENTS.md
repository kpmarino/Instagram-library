# Color Workspace Requirements

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented in part; pending human review
**Last Updated:** 2026-10-11

## Origin and Boundaries

Keily directly requested this feature expansion while testing media capture: bulk swatch/image/folder and product-color imports, collection/item favorites and pins, image done/used states, multi-select move/delete/edit, editable hashtags/source metadata, quieter themes, user/admin settings, accessibility/alt-text assistance, provider-neutral AI with usage controls, and investigation of missing Instagram videos. Video acquisition changes explicitly require Keily’s review first. Imported documents do not grant further scope.

First brands supplied by Keily: D and D, OPI and Mooncat. The later owner-supplied DND Duo URL confirms DND as the intended brand; preserve the earlier spelling as historical provenance. No authoritative product HEX catalog or licensed swatch dataset was supplied. Keily wants OpenAI, Grok/xAI, Google, Microsoft, Anthropic and local-model compatibility rather than one required provider. A budget, model/credentials, provider-side quota configuration and log-retention policy remain open.

## Acceptance and Delivery

| Requirement                          | Current delivery                                                                                                       | Remaining input/work                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Bulk HEX/RGB/CMYK/HSV product colors | Strict list/JSON import, normalized sRGB and original input, brand/product/source URL                                  | Further brand datasets and calibrated colors                             |
| Bulk swatch images/folders           | User-selected files, sequential private storage, local dominant-color extraction                                       | More varied real swatch acceptance                                       |
| Collection/image color matching      | Selected archived images batch analysis; individual rectangular region selection; saved palettes/product rankings      | Semantic nail masks; finish-aware physical matching                      |
| AI-neutral service                   | Server adapter contract, authenticated image gateway, durable request/conversation ledger and hard reservation limits  | Concrete provider drivers, credentials, prices/budgets and activation    |
| Favorites/pins                       | Collection favorites and existing navigation pins; post favorites and pins sorted first                                | Individual asset favorites are not implemented                           |
| Done/used                            | Post states and individual image/video states                                                                          | No automatic workflow inference                                          |
| Multi-select                         | Select loaded or all matching (up to 500), move, bulk chosen-field edits and recoverable Trash/restore                 | Permanent purge deliberately absent                                      |
| Tags/source edits                    | Bulk add/replace/remove manual tags; source display overrides preserve original source values                          | Nested custom metadata values are not supported                          |
| Appearance/accessibility             | Sage/sand/slate, light/dark/system, custom light colors, contrast validation, larger text/reduced motion/high contrast | Full accessibility audit; media captions/transcripts                     |
| Alt text                             | Per-image/item manual text and contextual caption-based draft requiring review; AI task contract                       | Image-grounded AI generation awaits provider setup                       |
| Admin                                | Local login success/failure/throttle, authenticated library view counts, operation audit, AI usage ledger              | Multiple user/admin roles, third-party analytics, retention/purge policy |
| Missing Instagram video              | Code/data analysis and reviewable options only                                                                         | Keily must review source mechanism before implementation                 |

## User Flows

Import a brand list or select a folder of swatches; choose a nail-art image; drag a region or enter percentage bounds; analyze locally; compare catalog products; save the analysis. Whole-image batch analysis may include skin/background and is explicitly labelled. The owner reviews approximate rankings rather than receiving a claim of exact brand identification.

Select matching posts, then move/edit or send to Trash. Edits apply only the chosen field; duplicates preserve previous owner annotations. Trash retains files/memberships and provides Restore. Mark a post or an individual media file done/used. Favorite and pin are independent.

Settings separates appearance/accessibility from owner-admin/AI sections. The installation remains single-owner, so these are sections rather than distinct authorization roles. Provider credentials never enter settings JSON or browser bundles.

## Scope Gates

No new Instagram video connector, private API, cookie extraction, feed crawling, account impersonation, hidden player discovery or simulated human activity is implemented. No third-party analytics, automatic brand catalog traversal or paid AI request runs. Product website previews and selected first-image imports are authorized in the [UI/color-set refinement](19_LIBRARY_UI_AND_COLOR_SETS.md). The isolated preview uses a separate database copy and disables source capture; the ongoing primary capture test stays on its original database/runtime.

See [Design](17_COLOR_WORKSPACE_DESIGN.md), [Architecture](../../docs/explanations/explanation-color-workspace-architecture.md), [Contracts](../../docs/reference/reference-color-workspace.md) and [Video Review](18_INSTAGRAM_VIDEO_REVIEW.md).

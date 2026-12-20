# Color Workspace Contracts

## Internal Library API

All views/actions require the owner session. Mutations require JSON, exact same Origin and the existing 32 KiB body limit. Responses are no-store. Endpoints do not accept provider secrets.

| Request/action                          | Contract                                                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| GET with filter=all/favorites/done/used | Combines with collection/search/hashtags; pins sort first                                                           |
| GET with select=all                     | Returns selectionIds for the matching snapshot; at most 500                                                         |
| GET view=colors                         | First 5000 brand/name-sorted swatches                                                                               |
| GET view=analyses                       | Latest 100 saved region/whole-image analyses                                                                        |
| GET view=settings                       | Appearance/accessibility and disabled AI policy                                                                     |
| GET view=admin                          | Latest 100 audit/AI records plus aggregate local counts/usage                                                       |
| GET view=trash                          | Latest 500 recoverable items                                                                                        |
| items-bulk                              | input ids (1–500 UUIDs), kind move/trash/restore/edit, optional collectionId or patch                               |
| collection-favorite                     | input id, favorite boolean                                                                                          |
| asset-edit                              | input id, optional altText (2000), workflow new/done/used                                                           |
| swatches-import                         | input rows (1–100), brand/name/color/productUrl/imageItemId/source                                                  |
| swatch-image                            | input SHA-256 hash and filename; returns checksum-identified local item ID                                          |
| color-analysis-save                     | input assetId, bounded percentage region and up to eight hex/share palette entries; server ranks catalog products   |
| settings-save                           | optional validated ownerName, preferences and AI policy; enabled AI rejected until a concrete server adapter exists |
| ai-analyze                              | Authenticated task/prompt/asset input; currently 503, logged denial, zero external calls                            |

Bulk edit patch permits favorite/pinned booleans, workflow, title (500), notes/caption (20000), creator (500), altText (2000), hashtags (8000) plus tagMode add/replace/remove, and scalar custom metadata. metadataMode merge (bulk default) or replace (single editor) controls custom metadata replacement. Source caption/creator overrides remain separate from original columns. Tags normalize case and deduplicate; at most 100 manual tags, 80 characters each. Source-derived tags are removed by editing the displayed caption, not by removing a manual tag.

## Swatches and Image Analysis

List format is Brand | Product | Color | optional URL, plain color lines or strict JSON rows. Up to 100 list colors and 20000 characters. HEX uses three/six channels; RGB uses 0–255; HSV uses hue 0–360 and saturation/value 0–100%; CMYK uses 0–100%. Product links must be HTTP(S). Exact brand/name/normalized-color duplicates are retained once. Original input/source labels are recorded. Catalog matching currently reads at most 5000 imported entries.

Folder/image import accepts user-selected JPEG/PNG/GIF/WebP files, up to 500 files and 10 MiB each. Files process sequentially through the existing authenticated private media endpoint. A shared capture lock can return 409 while a source post is being stored; failed imports are reported and can be retried. Checksum identity deduplicates image items and bytes. An interrupted upload may leave a local item without an asset; no automatic destructive cleanup runs. The imported whole-image dominant color can include background; manual region selection is preferable for multicolor or nail-art images.

Saved analyses record asset, method local-kmeans, percentage region, palette shares, up to three nearest swatches per palette color, and time. Batch analysis reads selected posts' archived images sequentially, skips videos and never starts source capture. Region percentages must fit within the image; palette shares must sum approximately to one. Results depend on the current imported catalog and are approximate rather than a measured polish formulation match.

## Settings and Logs

Preferences: mode light/dark/system, palette sage/sand/slate, optional custom light accent/background/text, largeText, reduceMotion, highContrast. Settings persist for the owner; system mode listens for OS changes. Caption-based alt-text drafts are contextual text requiring review, not image-grounded AI output. Per-asset alt text overrides the post fallback.

AI defaults disabled with zero monthly request/token/cost budgets. Limits, prices and tokens are stored without keys. Costs use integer USD micro-units, token pricing uses micro-USD per token (numerically USD per million tokens). The provider-neutral gateway is tested with injected adapters; real provider drivers/calls are not yet enabled. Monthly windows are UTC calendar months. Failed/uncertain calls retain token/cost reservations. Provider-side account quotas and log-retention policy remain unconfigured.

Local traffic counts authenticated library-list views, not unique visitors or all HTTP bytes. Queue polling is not counted as a library view. Audit events and AI records are private owner data; no Google Tag Manager or third-party tracker is installed. The initial admin panel has no purge/retention controls and no separate admin-role boundary.

## Preview Runtime

Run the UI from `.worktrees/color-workspace` on port 3001 with its isolated preview DATABASE_URL. Live user-initiated capture is enabled there; use the capture worker for queued public previews. Primary port 3000 remains separate. The preview data is a copy taken on 2026-10-11, not synchronized with subsequent primary downloads.

Color sets, many-to-many membership, website import actions and display-name settings extend these contracts; see [Website Color Import](reference-website-color-import.md). Settings now uses an addressable page with section navigation; gallery actions use compact menus.

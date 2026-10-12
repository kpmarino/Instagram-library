# Website Color Import

## Default Import

Import all collections starts a durable job covering discovered same-origin color collections, including the publisher’s All Collections index when linked and pagination, with first listing images as swatches. This replaces the earlier manual-only default. Manual page preview/batch selection remains optional. A separate [catalog worker](../runbooks/runbook-catalog-worker.md) performs source requests and image analysis.

## Contracts

All browser actions require the existing owner session, matching Origin and bounded JSON input.

| Action               | Input / result                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| color-set-save       | name 1–100, brand up to 100, optional HTTPS sourceUrl; creates/updates set by name                                                                |
| site-catalog-preview | HTTPS url up to 2000; one bounded HTML page, up to 100 product candidates, collection links, product-type filters and a same-origin next-page URL |
| site-swatch-image    | HTTPS url up to 2000, product name up to 200; downloads one supported image, checksum-deduplicates private storage and returns itemId/assetId     |
| swatches-import      | Existing color fields plus optional colorSetId/imageUrl; exact product identity is retained once and multiple set memberships are supported       |
| settings-save        | Existing preferences/AI plus ownerName 1–80                                                                                                       |
| GET view=colors      | Color sets and first 5000 swatches with setIds membership arrays                                                                                  |
| GET view=settings    | Owner display name, owner role, preferences and disabled provider policy                                                                          |

## Network and Parsing

Public HTTPS only, no credentials/custom ports or literal IPs. DNS resolves IPv4 and must yield public addresses; the validated address is pinned into the TLS request. Up to two redirects are separately validated. HTML is at most 2 MiB; swatch image downloads at most 10 MiB. Each request has a 20-second deadline and no retry. Native DNS failure/network errors stop the operation. IPv6-only sites are unsupported by this importer.

Product cards use heading/product links and their first image. The parser supports Shopify-style product grids and explicit product-card markers; sites that render products only with JavaScript may return no candidates. No arbitrary script execution, hidden catalog API or linked-product traversal occurs. Manual preview does not follow collection/next-page links; background imports follow the configured scope automatically.

The UI imports 1–25 selected candidates sequentially. Images are stored through private S3-compatible media storage. Approximate color is sampled from the central 50% of the first image, reducing surrounding whitespace for DND dot swatches. A finish or patterned image may need manual region refinement. Unsupported/failed products are reported individually; successful products remain saved. Retry exact rows and bytes deduplicate. Original image references remain provenance, not remote images automatically loaded by the browser.

A single swatch can join multiple sets. Existing brand/name/HEX identity is preserved on duplicate ingestion; memberships are added without clearing prior annotations or memberships. Source collection membership is established by importing that collection page into its named set, not by guessing from product titles or filter names.

## DND Source

Use [DND Duo](https://www.dndgel.com/collections/dnd-duo). Its first product image is the swatch candidate. Named DND collection links prepare separate set/page imports; product-type filters such as Gel Polish Only remain source facets. The default background import follows more pages automatically; optional manual preview uses Prepare next page followed by Preview website page. A preview does not mean the entire brand catalog is loaded.

## Background Import Contracts

- GET view=catalog-imports returns the latest 20 jobs, progress and up to 100 skipped/failed task reasons per job; session digests are omitted.
- catalog-import-start accepts name/brand (1–100), public HTTPS URL (up to 2000) and optional policy. Defaults: allCollections true, imageSource listing, imageIndices [1], overrides []. A duplicate active/paused root import is rejected.
- Policy imageSource is listing/detail; imageIndices contains 1–20 one-based positions, each 1–20. Product overrides (up to 100) contain same-origin productUrl and imageIndices. URL origin/path matches the listing product; variant query parameters can select its detail page.
- catalog-import-control accepts job ID and pause/resume/cancel. Resume explicitly retries failed tasks; completed/cancelled jobs cannot resume.
- site-product-gallery accepts one public detail-page URL and returns up to 20 ordered image references from product gallery markup or Product JSON-LD/OpenGraph fallback. Loading customization thumbnails contacts their public image hosts; they are not requested by the default worker.

Jobs/tasks use queued/running/paused/complete/cancelled and pending/running/complete/skipped/failed states. Task identity includes import, kind, URL and color set, preserving shared-product memberships. The worker spaces source requests by at least two seconds, follows pagination, discovers collection links from the root and its linked All Collections index and caps each run at 20,000 tasks. It reuses existing private media by original image URL. Other source requests retain pinned public DNS, TLS, time, byte and redirect bounds.

Server-side Sharp decoding limits images to 16,777,216 pixels. Images resize to 256-square pixels before a central 128-square region is clustered. All selected images are archived; the first supplies approximate color. Repeated imports preserve owner metadata and prior memberships. Custom image colors may add another product/color row rather than deleting prior rows.

Gallery thumbnails use authenticated GET view=catalog-image through the app. Source URLs retain the same public DNS/TLS pinning, 10 MiB byte limit and supported-image signature checks; browsers do not fetch unvalidated gallery hosts directly. Thumbnail requests are on-demand customization reads, separate from the background worker's sequential queue.

## Separate Swatch Library

Color sets are a separate collection type, outside personal library collections. Website swatches retain their original product URL, brand, color name, source image reference, approximate HEX and source color input. RGB/HSV/CMYK are derived from HEX. Dedicated catalog media never enters personal results or counts, including when favorited or annotated. User photos chosen for matching remain in the personal library.

Swatches support favorite, pin, NEW/USED/DONE, notes, hashtags, alt text, metadata editing, selection, bulk metadata/move/status/favorite/pin and recoverable Trash. Trashed colors are excluded from matching. Color-set groups support rename/brand/source editing, favorite/pin and removal without deleting colors or images. Finish/cancel active catalog work before removing its group.

`color-set-update` edits by ID; `color-set-delete` removes grouping. `swatches-edit` accepts up to 500 IDs, validated metadata patch, optional destination set and reversible `trashed` flag. `swatches-trash-list` lists recoverable swatches. These actions require the owner session, same-origin POST and JSON input as other workspace mutations.

## Swatch Download Pacing

Settings → Media capture stores independent `swatchDelay` preferences: Fixed, Random range or Off. The default remains a fixed two seconds per product website request. Off removes that deliberate delay while retaining sequential requests, local worker polling, host validation and restriction stops. Settings are read for each request; tests can inject pauseMs separately. This setting never disables Instagram object pauses. No schema migration is required.

The import form also offers Use download pacing, checked by default. Its per-import `options.pacingEnabled` flag is stored with the catalog job. Unchecking skips configured delays for that import; the checkbox returns to checked for the next new import. Existing imports without the field retain pacing.

# Capability Inventory

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft
**Last Updated:** 2026-12-19

## Purpose

Track what the local application actually implements. Planned capabilities are explicitly distinguished from schema support.

## System Overview

Single-user TanStack Start personal-library foundation. Code and planning are local; no deployment or upstream provider configuration exists.

## Architecture Summary

Routes -> domain validation -> ingestion service -> Drizzle/PostgreSQL. Private S3 media storage and streaming are implemented. pgvector is enabled without embeddings.

## Capability Catalog

| Capability                                | State             | Evidence                                                          |
| ----------------------------------------- | ----------------- | ----------------------------------------------------------------- |
| SSR library shell                         | Implemented       | `src/routes/index.tsx`                                            |
| Bulk URL paste                            | Implemented       | Bulk parser/service and session tests                             |
| Strict URL capture                        | Implemented       | `src/domain/items/ingestion.ts`                                   |
| Bearer HTTP endpoint                      | Implemented       | `src/routes/api.v1.items.ts`                                      |
| Race-safe duplicate saves                 | Implemented       | Service and persistence tests                                     |
| Manual tags/custom metadata               | Implemented       | `src/db/schema/index.ts`                                          |
| Collections/create/move/bulk filing       | Implemented       | Collection service and regression tests                           |
| Photo grid/hover details/caption hashtags | Implemented       | Browser library and collection tests                              |
| Assets/checksum/archive statuses          | Implemented       | [Media contract](../../docs/reference/reference-media-capture.md) |
| pgvector                                  | Extension enabled | Migration integration test                                        |
| Private browse/edit/substring search      | Implemented       | Browser library and session tests                                 |
| PWA/Shortcut/import/export                | Planned           | Requirements                                                      |
| S3 operations                             | Implemented       | Private owner uploads and streaming                               |
| Public-preview capture queue              | Implemented       | Sequential worker; full carousel/private access unavailable       |
| Owner login/session/logout                | Implemented       | Session migration and HTTP tests                                  |
| Capture token management UI               | Planned           | Environment bearer token only                                     |
| AI/OCR/transcription/embeddings           | Gateway only      | No provider calls                                                 |

## Data Dependencies

PostgreSQL runtime, PGlite/pgvector tests, local Compose image and server environment variables. No external service accounts configured.

## Reusable Patterns

Canonical URL uniqueness, preservation of user metadata, source-independent item model, explicit provenance and server-only credentials.

## What Should Not Be Ported Directly

Historical vendor pricing/API claims, assistant-generated approval assumptions, example GraphQL/RBAC plans and obsolete Next.js/native-app proposals.

## Migration Boundary

Cloud requirements and useful planning are consolidated locally. Chat containers and historical transcripts remain in the app; no automatic sync is configured.

## Open Questions

See [Requirements](02_PRODUCT_REQUIREMENTS.md) for provider/retention decisions.

## Media Delivery Boundary

Owner-supplied media upload, sequential S3 writes, ordered image/video viewing and a shared PostgreSQL capture lock are implemented. Unattended public-preview retrieval is implemented in the [queue contract](../../docs/reference/reference-capture-queue.md). Official API setup and Saved-collection sync remain unimplemented. See [Acquisition Options](14_INSTAGRAM_ACQUISITION_OPTIONS.md).

Collection menus, pinned groups, numbered pagination with ellipses and optional infinite scrolling are implemented. See [Library Controls](15_CAPTURE_QUEUE_AND_LIBRARY_CONTROLS.md).

## Color Workspace Expansion

Bulk color/image/folder imports, local rectangular-region analysis, saved color/product rankings, post/collection favorites, post/asset workflow states, recoverable bulk Trash, multi-select operations, source-display overrides, manual hashtags, theme/accessibility settings and local owner audit are implemented in the separate color-workspace preview. The AI gateway/ledger is tested with adapters, but concrete provider drivers, paid calls, provider-side limits and image-grounded alt-text generation remain unconfigured. Brand datasets, budgets and retention decisions require owner input. User-initiated tab recording is implemented; element-stream capture remains experimental, as detailed below. See [requirements](16_COLOR_WORKSPACE_REQUIREMENTS.md).

## Compact UI and Product Website Imports

Implemented for review: pin/heart/status/overflow card controls, hashtags on cards, search/filter/selection hierarchy, addressable settings sections, owner display name and administration tables; explicit color sets with multiple product memberships; public-page preview and selected first-image product imports. DND is identified from the owner-supplied DND Duo URL. Automatic discovered-collection/pagination traversal is implemented by the subsequent catalog queue. Calibrated manufacturer color data and proof of complete publisher coverage remain unimplemented.

The default catalog queue imports all discovered same-origin color collections and their pages, with first listing images; optional detail-gallery/global/per-product image positions are supported. See [automatic import scope](20_AUTOMATIC_CATALOG_IMPORTS.md).

Separate swatch collections support metadata, product website links, favorites/pins/status, selection, bulk move/status/favorite and reversible Trash. Dedicated reference images are excluded from the personal library. Public capture maps verified creator/caption/title/content type with source provenance; hashtags support exact and substring-similar filtering. User-initiated carousel CDN capture, single-use browser pairing and reviewed tab recording are implemented; blob/manifest extraction remains unimplemented. See [capture delivery](23_BROWSER_CAPTURE_AND_RECORDING.md).

Capture management supports active, hidden and archived database states, owner inspection/restoration and automatic superseding of older source previews when full CDN images exist. Stored media and metadata are retained. See [capture visibility](../../docs/reference/reference-database.md#capture-visibility).

The collection capture pause is configurable in Settings → Media capture and the queue control, with 10/20/30-minute presets and custom whole-minute values from 10 through 1,440. It persists for future jobs; existing job schedules are preserved.

Individual and selected-item public-preview refresh are implemented through the existing queue, including already complete posts. Infinite scrolling is the initial browsing mode; numbered pages remain selectable.

Library sorting supports author/title A–Z and Z–A, saved newest/oldest, and updated newest/oldest. Sorting is server-side before pagination with pins first. Updated times include metadata, capture asset and membership changes from migration 0017 onward.

Full-image refresh now uses a manual browser-helper flow for individual or selected posts, with fresh no-cache CDN requests, completed-carousel checks, known crop rejection and forced rewriting of identical stored files. The public-preview queue is separately labelled and is not full refresh.

Direct static refresh was restored after the helper-only regression: Refresh capture queues images and video covers without an extension and forces existing byte-identical objects to be rewritten. A separately named optional helper action handles carousel slides absent from public HTML.

Object capture spacing defaults to fixed 30 seconds and supports a custom fixed duration or random range. Independent swatch website pacing supports Fixed, Random and Off in Settings → Media capture. Timers are persisted for object capture; collection cooldowns remain separate.

Capture results are separated into a compact current log and a collapsed recent activity history. Post captions use bounded, keyboard-focusable scroll blocks with scroll containment, including inside the media dialog.

Capture activity history is available under Settings → Activity log; the library queue retains current-run progress and a link to that page.

## Queue Recovery and Manual Control

[Requirements Q-01 through Q-10](24_CAPTURE_QUEUE_RECOVERY_AND_MANUAL_CONTROL.md) are implemented, fixture-tested and activated in the local preview after Keily explicitly approved activation; human feature/design review remains pending. They provide compact counts, direct cancellation, ordinary issue skip/continue, durable reports and selected retries, video recovery/type filtering and one-time Resume now / Skip wait controls. Source/local failures have distinct typed categories. Helper 0.1.4 checks delayed covers every 20 seconds for a bounded playback interval. At the October 14 activation, the preserved 106-object run remained paused at four processed objects; activation did not resume or cancel it.

The October 13 captureStream probe generated a Chrome recording Blob; exported playback/attachment and integration remain unverified. Existing tab recording is retained. Neither that probe nor browser-assisted sample image refresh adds browser rendering to the normal worker.

## Image Rendition Recovery — October 16

Implemented in the queue-recovery worktree for review: image identity matching across preloads, images and exact-post embedded JSON; per-slide carousel rendition selection; rejection of all explicit crop/size transforms; and a read-only local failed-image retry preview with explicit enqueue mode. Existing Run report selected retries remain available. Normal capture still reads initial HTML and does not execute page JavaScript. Full acquisition and installed-helper acceptance remain separate verification steps. See [queue and retry contracts](../../docs/reference/reference-capture-queue.md#image-discovery-and-renditions).

## Report Controls and Global Features — October 16

Implemented for review: page-scrolling full-width capture reports with sticky controls, type filters and Select all; environment-aware loopback development login bypass with mandatory production authentication and full-login test override; and server-enforced global feature/capability controls in Administration. Migration 0023 adds feature overrides without changing user content. The installation remains single-owner; separate admin/member accounts and per-person authorization are not implemented. See [feature setup](../../docs/how-to/how-to-control-development-features.md) and [browser behavior](../../docs/reference/reference-browser-library.md#capture-report-browsing).

## Retained Image Reuse and Deleted Sources — October 16

Implemented in the queue-recovery worktree: all worker attempts validate existing uncropped image provenance and stored bytes before source retrieval, with no date cutoff even for forced retries. Incomplete carousels and actual-video recovery remain distinct. Reported deleted/unavailable post pages are ignored as skipped, without actionable retry issues. Queue pause, pacing, owner metadata and historical reports are preserved. See the [queue contract](../../docs/reference/reference-capture-queue.md#retained-images-and-deleted-posts). Local automated verification does not constitute human approval.

## Rendered Queue Source Correction — October 16

The owner directly required reading the rendered page as the worker's intended source. Implemented in queue-recovery: isolated sandboxed Chrome rendering, bounded post-media readiness, unchanged signed-link downloads, retained-image reuse first, restricted navigation, and existing deleted/source/local-failure queue policies. The worker does not import account state or manually call private APIs. This supersedes the initial-HTML-only limitation in the earlier image-recovery entry. Live verification against a previously failed post found five uncropped links and downloaded a 1440 × 1545 image unchanged. Whole-post/video completeness and manual carousel interaction remain separate. See [rendered acquisition](../../docs/reference/reference-capture-queue.md#rendered-page-acquisition).

## Automatic Carousel Traversal — October 16

Directly requested and implemented in queue-recovery: the spawned worker browser rewinds and clicks through one selected post, records active slides in order, resolves lazy full-image references and confirms the end with known-count checks. Completed image-only walks clear stale carousel issues; stalls preserve partial results and video covers remain distinct from actual video. The owner's subsequent pacing request sets a random 6–10-second pause after every navigation click and a one-second minimum for other explicit worker waits. Traversal has an eight-minute bound inside a ten-minute operation deadline. Existing HTTP 429/source restriction pauses are preserved. See [navigation and timing](../../docs/reference/reference-capture-queue.md#automatic-carousel-navigation-and-pacing). Human code review remains pending.

## Larger Bulk Link Imports — December 18

Implemented locally for review: Bulk add accepts up to 10,000 entries / 2,000,000 characters and queues sequential requests of at most 100 valid links, with smaller blocks for long URLs. Progress, combined original-line reports, bounded result pages and in-dialog resume from the interrupted block are implemented. The existing per-request API limits and duplicate preservation remain in force. This is an open-dialog import queue; durable background media capture remains a separate feature. See the [bulk contract](../../docs/reference/reference-browser-library.md#bulk-capture). Human review remains pending.

## Activity Reconciliation and Food Capture — December 18

Implemented locally for review at the owner's request: historical issues are reconciled against later completion/media evidence without rewriting original outcomes, and resolved issues are excluded from retry. Rendered acquisition recognizes plural Reel URLs, bounded two-stage playback controls and split recipe captions. Food was found to have 196 unattempted posts and was queued with existing pacing. Covers remain distinct from video recordings. See the [queue contract](../../docs/reference/reference-capture-queue.md#current-attention-versus-historical-issues). Human review remains pending.

## Automatic Playback Recording — December 19

Implemented locally at the owner's explicit request for automation: queued video slides can be replayed from the beginning, recorded through the selected media element and stored automatically with recorded-playback provenance. Existing covers no longer suppress a missing-video attempt. Awaited carousel visits, source/access checks, byte/time limits and explicit fallback issues preserve partial results. The manual tab recorder remains available. This supersedes earlier manual-only video statements for the worker; see the [queue contract](../../docs/reference/reference-capture-queue.md#automatic-playback-recording) and [scope decision](23_BROWSER_CAPTURE_AND_RECORDING.md#december-19-automatic-playback-recording-request). Human review remains pending.

## December 1 Video File Downloads

Implemented in the isolated video-downloads worktree in response to Keily's direct request: a local batch command downloads exact-post published CDN video files for video/mixed items without active saved videos, validates playable tracks and stored checksums, and preserves owner metadata. This does not change the ordinary image worker. Live results and review state are recorded separately. See [video downloads](../../docs/reference/reference-video-downloads.md).

## Gallery and Post Details

Implemented video-first media sliders in gallery cards and post details, with explicit post editing and selected-file settings. The gallery displays up to five columns on wide screens. Unknown library URLs show a missing-page screen with a return link. See the [post details reference](../../docs/reference/reference-post-details.md).

## Planned Collection Settings, Typed Metadata and Palettes — December 20

[The new requirements brief](25_COLLECTION_SETTINGS_METADATA_AND_PALETTES.md) records collection settings and resource associations, scoped metadata definitions/defaults, metadata filters, improved bulk editing, palette purpose, post palettes and image/video color extraction with optional advanced AI. These extensions are planned. Existing raw JSON bulk editing and deterministic image-region extraction are foundations; they do not establish the new typed/scoped or video/AI capabilities.

## Collection Settings and Metadata Definitions — December 22

Implemented locally for review in the collection-settings worktree: collection type labels/hashtags and palette associations; global/collection typed definitions and default inheritance; compatible-impact confirmation and incompatible-value blocking; typed validation for existing bulk JSON edits and membership moves. Migration 0027 is additive and verified in an isolated PostgreSQL QA database; the primary database is unchanged. Automatic collection hashtag groups, typed post/filter UI, new bulk Set/Clear controls and subsequent palette/analysis work remain planned. See [the settings contract](../../docs/reference/reference-browser-library.md#collection-and-global-metadata-settings) and [backlog progress](25_COLLECTION_SETTINGS_METADATA_AND_PALETTES.md#delivery-progress--collection-settings-foundation).

## Global Collection Types and Compact Metadata UI — December 22

Implemented locally for review: global collection-type creation/rename and type-owned metadata; multiple type assignments with conflict and value-impact safeguards; separate General/Metadata pages; single-line property rows with inline editing and Add; compact defaults and distinct helper/placeholder styling. Migration 0028 preserves prior labels/assignments and captured data. A read-only inspection and separate QA copy of 196 Food / 106 Nails posts informed verification. Primary runtime/database migration and human review remain pending.

## Bulk Import Media Scheduling — December 29

At the owner’s explicit correction, bulk imports now schedule eligible Instagram images and video capture through the existing durable queue as links are saved. Saving, initial filing and scheduling are atomic per link. Results distinguish queued/pending, disabled capture and prior-history review; active snapshots, owner metadata, existing stops and pacing are preserved. This supersedes the record-only bulk-import behavior described in earlier entries. Signed-in built-in-browser access is still separate from the isolated worker. See the [bulk contract](../../docs/reference/reference-browser-library.md#bulk-capture). PR and human review state are recorded separately.

## Dedicated Signed-In Capture — December 30

At the owner’s explicit request, an app-owned local Instagram profile can now be enabled for the same bulk and queue pipeline. Settings provides Open/Finish sign-in, truthful profile state and signed-out/saved mode controls. Both file and rendered recording paths use the shared profile factory while preserving source restrictions, pacing, storage limits and metadata. Setup is local-only and does not import built-in/personal browser state. See [setup](../../docs/how-to/how-to-use-signed-in-capture.md). Fixture/browser verification is separate from live account eligibility and human review.

## Combined Collection Picker — December 30

At the owner’s request, the bulk import and shared Create/Move dialogs now compose one shadcn Base UI combobox for search, scrolling and new names. Blur/Enter/Create saves and selects a new collection; exact case-insensitive matches reuse it. Import and Move await the same pending save, preventing stale or Unfiled placement. Implemented in the bulk-collection worktree for review; no schema/API change or primary database QA mutation. See [the library contract](../../docs/reference/reference-browser-library.md) and [verification](../.working/audits/2026-12-30-bulk-collection/README.md).

## Collection Grouping and Post Date Search — December 30

Implemented in the isolated library-grouping worktree at the owner's request: Group by immediately before Sort creates Author, original Post month and existing-filter sections; search supports one original Instagram publication date or an inclusive range. The owner explicitly chose original post date. Missing/invalid dates remain unknown and are never replaced with save dates. Counts, paging and Select all share server predicates; no memberships, source metadata, schema or capture behavior change. See [the contract](../../docs/reference/reference-browser-library.md#grouping-and-original-post-date-search) and [verification](../.working/audits/2026-12-30-library-grouping/README.md). Human review remains pending.

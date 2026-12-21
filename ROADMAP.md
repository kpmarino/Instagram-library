# Roadmap

## Complete

TanStack Start foundation, source-independent schema, pgvector migration and authenticated duplicate-safe ingestion at `e045ece`.

## Current

Real PostgreSQL/API verification, CI, private owner sessions and the shadcn/ui save/browse/edit workflow are implemented for review. Archived media viewing, video-first sliders, and explicit post editing are implemented. The [video download command](docs/reference/reference-video-downloads.md) can recover published files for eligible saved posts.

## Next

Physical-device acceptance and production authentication/runtime hardening. Private S3 media, public-preview capture queues, collection menus and numbered/infinite browsing are implemented for review. Follow with PWA/Shortcut/import and portable export/restore; complete carousel acquisition remains unresolved.

## Color Workspace

Bulk color/image/folder import, manual region selection, saved local color matches, favorite/pin/workflow controls, bulk edits and recoverable Trash, appearance/accessibility settings and owner audit views are implemented for review. The AI gateway and accounting contract are implemented; concrete provider drivers, real brand catalogs, credentials/budgets, provider-side quotas and image-grounded alt text remain pending. See [Color Workspace Requirements](about-this-repo/planning/16_COLOR_WORKSPACE_REQUIREMENTS.md).

## Later

Optional AI enrichment, OCR/transcription and semantic search. Providers, budgets and release dates remain undecided.

See [Implementation Plan](about-this-repo/planning/08_IMPLEMENTATION_PLAN.md) for acceptance gates and [Capability Inventory](about-this-repo/planning/12_CAPABILITY_INVENTORY.md) for current state.

## Collection Settings, Metadata and Palettes Backlog

Planned: collection/global settings with clear inheritance, collection hashtags in filters, typed custom metadata, richer search and bulk edits, palette purpose and associations, per-post palettes, and image/video color analysis with optional advanced AI. See [the draft requirements and open decisions](about-this-repo/planning/25_COLLECTION_SETTINGS_METADATA_AND_PALETTES.md). Further additions are expected; implementation has not started.

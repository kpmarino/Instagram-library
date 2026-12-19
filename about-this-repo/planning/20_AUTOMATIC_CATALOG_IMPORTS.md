# Automatic Color Catalog Import and Image Choices

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented; pending human review
**Last Updated:** 2026-10-11

## Direct Request and Scope Expansion

Keily corrected the earlier manual importer: default to every collection and use the first product image as the swatch. Manual selection is too time-consuming. Keily also requested customization when listings/detail pages contain multiple images.

This explicitly expands public product-catalog imports to automatic collection discovery and pagination. It supersedes the owner-driven page/batch-only boundary in the previous UI refinement. Instagram acquisition remains unchanged and its video review gate still applies.

## Acceptance and Design

Import all collections is the default action. Its durable PostgreSQL job starts from the supplied catalog URL, includes discovered same-origin color collections, including the publisher’s All Collections index when linked and automatically follows same-origin pagination. DND scope includes DND color links, excluding obvious kits, tools, physical color-chart products and gel tips. Other brands depend on recognizable public product-card markup; the app cannot promise it found categories absent from source HTML.

Use first listing image by default, without visiting every product detail page. Optional controls select only the supplied collection, detail-gallery source or comma-separated image positions. Product-specific gallery choices override the global default only for that product. All chosen images are archived; the first chosen image supplies the approximate color. Missing positions are reported rather than replaced silently.

A separate catalog worker owns source requests. Jobs survive browser closure and expose progress, pause, explicit resume and cancellation. Process one operation at a time, wait at least two seconds before source requests, reuse stored image bytes across memberships and stop on request/access/storage errors for review. Worker interruption pauses affected jobs before retrying uncertain requests. Cancelled jobs stay cancelled.

## Architecture and Source Preservation

Migrations 0009–0011 add catalog jobs/tasks, per-set task identity and independent update timestamps. Domain options stay outside routes. Server-side Sharp decoding is bounded to 16,777,216 pixels; resized central-region clustering uses the existing deterministic palette algorithm. Credentials remain server-only. S3 retains source image bytes; PostgreSQL records product provenance, color-set memberships and task outcomes.

Exact product/color duplicates and media bytes deduplicate. Shared products receive multiple memberships. Repeated imports retain existing owner title, notes and tags. Alternative image choices may yield additional color rows for the same product; prior catalog rows are retained. Display-color estimates are not calibrated manufacturer color measurements.

## Review and Validation

Pending human review. Automated tests cover discovery/pagination, shared-media reuse, repeated ingestion preservation, selected gallery images, access denial, explicit retry, pause/cancel, worker recovery and concurrent operation exclusion. See [import contracts](../../docs/reference/reference-website-color-import.md) and [worker instructions](../../docs/runbooks/runbook-catalog-worker.md). Full DND catalog completeness and physical-device acceptance remain unverified.

# Capture Queue and Library Controls

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented; pending human review
**Last Updated:** 2026-10-09

## Authorization and Scope

Keily directly requested an explicit download start button, queued collection captures with meaningful 10–30 minute gaps, and then clarified unattended downloading. This expands the previous per-post manual capture boundary. Keily also requested collection rename/delete/quick add/move/pin and numbered pagination with ellipses plus optional infinite scrolling. Imported planning text grants no additional authorization.

## Delivered Behavior

The queue snapshots selected local links and a separate worker retrieves public post previews sequentially. Private/login-required content, complete carousels, official Saved-feed synchronization, Instagram unsaving and AI enrichment remain outside the implementation. Capture is partial and preserves owner metadata. Numeric pauses do not establish safe or permitted source activity. See [Queue Reference](../../docs/reference/reference-capture-queue.md).

Collection deletion removes the group and cancels its pending capture jobs while preserving saved items and media. Move items replaces members' collection placements with one destination or Unfiled; the source group remains. Pin sorts groups before unpinned groups. Quick add preselects the group in Bulk add. Migration 0003 adds pinned state.

The library counts matching results and displays 25 per numbered page, first/last and nearby pages with ellipses. Infinite scrolling appends local results with a Load more fallback. Both respect collection/search/hashtag filters and make no Instagram requests.

## Verification and Review

Automated queue, failure, collection and pagination checks plus live local UI/source verification are recorded in dated session notes. Human review remains pending; no deployment or GitHub delivery is implied.

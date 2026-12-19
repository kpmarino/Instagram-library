# Personal Archive Capture Constraints

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft
**Last Updated:** 2026-10-09

## Origin and Review State

Keily directly requested a personal archive that treats a post containing several images or videos as one capture, avoids mass collection and unusual upstream activity, and includes a prompt for an external browser assistant to copy links. These are user requirements. The original scheduling constraints below were proposed pending review. Keily subsequently explicitly requested unattended downloads, expanding the manual-per-post boundary as recorded in [Queue and Library Controls](15_CAPTURE_QUEUE_AND_LIBRARY_CONTROLS.md). Logged-in scraping is not implemented. Keily subsequently requested media capture; the supplied-file storage/viewer phase and research are documented in [Acquisition Options](14_INSTAGRAM_ACQUISITION_OPTIONS.md).

## Current Behavior

The Media action can attach owner-supplied files to an existing post and view them through private S3-compatible storage; see the [media contract](../../docs/reference/reference-media-capture.md). Bulk paste validates and saves supplied URLs to PostgreSQL. Importing links does not start retrieval. A separate Start capture action now queues public previews; see the [queue contract](../../docs/reference/reference-capture-queue.md). See the [browser contract](../../docs/reference/reference-browser-library.md) and [capability inventory](12_CAPABILITY_INVENTORY.md).

## Capture Unit

One selected post corresponds to one SavedItem and one logical capture operation. Its carousel images and videos remain grouped under that item, with original order and distinct asset identities. Multiple assets must not become separate saved posts. Repeated ingestion must preserve owner metadata.

A logical capture is not a promise of one HTTP request: post information and individual image/video files may need separate requests. Implementations must expose the overall operation clearly and report which assets succeeded. Do not mark a post fully archived unless all known expected assets have been verified; otherwise retain an explicit partial, unavailable or failed state.

## Proposed Retrieval Boundary

- Original proposal: require an explicit user action for each selected post. The later unattended request instead authorizes an explicitly queued snapshot of local links. Bulk URL import must not automatically drain a media-fetch queue.
- Allow at most one upstream post capture at a time across the archive, with sequential asset retrieval rather than parallel fan-out. Multiple tabs or workers must share this limit.
- Do not crawl profiles, feeds, saved collections or related posts; do not prefetch unselected posts or poll Instagram in the background.
- Prefer user-supplied files or a supported, authorized source mechanism. Verify its permissions and current terms before designing retrieval.
- Do not extract Instagram session cookies or credentials, use private APIs, spoof devices, rotate accounts/proxies or disguise automation as human activity.
- Halt upstream work on access denial, rate limits, challenges, account warnings or unexpected login requirements. Respect Retry-After; do not automatically retry, switch identities or bypass the restriction. Resuming requires user review of the cause.
- Define explicit limits for asset count, bytes and operation duration before retrieval ships. No numeric rate is currently known to be safe, and serialization does not establish permission or prevent account restrictions.

## Acceptance Gates for Future Implementation

Verify that a mixed image/video carousel produces one item with ordered assets; partial failure retains successful assets with an accurate status; duplicate capture preserves owner metadata; simultaneous jobs cannot exceed the shared concurrency limit; bulk paste causes zero upstream calls; and restriction responses stop queued work without automatic retries. The current queue tests cover serialization, restriction stops, partial file retention and metadata preservation; complete carousel capture remains unavailable. Schema changes must include migrations and aligned architecture documentation.

## Browser Link Collection

Use the [browser assistant prompt](../../docs/how-to/how-to-copy-visible-links-with-ai.md) only for an explicitly selected, already visible set of links. Manual Copy Link followed by AI formatting of supplied text offers a stronger boundary: the AI needs no Instagram access. Neither a prompt nor a personal-use purpose guarantees that automated collection is permitted or that an account will not be restricted.

## Source and Open Decisions

Meta's [2021 explanation of scraping](https://about.fb.com/news/2021/05/scraping-by-the-numbers/) defines it as automated collection from a website or app and distinguishes authorized from unauthorized collection. This is explanatory context, not current permission for a particular extension. The [Instagram terms page](https://help.instagram.com/581066165581870) did not provide readable terms in this verification; check current terms and the chosen tool before future source integration.

The retrieval mechanism, its permissions, resource limits and media-completeness detection remain undecided. See [media storage](ADR-003-media-storage.md). No provider access, deployment or account automation was added by this documentation change.

# Retained Images and Deleted Post Handling

## Request and Findings

The owner started a report retry and requested date-independent checks of previously retrieved uncropped images, plus ignore-and-continue behavior for deleted source posts. The existing worker downloaded the page before consulting retained assets. A read-only check of the manually paused active retry found two processed missing-media failures: one had a retained full image and one had none. The retained file passed the new byte-length, SHA-256 and image-dimension checks against actual local S3 storage. Neither had recorded missing carousel slides. This confirms a false missing-image failure for the first post; it does not prove the second post exposes acceptable original media in an initial HTTP response.

The app and worker working directories both resolve to this queue-recovery worktree. The previous rendition-discovery commit predates the running worker's database connection; the repeated message is therefore not evidence that the worktree was never updated. The normal worker still reads supplied initial HTML without browser rendering.

## Implementation

Before source retrieval, every worker attempt validates active source-image provenance and locally stored bytes with no capture-date or CDN-expiry cutoff. A sufficient valid set is reused even for a forced retry, without a source request, storage rewrite or owner-metadata mutation. Invalid/missing assets require acquisition; local storage outages still block. Known incomplete carousels retain recovery, completed browser carousels require their recorded images, and covers do not count as actual video. If a partial carousel has retained images but the new page exposes none, its issue describes retained images and missing slides.

Post-page HTTP 404/410 and visible unavailable/deleted pages without valid post identity finish as skipped with a null issue. They do not require attention or appear in retry reports. CDN 404s remain source failures. Login, restriction and local failure behavior remains distinct. No schema change or content deletion is involved. Old reports remain historical and processed entries are not silently requeued.

## Verification and Review

198 tests pass across 24 files. Typecheck, production build, documentation checks, formatting and whitespace checks pass. Regressions cover forced report retries with old/expired references, invalid/disabled/cropped/preview/missing files, storage outages, partial and completed carousels, actual-video recovery, deleted-page messages, HTTP statuses and continuation. Live verification reads stored assets only; no new Instagram capture or owner-content write is used as a smoke test.

The existing manually paused retry and historical reports are preserved. The capture worker is restarted on the tested source; pause state and processed outcomes are checked afterward. This is local delivery in the existing isolated worktree, pending human review. No GitHub operation is requested.

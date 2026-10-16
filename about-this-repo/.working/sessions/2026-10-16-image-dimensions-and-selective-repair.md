# Image Dimensions and Selective Capture Repair

## Request and Evidence

The owner requested stored image size and refreshing only incomplete objects, identifying `9f7583c8-406d-4a35-abaf-3581df411f8b` as showing the wrong image. Database inspection found one legacy original-role JPEG from an Open Graph capture with an explicit crop transform in its source URL. Later runs recorded missing uncropped images. The object remains partial. No new Instagram navigation was needed to establish these facts.

## Implementation

Migration 0024 stores nullable positive pixel width/height pairs beside existing byte size. Automatic capture, manual upload and swatch ingestion measure image bytes on write. Duplicate captures update dimension metadata. The media API exposes these fields. A local audit verifies active Instagram image byte sizes, hashes and decodable dimensions, optionally backfills measured dimensions, and classifies source-image provenance and carousel/video completeness without source requests. Storage outages abort rather than become repair selections. Owner-hidden items and known deleted-source records are excluded. Video-recording-only gaps are reported for manual recovery.

The audit can queue only refreshable candidates not already pending, preserving existing jobs, files, owner metadata, pause and pacing. The worker also considers known incomplete walks and expected slide counts before retained-image reuse. Successful traversal can repeat a file without forcing a refresh. No arbitrary minimum pixel size is used and dimensions alone cannot verify visual source identity.

## Verification and Delivery

224 tests across 27 files, typecheck, production build, documentation checks, formatting and Git whitespace checks pass. Migration 0024 applied successfully to local PostgreSQL. The local audit scanned 106 Instagram objects and 152 active images and backfilled all 152 measured dimension pairs. It identified 89 image repair candidates and two recording-only gaps, with no candidates already pending. The example object is included because it retains only a cropped preview. The queue was observed unpaused, so activation and selection preserve that current state rather than pausing or resuming it. Delivery remains local, pending human review. No run is resumed or cancelled.

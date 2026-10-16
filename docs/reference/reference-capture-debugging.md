# Capture Debugging

## Location and Access

Open Settings → Administration → Capture debugging. Owner authentication protects this local log through the existing administration endpoint. Refresh log reads local records only; it never retries a source request or resumes a queue.

The latest 50 normal capture attempts appear newest first. Expand an attempt for its job/item identifiers, result, elapsed timeline and source file/function references. A paused queue displays its existing stop reason even if no detailed trace was recorded. Historical checks cannot be reconstructed.

## Recorded Steps

The public connector records requests and HTTP responses, redirects, byte counts, post identity, checked image/navigation selectors, presence of Open Graph media, rejected/accepted image URLs, post-bound image groups, preload/JSON/image candidate origins and largest acceptable rendition selection and final selection count. The worker records refresh intent, downloaded file count, decoded image dimensions when available, archive deduplication, storage failures and the final outcome. These records distinguish initial HTML inspection from rendered browser navigation: the normal connector does not execute page JavaScript.

Source references identify functions in `src/services/media/public-instagram.server.ts`, `src/services/media/instagram-images.ts` and `src/services/media/capture-worker.server.ts`. They identify implementation locations, not a historical checkout snapshot. Trace format version 1 identifies the log structure, not a Git revision. Browser-helper and recording sessions are not covered by this worker trace.

## Storage and Boundaries

Structured versioned JSON is stored as `capture_debug` events in the existing PostgreSQL `audit_events.detail` field. The worker writes after the media transaction finishes or rolls back, so a capture error does not roll back its diagnostic record. This adds no schema migration. Restriction/local failures pause capture; ordinary image issues are skipped with durable reports. Logging introduces no retry behavior.

Each trace contains at most 100 events and preserves its final worker outcome when truncated. The admin view limits retrieval to 50 attempts; stored audit history is retained until an explicit retention policy is implemented. Abrupt process termination before the final write can lose an in-progress trace. A logging database failure emits a generic worker-console message.

URLs retain host/path only. Signed query strings, credentials and fragments are omitted. The non-authentication `stp` image transformation value is recorded separately (up to 120 characters) so crop and size rejection can be reviewed. Raw HTML, authentication headers, cookies, signed CDN query parameters and arbitrary exception messages/stacks are not recorded. Known connector stop reasons and generic storage/network errors remain visible. Local account access still exposes post paths and item/job identifiers; treat exported or shared log information as private archive data.

## Image Retry Tool

Use the read-only `npm run capture:retry-images -- --job <run-uuid>` preview to list unresolved missing-image failures from a completed/cancelled run. Add `--apply` only to enqueue that selection. The tool does not resume capture or fetch source pages. See [retry behavior](reference-capture-queue.md#retry-missing-images) for selection rules and the existing Run report UI.

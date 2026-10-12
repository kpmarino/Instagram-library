# Restore Direct Static Capture Refresh

## Regression and Correction

Kevin identified that ordinary Refresh capture no longer initiated static image capture after it was redirected into the browser helper. Restored Refresh capture for individual/selected posts and post-details static refresh to the direct capture queue. Browser-assisted full carousel capture is a separately labelled optional action. Video recording remains separate.

Migration 0018 persists forced refresh on jobs. Refresh includes complete posts and rewrites existing downloaded bytes under the same object key without requiring extension installation. Pending duplicate jobs are upgraded to forced mode; cooldowns, source restriction stops, asset metadata and explicit owner visibility are preserved. Public HTML may expose incomplete carousel media; no guarantee of all slides or publisher originals is made.

## Verification

108 tests, type checking and production build passed. New regression test queues a complete Reel, rewrites its identical static cover and preserves owner title/notes and asset workflow/alt text. Browser verification of the named Swaggy post showed Static capture refresh queued for 1 post without a helper dialog. Live database verification then confirmed that forced job completed and the queue remained unpaused. Applied migration to the isolated preview database and restarted its app/worker. Documentation, formatting and documentation-hub checks passed.

## Review State

Implemented; pending human review. Local worktree commit only.

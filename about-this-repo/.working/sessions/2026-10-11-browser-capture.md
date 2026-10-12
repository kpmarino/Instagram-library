# Browser Capture and Local Recording Verification

## Delivery

Direct user acceptance expanded scope to manually initiated recording and a bounded current-post carousel helper with `_9zm2` fallback. The isolated-preview source-capture block was removed and a one-item queue scope added. Migration 0014 adds ten-minute, single-use, item-scoped hashed pairing tokens; owner cookies and media-read authorization remain private. The helper is packaged locally for user installation, not installed by the agent. Human code review remains pending.

## Actual Verification

- Public preview on port 3001 accepted a single LECHAT post job. The worker reported captured and the database showed completed. The test script initially checked the wrong spelling complete rather than completed; a direct status read confirmed completion. No collection jobs were added, and the primary queue had no active/pending work.
- Paired image upload returned 200, duplicate detection retained the existing cover and token replay returned 401. The selected clean CDN cover was byte-identical on private streaming readback. Its visible source JPEG has no play overlay.
- Read-only inspection and semantic Next clicks on the already-open DAHLIA post found three carousel slides and `_9zm2`. A real container-depth mismatch was corrected before packaging. The three largest rendered CDN refs downloaded sequentially at 2471×3091 (493,718 bytes), 2547×3186 (374,382 bytes) and 2122×2652 (303,326 bytes). All three uploads/readbacks matched SHA-256, with source-image role and ordered original URLs; earlier previews remained stored. This verifies source selection and paired transport; installed-extension execution still needs the user's Chrome/Edge test.
- The recording component was tested with an explicitly generated canvas stream, without real screen/tab/microphone/camera permission. Start/stop produced a playable 480×270 preview; confirmation enabled attachment, and the real endpoint stored a 173,835-byte video/webm with recorded-playback provenance. The temporary fixture route was removed and its item moved to recoverable Trash. Actual Instagram-tab audio/permission remain user-tested steps.
- Automated checks cover paired expiry/replay/CORS/wrong post, source-role preview preference, recording metadata, single-post queue scope, carousel rewind/order/duplicate URLs/stalled controls/access/post changes and full CDN preference. Temporary test owner sessions were removed. Browser tab recovery used a fresh local tab after the old tab became stale.

## Runtime

The preview remains isolated in its own database, but its capture worker is now enabled and running. Existing post pacing and twenty-minute collection cooldown remain active. The product catalog worker is independent. Git delivery is local in the existing separate worktree; no push was requested.

Final checks pass: 99 tests across 14 files, typecheck, production client/server build, documentation lint/link validation, format check and documentation-hub validation. The packaged helper ZIP is served as application/zip with HTTP 200. Server credential names and pairing-table code are absent from client assets. Final preview verification confirms the queue/helper/recording controls; the user's active testing tab was left intact.

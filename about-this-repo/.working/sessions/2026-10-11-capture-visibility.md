# Capture Visibility and Recording Copy

## Request and Delivery

Keily requested database management of images/captures with archive/hide, and noted that old cropped previews remained after refresh. Implemented Active, Hidden and Archived capture states, a persistent viewer menu, a retained-file management checkbox, owner restoration and active-only gallery/count/stream defaults. Full CDN ingestion disables older known source previews; local uploads, videos and explicit owner decisions are preserved. Migration 0015 is additive with a recoverable preview backfill.

The app recording action now says Start recording and explains that the native browser Share button grants selected-tab access. The browser controls that label. Nothing is published by granting access.

## Verification

102 tests passed across 14 files, including visibility lifecycle, preview superseding, stream authorization and preservation of local uploads/videos. Type checking and production build passed. Migration applied only to the isolated port-3001 preview database. Live database verification found the Dahlia legacy preview disabled and all three full CDN images active. Browser verification showed three default files, four retained files in management mode, and Restore/Hide/Archive menu actions. Documentation, formatting and documentation-hub validation passed. No storage objects were deleted. Real Instagram tab/audio recording and extension installation remain user-operated tests.

## Review State

Implemented; pending human review. Delivery is a local worktree commit, with no remote push.

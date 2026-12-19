# Move Capture Activity into Settings

## Request and Delivery

Keily requested that the activity log live under Settings. Added Settings → Activity log at `/settings?section=activity`, with a table of recent capture names, results, processed counts and queued times. Refresh activity reloads retained records. The queue panel now links to this page and displays only current progress; no history is deleted and no migration is required.

## Verification

114 tests passed across 15 files. Type checking, production build, documentation/link and formatting checks passed. Browser verification displayed all nine existing capture-history rows, exercised Refresh activity and confirmed the activity section has no Save settings button.

## Review State

Implemented; pending human review. Local worktree commit only.

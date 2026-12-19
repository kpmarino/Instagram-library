# Capture Activity History and Bounded Post Content

## Request and Implementation

Keily requested clearing the visible log when a capture starts while retaining previous results in an activity log, and a bounded post-content block with independent scrolling inside Details.

The current log shows queued/running jobs, or only the latest finished result when idle. Successful capture start/refresh emits an event that immediately clears older finished rows and reloads current state. A collapsed Capture activity log independently queries the latest 100 completed/cancelled jobs with queued time and progress. All older records remain in PostgreSQL; no migration or deletion is needed.

Shared post details render captions in a bordered, keyboard-focusable block with a 192px mobile/256px desktop maximum height, overflow scrolling and Tailwind overscroll-contain. The media modal also contains its outer scroll. Short captions use their natural height.

## Verification

114 tests passed across 15 files. Type checking and production build passed. Regression coverage verifies retained terminal history independently of pending jobs. Browser UI showed one current result and nine history entries. A long Dahlia caption measured 324px of content within a 254px client-height block; wheel scrolling reached scrollTop 70 while modal scrollTop remained 0, including a second scroll at the boundary. No additional source download was initiated. Documentation/link, formatting and documentation-hub checks passed.

## Review State

Implemented; pending human review. Local worktree delivery only.

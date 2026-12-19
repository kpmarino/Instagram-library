# Selected Capture Refresh and Infinite Browsing

## Request and Delivery

Keily requested capture refresh for one or more objects and infinite scrolling as the default. The card overflow menu, post details and selection actions now expose refresh. Selected refresh snapshots up to 250 unique eligible Instagram posts, including complete posts, into the existing queue. Sorted selection hashing deduplicates repeated pending requests. Existing files and owner metadata are retained; checksum deduplication, saved pauses and restriction stops remain enforced. No schema migration is required.

Infinite scrolling is the initial library browse mode. Numbered pages remain selectable.

## Verification

104 tests passed across 14 files; type checking and production build passed. Regression tests cover selection scope, complete-post eligibility, stable duplicate jobs, single-item scopes, ambiguous input rejection and retained metadata. Browser verification confirmed the default browsing mode and individual/selected refresh menu actions on port 3001. No additional live Instagram capture was started for UI verification. Documentation, formatting and documentation-hub checks passed.

## Review State

Implemented; pending human review. Local worktree commit only.

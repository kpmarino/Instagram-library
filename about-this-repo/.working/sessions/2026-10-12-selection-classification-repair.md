# Repair Missing Selected Instagram Captures

## Observed Cause

Keily selected 106 items but saw 27 refresh. Live job records confirmed 27 queued, 27 captured and zero skipped. The preview library contained 79 Instagram post URLs incorrectly classified as web and 27 correctly classified as Instagram. Ingestion recognized bare post paths but not username-prefixed paths; queue eligibility filtered those web-labelled records out.

## Correction

URL normalization now recognizes username-prefixed p/reel/tv links and canonicalizes them consistently with bare links. Migration 0020 repairs source/sourceId and safe canonical identities, preserving item IDs, original URLs, saved dates, owner metadata, media and memberships. Canonical collisions retain separate records rather than merging/deleting them. Original-URL search preserves username searchability after normalization.

Live verification after migration found all 106 personal-library items classified as Instagram. Old job labels now state Refresh 27 posts (106 selected), matching their actual stored job snapshots. Future requests report excluded selections explicitly. Completed historical jobs are not automatically rerun; a new Refresh capture selection is required.

## Verification and Review

119 tests, type checking and production build passed. Added username-route/host/port cases and a seeded migration test covering metadata retention, canonical collisions, original-link search and historical counts. Browser Activity log showed the corrected labels. Documentation, formatting and documentation-hub checks passed before commit. Isolated preview database repaired; local worktree delivery only, pending human review.

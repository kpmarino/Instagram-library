# Video Capture and Repository Consolidation — December 29

## Request and Findings

The owner requested investigation of missing videos, consolidation of all local
updates into primary `main`, removal of merged GitHub branches, and removal of the
obsolete Documents checkout.

The automatic playback recorder was already present in primary `main`. The latest
historical nine-post video job had one captured object and eight skipped objects.
Read-only reproduction of one failed Reel returned HTTP 200 and valid post identity,
but displayed Instagram's age/account restriction and exposed no video. The worker
had incorrectly classified it as missing media. The corrected parser reports an
actionable blocking restriction; the same live post returned that classification
in approximately 2.5 seconds. No account credentials or cookies were imported.

The 24 newly imported Instagram posts had no media and no capture-job entries.
Bulk add and Add link intentionally save records without queuing source requests.
Those 24 unattempted posts were explicitly queued through the existing service,
retaining saved pacing and source-access stops. This does not change future import
behavior or retry the previously restricted posts.

## Implementation and Runtime

Visible age-gate text is checked before post-media discovery. Script/style strings
are excluded, and tests verify that blocked video jobs retain the current object
and pause for review rather than being counted as successful downloads.

The consolidated implementation includes the collection settings and global
metadata updates, migrations 0027/0028, automatic recording, published-file
downloads, post links and gallery changes. Recovered histories and the separate
October activation note are preserved; later schema/docs were retained during
inspected conflict resolution. Machine-generated `.codex/` state is ignored.

The PostgreSQL database was backed up before the real migration/smoke check.
Primary `main` was restarted on port 3000 with its capture worker. Native Chrome
needs a narrowly approved process launch outside the macOS command sandbox;
Chrome's own sandbox and the workspace sandbox remain enabled. Exactly one worker
advisory lock was observed. HTTP success alone is not video-capture verification.

## Repository Cleanup

All pre-existing local branch tips are reachable from consolidated `main`. Twenty
merged local branches and three clean development worktrees were removed; their
local environment files were preserved in ignored recovery storage. Five merged
GitHub development branches were deleted and superseded stacked PRs 3/4 closed.
The unmerged Dependabot branch/PR remains for separate review.

Both Git repositories under the old Documents folder were clean. All 62/65
reachable commits respectively existed in the primary object database. Complete
Git bundles were created and verified before deleting the obsolete
`/Users/KevinM/Documents/ChatGPT/Instagram App` folder. Database and Git backups are
local, ignored files under `.local-tools/recovery-backups/`; credentials are not
part of the published change.

## Verification and Limits

- 291 tests across 36 files passed, including blocking video-job age-gate coverage.
- Typecheck and production build passed after a clean worktree dependency install.
- 25 real Chrome rendering scenarios and six playback-recording scenarios passed.
  Recording checks include decoded video/audio, cleanup, access stops and the
  integrated video-only recording/download pipeline.
- The real PostgreSQL smoke test passed migrations/repeat application, pgvector,
  sign-in, CSRF, persistence, bulk import, duplicate preservation, edits and logout.
- Documentation/link and formatting checks passed.
- GitHub CI run 52616340335 passed the integrated application, including migrations
  and the live PostgreSQL smoke test.
- The built-in browser loaded primary `main`, collections and the saved library.

Age-restricted source media remains unavailable to the signed-out worker. An
eligible signed-in browser and explicit browser-helper capture are separate manual
steps. The newly queued 24-post job was active at this checkpoint; complete batch
success is not established by the fixture tests or app startup. Human review of
the consolidated implementation remains pending.

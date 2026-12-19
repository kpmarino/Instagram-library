# Capture Pause Settings

## Requested Behavior

Kevin requested the collection capture pause in Settings, with custom values alongside 10, 20 and 30-minute presets.

## Implementation

Settings → Media capture and the queue use the same saved preference. The default remains 20 minutes. Custom pauses accept whole minutes from 10 through 1,440. New jobs, including single-post previews, snapshot the saved value; existing jobs and cooldown timestamps are preserved. The queue uses Save pause before Start capture. Settings writes merge pause-only updates without resetting appearance or AI configuration. Migration 0016 expands the PostgreSQL job constraint; no jobs are rewritten.

## Verification

103 tests passed across 14 files. Type checking, production build, documentation/link checks, formatting and documentation-hub validation passed. Migration applied to the isolated preview database. Browser testing saved a 200-minute custom value, verified it after reload, and restored the 20-minute default. No capture job was started by the settings test.

## Review State

Implemented; pending human review. Local worktree commit only.

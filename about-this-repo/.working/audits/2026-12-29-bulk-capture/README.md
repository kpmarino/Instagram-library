# Bulk Import Capture Scheduling

## Request and Existing Findings

The owner explicitly corrected bulk capture: importing Instagram links must feed
the existing media-capture queue, including automatic video recording. The former
endpoint saved records without scheduling media, and its dialog explicitly said
that media was not downloaded. That left new cards as Link only with no pending
capture. See [before](before.jpg).

The existing shadcn Dialog, Field, Textarea, Button, Alert and result-list
composition provides labelled controls, focus management, semantic theme tokens
and bounded scrolling. No new primitive or visual system is needed. This applies
frontend-app-builder's small-existing-system-fix exception to image generation.
The design-critique and design-system review is scoped to truthful state feedback;
it does not constitute human design approval.

## Information Order and States

Keep the existing input order: collection, optional collection creation, then
links and import action. Explain automatic media scheduling in the existing
description. After submission, preserve the import-block progress and per-link
save outcomes, then show newly queued/already queued media counts and per-link
capture status. Queued is distinct from successfully downloaded or recorded.

Use existing text sizes, foreground/muted tokens, button variants, polite status
announcements and the current scrollable results area. Disabled capture and prior
capture issues get explicit per-line messages. A full queue returns a retryable
failure without leaving a newly saved link or initial filing behind. No new
colors, icons, widgets or dependencies are introduced.

## Implementation and Tests

The per-link import transaction composes duplicate-safe save, initial collection
filing and durable queue scheduling. The queue advisory lock serializes import
and manual scheduling. Queued import jobs hold up to 250 items; active jobs are
never extended. The 100-open-job limit, saved pacing, pauses and source restrictions
remain enforced. Prior capture attempts require explicit review/retry rather than
being silently restarted. Import checkpoints preserve capture outcomes.

Tests cover mixed HTTP import, duplicate metadata/filing preservation, disabled
capture, queue capacity rollback, bounded jobs, paused queues, historical access
restrictions, stable order after deletion and import → queue worker → archived
recorded video. The real PostgreSQL smoke adds concurrent retry deduplication and
holds the worker lock so no synthetic Instagram URL can be fetched.

## Rendered Verification

The built-in browser exercised an isolated PostgreSQL preview on port 3002 with
no capture worker. A mixed list produced two saved records, one duplicate and one
invalid line, with exactly one media queue entry. Reimporting the Reel through the
keyboard kept the same single pending entry. View library showed the durable
queue count. No source requests or writes to the owner's library were made by
these UI tests.

The dialog and results were inspected at desktop size and 390 × 844. Mobile
scrolling reached all result rows and the View library/Edit list actions. Keyboard
submission, return focus, close behavior and viewport restoration were exercised.
Saved [desktop](desktop.jpg) and [mobile results](mobile.jpg) references were opened
with `view_image` and compared with the existing composition.

Signed-in access in the built-in Instagram browser does not authenticate the
isolated worker. This scheduling fix does not transfer cookies or claim automatic
access to age-restricted posts. That runtime/session requirement remains separate.

PR review and CI outcomes are recorded in GitHub. Human review remains pending
unless an actual review is submitted.

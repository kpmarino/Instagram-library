# Deferred Queue Requirements Documentation — 2026-10-14

## Documentation Audit

Keily asked whether the queue refinements were being documented and added manual unpause/wait override. Earlier implementation and probe results had dated session notes, while the most recent scope was only in the deferred heartbeat prompt. Created formal requirements/design/acceptance document 24, linked it from the planning index and capability inventory, and clarified current Resume semantics in the implemented queue reference. Corrected two stale statements about random pacing and tab recording without changing runtime behavior.

## Requested and Pending

Q-01 through Q-10 cover compact progress, direct cancellation, skip-and-continue for ordinary object issues, durable actionable reports, targeted recovery, video-only classification/helper recovery, video/non-video filtering, manual Resume now, one-time Skip wait and separate source-restriction review. All are explicitly pending implementation. New schema is a future design decision, not an already applied migration.

Updated the existing deferred heartbeat through automation_update to include manual control, document 24 as the repository requirements source, and legitimate scheduled-wait handling in its stalled-progress check. Preserved its timing, destination, current status and completion gate. No duplicate automation was created. No code, queue state, worker, live preview or current capture was changed.

## Verification and Review

Run docs:check, format:check, documentation-hub scaffold validation and git whitespace checks before local commit. No functional tests are required for these documentation-only edits. Keily's feature requests are direct scope authorization; implementation and human design acceptance remain pending.

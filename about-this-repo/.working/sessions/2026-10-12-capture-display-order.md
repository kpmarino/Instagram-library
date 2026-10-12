# Capture Display Order and Live Updates

## Request

Kevin requested capture in collection order at selection time, after the ongoing run finishes, and visible updates that show it is working.

## Implementation

Selections retain order; Select all and scoped capture share the gallery sorting expression, including pinned items. Job positions are fixed at queue creation. Pending selection deduplication remains based on IDs regardless of order and retains existing job positions. No migration is required; existing jobs are untouched.

The queue summary reports processed count/state while collapsed. Progress changes refresh all loaded cards by identity through owner-authenticated bounded reads, preserving positions/selection/scroll. Thumbnail update versions avoid stale cached bytes after forced refresh. No source requests are added by polling.

## Verification and Delivery

126 tests passed and typecheck/build passed. Regression tests verify explicit order, deduplication without reordering, pinned/alphabetical Select all and collection snapshots, metadata changes preserving positions and targeted card reads.

The current live 106-item job remains active. Changes are prepared locally; port 3001 and its worker must not be restarted until that job finishes. A separate UI preview on port 3002 verified Select all (106 selected) and the collapsed progress indicator advancing from 12/106 to 13/106 without page refresh, with selection retained and no browser warnings/errors. No capture was started through the test preview. Docs, formatting, documentation-hub validation and diff checks passed. Screenshot: `/private/tmp/instagram-capture-order-progress.png`. A thread follow-up will activate the changes on port 3001 after completion, without starting new captures. Human review pending.

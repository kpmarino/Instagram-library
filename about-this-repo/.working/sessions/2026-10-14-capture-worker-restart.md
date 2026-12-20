# Capture Worker Restart — 2026-10-14

## Authorization and Action

Keily explicitly authorized restarting the capture worker while testing refresh of all 106 objects. The prior no-worker-restart restriction is superseded for this restart only. Queue pause/resume state and preview server were preserved.

Verified the preview on port 3001 (PID 97360) belongs to this worktree. Stopped the known capture-worker exec session 71900 gracefully with SIGINT. Verified its process completed and the preview database had no remaining holder of advisory lock 741923. Other database/worktree workers were left untouched. Started the latest source using `node --env-file=.env --import tsx scripts/capture-worker.ts` in this worktree, exec session 73044. The ignored environment was loaded without printing credentials.

## Verification

The new worker printed its startup message and acquired the sole advisory lock in the preview database. Queue control remained paused with the old saved stop reason. The one-item titzonwheelz job remains active/awaiting capture, followed by the queued 106-item job (zero completed). No queue resume, new job, automatic retry or Instagram request was initiated. The port-3001 preview PID remained unchanged.

The restart activates source-selection improvements, updated initial-HTML error text and durable diagnostic traces for future attempts. It does not add browser rendering to normal capture. The persisted old stop reason is not rewritten as a new event; Resume after review clears it before another attempt.

## Review

Operational restart only; no functional code or schema changed. Documentation checks are required before local commit. Human review pending; local delivery only.

# Capture Queue Recovery and Manual Control

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft
**Last Updated:** 2026-10-14

## Origin and Delivery Gate

Keily directly requested the requirements below during the 106-object refresh. User requests establish scope; this draft does not claim implementation or human design approval. The original delivery gate required job `129077c7-c131-4322-8590-e66b650d97aa` to complete/cancel before activation. On October 14 Keily explicitly approved activating the tested update while preserving this run and leaving it paused. That direct approval supersedes the timing gate for this activation; no automatic resume or new capture was authorized.

The deferred task is Improve capture progress, recovery reports and cancellation after current run, automation ID `simplify-refresh-progress-and-cancellation-after-current-run`. It must read this document when implementing the changes. This repository record is the requirements source of truth; scheduler instructions coordinate the timing.

## Pre-update Implementation Boundary

The queue supports persisted post/collection waits, a Pause queue action, Resume after review and per-job Cancel inside the expanded panel. Resume clears pause/stop reason but does not clear the persisted wait timestamps. The expanded active-item display can show caption-derived titles. Ordinary capture failures currently pause the entire queue. Existing activity history records job results, and admin diagnostics record detailed future worker attempts; neither is the requested actionable per-object recovery report.

The restarted worker uses the latest static-source selection and diagnostics, but normal capture still reads initial HTML without browser rendering. The image/slide helper captures images and video covers. Tab recording exists. captureStream generated a Blob in Chrome during a diagnostic; exported-file playback and archive attachment remain unverified. None of these facts proves that ordinary background refresh can capture every image/video.

## Requested Behavior

| ID   | Requirement                           | Acceptance criterion                                                                                                                                                                                                      |
| ---- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-01 | Compact progress                      | Show counts/state and optional object UUID, without post caption/title text in active-refresh progress.                                                                                                                   |
| Q-02 | Direct cancellation                   | Cancel refresh is visible beside the collapsed queue header. It does not require expanding the queue, pausing first, or opening a menu. Existing per-job cancellation remains available.                                  |
| Q-03 | Continue after ordinary object issues | Persist the object issue and advance to the next selected object after normal pacing. Missing media and failed files are not marked successful.                                                                           |
| Q-04 | Durable recovery report               | A completed-run summary and Settings activity link list object UUID, source link, issue category/reason, outcome and available recovery actions. Records survive reload and worker restart.                               |
| Q-05 | Explicit targeted recovery            | Retry selected issues, open the original post, or launch the appropriate image/helper/video-recording flow. Retries use a new explicit operation, preserve source order and owner metadata, and honor configured pacing.  |
| Q-06 | Video requirements                    | Confirmed video-only objects are marked as requiring video capture. A poster alone is not a saved video. Mixed and uncertain source types remain distinguishable.                                                         |
| Q-07 | Media-type filter                     | All / Video / Non-video is available in the existing filter row. Unknown metadata is labelled honestly; filtering never starts source requests.                                                                           |
| Q-08 | Manual resume and wait override       | A paused queue offers Resume now; an unpaused queue waiting on app pacing offers Skip wait. One action clears the user pause/app scheduling wait as applicable and makes the next eligible object available immediately.  |
| Q-09 | One-time scheduling override          | Overriding a wait affects only the current app-imposed wait. It persists across reload, does not alter configured pacing or disable future delays, and cannot launch a second in-flight capture.                          |
| Q-10 | Source restrictions remain distinct   | Login challenges, account warnings, rate limits and access restrictions pause requests and show a review action. A timing override does not bypass access controls or erase a restriction as if it were an ordinary wait. |

## Manual-Control Interaction Design

Use the standing design process and existing shadcn components/tokens. The collapsed queue header contains compact status and a directly reachable Cancel refresh action, with buttons outside the summary's disclosure activation target. The expanded panel shows the same current state and direct controls. Cancellation retains captured files. If an in-flight request must finish first, display Cancelling after current object until it settles; do not imply immediate interruption without implementing it.

Resume now and Skip wait are explicit user actions, not automatic retries. Explain that Skip wait advances only this wait and that later objects continue with normal pacing. Disable duplicate submissions while the action is pending; show failure without falsely changing the displayed queue state. Disable the wait override while an object is already in flight. Preserve gallery selection, sort and scroll.

Restriction stops have a separate Review restriction / Resume after review flow, retaining the reason and requiring an explicit informed retry. A successful user review does not disable checks: if the next attempt encounters the restriction again, stop again. Local database/storage failures must not silently lose reports or claim success.

## Recovery and Worker Architecture

Keep source-independent issue classification and scheduling rules outside TanStack routes. Use typed categories rather than matching error text. Commit a durable per-object issue/outcome before advancing. Preserve failure diagnostics outside rolled-back media transactions. Use distinct successful, skipped/needs-attention and pending counts. Partial image/video-cover capture stays partial when a video file or slide remains missing.

Persist report and manual-override state in PostgreSQL, using Drizzle migrations if new fields/tables or state values are required. The exact schema is an implementation design decision, not an existing capability. Manual resume/wait override must use the queue's serialization mechanism and atomic scheduling updates, with tests against duplicate claims and active capture. Do not delete prior issues to clear the current display; retain the history and link a retry to its original attempt.

The current image helper must never be presented as a video downloader. If element-stream video capture is integrated, feature-detect it, validate saved picture/audio, identify actual rendition resolution, and retain tab recording as another option. Use normal user-initiated rendered playback only. No private API extraction, security-setting changes, hidden stream interception or claim of detection avoidance is authorized by these requirements.

## Acceptance and Verification

- Isolated worker tests prove that ordinary object failures continue and source restrictions stop without retry loops.
- Database tests prove report persistence, retained diagnostics after rollback, explicit selected retries, stable order and preserved owner metadata/media.
- Scheduling tests prove manual pause plus future wait can be overridden once; later delays remain configured; reload retains eligibility; source stops remain distinct; an in-flight object cannot be duplicated.
- Cancellation tests cover queued, running, waiting and already-finished jobs without cancelling Keily's actual test run.
- Media tests cover video-only, mixed, cover-only and unknown states, plus video/non-video filtering before pagination.
- Browser checks cover collapsed-header actions, keyboard/focus behavior and desktop/mobile layouts. Use synthetic fixtures for destructive queue-state interactions, without new Instagram captures.
- Run npm test, npm run typecheck, npm run build, npm run docs:check and npm run format:check; update architecture/reference documentation to implemented behavior and record actual review state before a local commit.

## Traceability and Status

Q-01 through Q-10 are implemented, fixture-tested and activated in the local port-3001 preview after Keily explicitly approved activation. The preserved 106-object run remains paused at four processed objects. User acceptance remains pending. The video recovery path uses the existing user-initiated tab recorder; captureStream integration remains unverified and is not included.

Keily subsequently requested delayed rendered video-cover checks every 20 seconds, prioritizing the immediate image child of the Video player element. Helper 0.1.4 implements local DOM polling without reloading the post: loaded duration plus 40 seconds, between one and 30 minutes; unknown duration uses 30 minutes. This is an application safety bound, not a claim about Instagram's maximum video length. A cover alone never proves playback was archived.

See [current queue contract](../../docs/reference/reference-capture-queue.md), [capture diagnostics](../../docs/reference/reference-capture-debugging.md), [capability inventory](12_CAPABILITY_INVENTORY.md), [video probe](../.working/sessions/2026-10-13-capture-stream-probe.md) and [worker restart](../.working/sessions/2026-10-14-capture-worker-restart.md).

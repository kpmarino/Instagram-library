# Capture Recovery and Delayed Video Covers

**Project:** Instagram Library
**Owner:** Keily
**Status:** In Review
**Last Updated:** 2026-10-14

## Scope and Isolation

Keily requested the earlier queue improvements and a delayed video-cover check: inspect rendered HTML every 20 seconds and prioritize the immediate image child of the Video player container. Implementation uses a new isolated worktree, queue-recovery, from color-workspace commit 6cec35a. The old preview remains paused at four processed objects; its code, settings and worker have not been changed. Activation requires the earlier completion/cancellation gate. No Instagram capture is started during verification.

## Design Critique and System

Read the standing design-critique, design-system, frontend-app-builder, shadcn and docs-writer instructions. Scoped existing-system changes use the frontend skill's small-fix exception; no new visual concept is needed. Inspected the current Chrome library and detail dialog without modifying selection. Findings: cancellation is hidden behind disclosure; processed totals obscure success versus failures; titles can overwhelm operational status; recovery is scattered between diagnostics and capture tools.

The queue pattern uses semantic muted/destructive tokens, existing Button, Checkbox, NativeSelect and Card components. Information order is queue state/counts, direct Cancel refresh, then expandable configuration and per-run reports. The disclosure and cancellation buttons are siblings. Reports provide object UUID, typed reason, source link and an accurately named capture/upload or video-recording action. Filter controls remain in the existing horizontal filter row. Native button focus/Enter/Space and report disclosure behavior are retained. Responsive review must keep direct cancellation visible without horizontal page overflow.

## Verification

Isolated PGlite tests cover ordinary skip/continue, restrictions, persisted reports, targeted retries, wait overrides, video covers/classification/filtering, cancellation and an actual 1440×1920 JPEG byte round-trip to local files. A dedicated PostgreSQL QA database, without workers, verifies an override rejects an in-flight advisory lock and cancellation waits behind the active job row lock. No live queue is cancelled by these tests.

Final check results and activation state are recorded below after verification. Review remains pending human review.

## Final Results and Delivery State

- npm test: 151 tests passed across 20 files.
- npm run typecheck and npm run build passed; build packages helper 0.1.3.
- Desktop and 390×844 mobile UI reviewed with screenshots and view_image. A cramped mobile count column was corrected to a second row; no horizontal page overflow remained. An activity report inherited table nowrap styling; corrected and verified its table width equals its 822-pixel container.
- Exercised Resume now, Skip wait, collapsed-header cancellation by Enter, keyboard disclosure, media-type filtering, keyboard report selection, explicit retry deduplication and the actual recovery link opening the recording controls. All mutations used synthetic records in the dedicated QA database, with no worker or Instagram requests.
- PostgreSQL checks confirmed rejection during the capture advisory lock and cancellation waiting behind an in-flight job row lock. Unit/integration fixtures also cover recording a finishing result after cancellation without advancing the cancelled run.
- Delayed-cover fixtures cover checks beyond one minute, 20-second intervals and immediate player-child image priority. Real Instagram playback/cover injection was not invoked; extension installation/reload remains an owner action.
- The temporary port-3003 Vite process, QA database, fixture environment and temporary setup scripts were removed after review. Browser viewport was reset and the temporary tab closed. The active port-3001 checkout and its worker/paused queue were untouched.

Verification screenshots are local temporary review evidence: /private/tmp/capture-recovery-desktop-final.png, /private/tmp/capture-recovery-mobile-final.png and /private/tmp/capture-recovery-report-final.png. They contain synthetic fixture data. Documentation/format and scaffold checks are part of the local delivery checks. The implementation is staged on codex/queue-recovery; activation has not occurred. The paused 106-object run must be completed/cancelled before the earlier gate permits activation. Keily was asked whether to cancel remaining work or retain the staged update; no answer was received during verification. No GitHub push, source retry or worker restart occurred.

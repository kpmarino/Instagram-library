# Rendered Worker Source Correction

## Direct Request and Root Cause

The owner clarified that the queue worker should read the rendered Instagram page, where the correct image links appear. This directly expands the previously initial-HTML-only queue source. The earlier retained-image fix was necessary but insufficient: resumed attempts with only cropped previews stored still received an initial document with one cropped Open Graph image and no rendered post media. The updated renderer replaces the acquisition source rather than weakening crop rejection or delaying an unchanged HTTP document.

## Implementation

The existing isolated queue-recovery worktree is reused. `captureQueueTick` defaults to the server-only `downloadRenderedPost` adapter. Retained-image validation still runs first with no date cutoff. When retrieval is needed, Playwright launches installed Chrome with the Chromium sandbox enabled and a nonpersistent context. DOMContentLoaded precedes 500-millisecond post-media polling, bounded to 30 seconds, with a one-second stable image set. Initial shells and standalone OG cards do not count as rendered readiness. Known missing renditions wait through the deadline; usable partial results still pass through the existing media and issue handling.

The selected post and allowed Instagram/CDN HTTPS resources are the only permitted navigation/resource scope. Off-post top-level navigation, child frames, popups, video streams and fonts are blocked. No personal profile, account cookie import, authentication change, private API replay, feed traversal or video recording is added. Ordinary page JavaScript can load post data in its isolated context. Browser startup/crash is a local failure; login/access/rate-limit stops remain restrictions; deleted pages remain ignored. Browser/context cleanup runs on success, failure and operation abort.

Both acquisition adapters share unchanged signed-URL downloading, credential omission, byte limits and sequential persistence. Source metadata records `rendered-page`; debug selection events identify rendered browser content. The application retains partial archive status and separate carousel/video review rather than claiming full-post completeness. No schema migration or owner-data repair is required. Instructions and refresh copy now describe the actual rendered behavior.

## Verification

- 206 tests across 25 files pass, including default rendered-adapter use and persisted acquisition provenance, shell readiness, exact signed URLs, identity/resource boundaries and missing-browser classification.
- Eight actual Chrome fixture scenarios pass: delayed JavaScript media, deadline, deleted DOM, HTTP 404, HTTP 429, login wall, off-post redirect and operation abort. The delayed signed image downloads byte-for-byte unchanged. All fixture requests are intercepted locally; every browser closes.
- A read-only live check under the shared capture advisory lock rendered position 2 of the owner's existing failed retry. It found five uncropped links in exact-post JSON and the rendered document. The first file downloaded unchanged as 144,473 bytes and decoded to 1440 × 1545. No file was attached to owner storage and no job/item outcome was changed by this verification.
- Typecheck, production build, documentation checks, formatting and Git whitespace checks pass. Production dependency audit reports zero findings; the install's seven high findings are confined to existing development dependencies.
- macOS prevents native Chrome startup inside this Codex command sandbox. Actual browser checks use a process-launch exception while Chrome's own sandbox stays enabled. Workspace sandbox configuration remains unchanged. This exception does not expose a personal profile or remote debugging endpoint.

## Runtime and Review

The owner's 52-post retry finished on the previous worker with three captured and 49 skipped. It was unpaused at the activation check. The verified old worker is gracefully replaced with the tested rendered worker, preserving the completed report and queue control. No retry job is automatically created and no pause/cooldown is changed. Existing source/storage credentials remain server-side in the ignored environment. Delivery is a local commit; human review is pending and no GitHub action is requested.

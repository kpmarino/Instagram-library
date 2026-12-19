# Delayed Video Cover Capture

## Request and Change

Keily observed that some Instagram video posts inject their static image only after playback finishes. The user-operated carousel helper now detects a visible video even without an image or labelled player, waits for a supported CDN cover before advancing, and retains the cover classification when the player disappears.

The wait is bounded to 48 rendered-DOM checks spaced 2.5 seconds apart (about two minutes). Already exposed images are used immediately. Stop, post changes, detected slide changes and restrictions abort capture. A timeout reports an incomplete traversal; forced refresh refuses attachment. There is no automatic playback, stream extraction, source retry, cropping or new database migration.

Chrome/Edge popups close when clicked away from. Users should let already running playback finish while the popup is open; for paused playback, stop the helper, finish playback in Instagram and retry. The separate tab recorder still records reviewed playback rather than original video bytes.

## Verification

Regression coverage includes delayed injection, ready covers, ordinary missing images, bounded timeout, interruption/restriction/navigation and a video-only DOM snapshot. `npm test` passed all 124 tests; `npm run typecheck`, `npm run build` (including helper packaging), `npm run docs:check`, `npm run format:check`, documentation-hub validation and `git diff --check` passed. Real installed-extension playback on Instagram has not been verified for this change.

## Review State

Source: AI + Developer. Pending human review. Local delivery only.

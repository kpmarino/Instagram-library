# Automatic Playback Recording Verification

- Project: Instagram Library
- Owner: Kevin
- Status: Implemented locally; human code/design review pending
- Last Updated: 2026-12-19

## Authorization and Design

The owner explicitly requested automating video recording after questioning the manual-only boundary. Queued capture now records only the selected rendered media element through captureStream and MediaRecorder. The existing manual permission-based tab recorder remains a fallback. This expands the earlier agreed scope as recorded in the [planning decision](../../planning/23_BROWSER_CAPTURE_AND_RECORDING.md#december-19-automatic-playback-recording-request).

No desktop recording, personal browser profile transfer, source restrictions bypass, hidden API replay or blob/manifest extraction was added. Chrome sandboxing and existing navigation/queue pacing remain enabled. Recordings are re-encoded WebM files with recorded-playback asset provenance; full-source completeness remains partial. No migration is needed.

## Automated and Live Evidence

- 266 unit/integration tests passed across 33 files, including retained covers no longer preventing video acquisition, stored playback provenance, owner metadata preservation and awaited carousel controls after recording.
- All 24 existing fixture-served rendering scenarios passed.
- Six sandboxed recording scenarios passed: real fixture playback with audio and decoded dimensions, byte-limit cleanup, blocked-stream fallback, changed-player rejection, access-stop cleanup and integrated video-only recording/download. The generated three-second VP8/Opus fixture uses a test pattern and sine tone; tests do not capture a user's screen/camera/microphone.
- A live Eggnog Chai Reel (`DgxTACQB6oE`) recorded through its 140.3-second source duration. Output was 37,525,060 bytes with VP8 video at 720 × 1280 and Opus audio. FFmpeg decoded audio/video through approximately 140.76 seconds. The recording was attached to its existing Food item through the normal media endpoint with recorded-playback provenance; the existing recipe caption was retained.
- The actual queue worker independently recorded Food item `5676ae68-3ce4-42a0-9a25-96eb2e10dba4`, persisted an 8,885,834-byte recorded-playback asset and marked its automatic recording complete. In the built-in browser, the private stored video decoded at 720 × 1280; playback advanced from zero past three seconds and was paused afterward.
- Existing Food run `031ca1d6-00fb-495a-80a7-24a6ec99f02e` was continued without changing pacing or pause state. At the retry checkpoint, 42 posts remained in that run. A separate queued selection `7a6254e9-7348-4391-a2fb-5e3b59071f79` contains 141 previous unresolved video-needed Food posts. This is a checkpoint, not evidence that the full collection finished.
- Both live recordings were read back from private storage with matching byte lengths and SHA-256 values. Typecheck, production build, documentation and formatting checks passed. The app was restarted after the capture guidance changed. The worker completed its current recording and restarted gracefully on the final code, retaining queue progress.

## Scoped Interface Review

Applied design-critique, design-system and frontend-app-builder guidance using the existing-system small-fix exception, with the current capture panel as the visual reference. No generated redesign was needed. Findings: images-only refresh wording hid the automated video capability; the manual recorder lacked a fallback label; video-only status implied a missing file even after one was saved.

The existing information order remains capture status, automatic media capture, image helper, then manual recording. Existing shadcn buttons, typography, surfaces, borders and spacing tokens remain in use. Ready, queued-notice, busy and error behavior remain attached to the existing controls. The manual recorder retains its permission/preview/confirmation states.

Desktop and 390 × 844 mobile built-in browser screenshots were inspected with view_image. Five comparison points passed: text hierarchy, existing font/size treatment, semantic palette/borders, spacing/button geometry, and responsive wrapping/scrolling without horizontal clipping. Copy changes are intentional: Automatic media capture, Refresh media, Manual video recording, accurate saved-video status and explanations of automation/fallback. Keyboard Tab navigation remained functional, and viewport overrides were reset. This scoped implementation was faithfully checked against the existing panel; automated verification does not establish human approval.

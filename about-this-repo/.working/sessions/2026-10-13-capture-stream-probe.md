# captureStream Probe — 2026-10-13

## Target and Scope

Keily explicitly requested testing video.captureStream for saved object `7ad7a3fc-d306-44cf-81bc-e11e7faff278`, reel `DPo0g0lEeDM`, retaining tab recording as another method and observing traffic for possible detection. This is a one-post diagnostic, not permission for hidden API extraction, anti-detection workarounds or changing account/browser security settings.

## Browser Results

The currently loaded in-app browser video is 1080×1920, duration 22.266666 seconds, readyState 4 and blob-backed. Its captureStream property is undefined, so element-stream recording cannot execute in that browser build.

Opened a new Chrome Beta tab for the same reel using Keily’s existing signed-in browser session. No credentials were read or entered. DevTools initially showed Unable to play media and pre-existing ERR_BLOCKED_BY_CLIENT errors from browser-side blocking. No extensions or protections were disabled. After normal playback interaction, the visible target video had readyState 4, duration 22.266666 seconds and a 360×640 blob-backed rendition.

One explicitly authorized console probe invoked captureStream, returned live unmuted audio and video tracks, then stopped those captured tracks. A second bounded probe observed resource timing, played a five-second baseline, then recorded playback from the element for 22.8784 seconds using MediaRecorder (VP9/Opus WebM). It produced a 5720751-byte Blob and a temporary Download captureStream test recording link in that Chrome page. Captured tracks and the timing observer were stopped after the probe. It recorded the media stream rather than tab pixels; surrounding page/UI was not the recording source.

File export, independent playback validation and archive attachment remain outstanding. The Blob size/tracks confirm output generation, not yet a verified stored playable recording. Original-resolution capture was not established: Chrome supplied 360×640 while IAB supplied a higher rendition.

## Traffic Observation

Resource Timing observation collected host/path and initiator type only, omitting query strings, credentials, request/response headers and payloads. The five-second normal baseline contained zero observed resource entries. The 22.8784-second capture phase contained one `graph.instagram.com/logging_client_events` XMLHttpRequest entry. These windows differ in length; that comparison cannot establish causation.

An equal-duration normal-playback baseline was proposed. Chrome was actively changed by the user, and native controls interrupted the next action twice. Asked Keily to leave the test tab/DevTools untouched for approximately 30 seconds or stop here. The matching baseline is pending. No further probe was started after that interruption.

## Interpretation and Limits

captureStream is a local media API, but this observation cannot prove that Instagram cannot detect its use. Website scripts may instrument accessible APIs, and normal playback emits telemetry. Resource Timing is not a comprehensive network trace: cached/blocked resources, service workers, WebSockets, delayed telemetry and timing visibility restrictions can limit observations. Existing browser blockers are an uncontrolled variable. No request payload analysis or assertion of detection/undetectability was made.

Current tab recording remains available and unchanged. Any future element-stream integration should be feature-detected and optional, validate playable video/audio, label its actual resolution and retain the existing method as a fallback. Do not silently switch capture methods or treat a short test as proof of account safety.

## Sources and Review

- [MDN captureStream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/captureStream): API behavior and limited browser availability.
- [W3C media capture from elements](https://w3c.github.io/mediacapture-fromelement/): track accessibility, muting and origin protections.
- [MDN Resource Timing](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming): scope and timing visibility limitations.

Human review pending. No runtime integration or schema changed. Documentation checks are required before local commit.

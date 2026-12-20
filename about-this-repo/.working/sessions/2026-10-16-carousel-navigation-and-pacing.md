# Automatic Carousel Navigation and Slower Capture Pacing

## Direct Requests

The owner requested that the spawned worker browser navigate carousels and retrieve their images. A follow-up asked whether navigation paused; the owner then requested random 6–10-second pauses and no other wait below 1,000 milliseconds. These expand the normal worker from passive rendering to bounded Next/Previous interaction in each explicitly queued post. They do not authorize changing a restriction pause or starting another capture.

## Implementation

The existing isolated queue-recovery worktree is reused. A source-independent domain walker rewinds to the first slide, records forward visits, deduplicates file identities, verifies slide transitions and detects the end, loops, stalls and early missing controls. It is bounded to 20 slides. The server adapter reuses the helper's active-frame DOM detector, matches full renditions to active-slide references and refreshes discoveries after navigation for lazy slides. Cross-slide and hidden media remain distinct from the current frame. A labelled player wrapper alone remains a static image; actual video covers remain distinct from video files.

Every navigation click is followed by a newly sampled 6,000–10,000-millisecond pause. Polling and stable-image checks are at least 1,000 milliseconds; terminal controls get 2,000 milliseconds to settle, with up to ten seconds per slide. Traversal is bounded to eight minutes inside a ten-minute source/storage deadline. Sequential CDN files have a one-second gap. Existing owner post/collection pacing is unchanged. Source restrictions remain blocking; delays do not establish that throttling will stop.

Completed image-only walks clear stale missing-slide flags and no longer generate a routine manual-carousel issue. Later runs validate/reuse their stored images. Partial walks retain available links and existing files, with an explicit reason. Mixed walks retain video-needed recovery and update confirmed mixed classification. Explicit Open Graph video links remain available to the existing downloader. Links are collected during traversal, and the actual file downloads start only after traversal finishes and the browser/context closes. Recording links per slide preserves references when Instagram recycles earlier slide DOM. Source metadata stores the visited positions, ordered image/cover references, end state and reason. Archive status remains partial rather than claiming complete source preservation; no schema migration is needed.

The optional manual helper package is version 0.1.6, with the same random navigation pause. Its existing 2.5-second file gap and 20-second cover checks are retained. The shared DOM detector also ignores disabled parent buttons for semantic/fallback controls, avoiding a false Next at the terminal slide. No permissions change. An installed helper needs an unpacked-extension reload; packaging is not proof of activation. Normal worker capture requires no helper installation.

## Verification

- 220 automated tests across 26 files pass. Coverage includes rewind/order, distinct slides sharing a file, actual covers versus static wrappers, unknown terminal video, stalls, missing images, known-count terminal checks, cycles, the slide cap, restrictions, minimum waits, the inter-file gap, completed-carousel persistence/reuse, stale-flag clearing and mixed-video recovery.
- Seventeen real Chrome fixture scenarios pass with all requests locally intercepted. They include actual Next/Previous clicks, clipped siblings, lazy images, fallback controls, unrelated-button exclusion, mixed covers, early missing controls, restriction after a click, delayed Next readiness and one actual sampled 6–10-second navigation pause. Other navigation scenarios record and validate sampled pause values through a test-only adapter injection to avoid unnecessary wall-clock waits. Browsers/contexts close after every case.
- A separate offline Chrome replay used the previously saved five-slide post's exact image URLs, exact-post data and original Next-control markup with local simulated carousel updates. It visited all five slides, reached the end, preserved signed references and closed. Every request was intercepted. This is an offline behavior replay, not a fresh Instagram acceptance test.
- Typecheck, production build, documentation checks, formatting and Git whitespace checks pass. The packaged helper contains version 0.1.6. No owner file or metadata write was used as a smoke test.

## Active Run and Runtime

During read-only inspection, the owner's subsequent retry was active and paused at position 23 on an Instagram HTTP 429 source restriction. Its earlier carousel entries had retained images but reported the old manual-review limitation. No further live Instagram request was made while that restriction was present. Final carousel acceptance therefore remains locally verified rather than live-verified.

The verified worker is gracefully replaced with this tested version while preserving the restriction pause, pending post, reports and stored media. No queue resume, retry, cancellation or cooldown mutation is performed. Native Chrome launch uses the previously required macOS process-launch exception with Chrome's sandbox enabled; workspace sandbox settings remain unchanged. Delivery is local with human review pending and no GitHub action requested.

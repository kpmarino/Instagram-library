# Active Media Retrieval Classification

## Request and Evidence

The owner requested updating the method used to determine required retrieval after reviewing the completed 89-object repair run with 53 attention items. Its 25 generic rendered-image failures all reached page load and selected at least one URL but never entered carousel traversal. Live inspection of two sampled Reels found playing same-frame video with no poster or Next, plus an uncropped cover reference in post JSON. A sampled carousel exposed video first and Next; its cover disappeared during playback, while three image references remained discoverable. All three diagnostic pages returned 200 without HTTP errors in those observations. Analysis did not click carousel controls or attach media.

## Implementation

Readiness now accepts a verified active-frame video after exact post identity checks, without requiring a matching image/poster. The parser may return no image URLs only when the rendered active-video detector supplied that evidence. Traversal records image/video positions independently of cover assets and can advance past coverless video. Existing navigation delays, frame-change checks and source restrictions remain. Reel covers are not classified as still-image slides.

A source-independent retrieval planner distinguishes images, image carousels, videos and mixed posts and records image-download, optional-cover and video-recording methods. The worker persists this metadata and active-media classification, including video-only/no-image cases, and reports recording recovery rather than inventing a missing-image failure. The local completeness audit excludes those recording-only cases from image repair. Automatic video recording is not introduced. No schema migration is needed.

## Verification and Delivery

229 automated tests across 29 files, typecheck, production build, documentation checks, formatting and Git whitespace checks pass. All 23 sandboxed Chrome fixture scenarios pass, including posterless video, video-only retrieval, video-first traversal and unrelated-video exclusion. A database regression verifies persistence over stale image-only classification and video-only audit recovery. No further live Instagram requests were made for this implementation. Local delivery, pending human review. Activation must preserve the current queue and progress; no retry, resume or cancellation is requested.

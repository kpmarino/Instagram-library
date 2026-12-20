# Browser Carousel Capture, Recording and Live Local Testing

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented; code review pending
**Last Updated:** 2026-12-19

## Direct Authorization and Requirements

Keily accepted the proposed user-initiated recording integration: “proposed integration is fine. having to manually initiate is fine.” Keily also requested capture of every image in the current Instagram post, using the full CDN files rather than static cards with play icons, with the observed `_9zm2` div as a brittle Next-control fallback. Local capture testing must work instead of returning the isolated-preview error.

This authorizes bounded, explicitly initiated traversal inside one opened post and reviewed recording. It does not authorize collection/feed crawling, account-cookie transfer, hidden API replay, extracting blob segments or concealing automation. Acceptance of the proposal is evidence for this implementation scope; final code approval has not been claimed.

## Design and Architecture

### Browser Helper

A small locally packaged Manifest V3 helper uses activeTab and scripting only when invoked. Host permissions cover Instagram image CDNs and loopback library endpoints; it does not request persistent Instagram page, cookies, debugger, webRequest or all-sites access. It reads rendered post DOM and Open Graph fields, rewinds to the first carousel slide, follows semantic Next/Go back controls and falls back to `_9zm2` for Next. Clipping-aware selection excludes offscreen preloaded neighbors. Video slides contribute their visible cover only.

Traversal remains on the paired post, stops at missing media, stalled controls, access restrictions or 20 slides, and reports incomplete walks. The largest exposed srcset URL is preferred; otherwise the rendered CDN src/poster is used unchanged. Files are fetched sequentially with credentials omitted and 2.5 seconds between steps/reads, with no automatic retry. These are full source-file bytes at the selected URL, not screenshots or an assertion that an unexposed higher-resolution original was discovered.

The popup previews captured files before one multipart upload. Closing it stops local work. PostgreSQL migration 0014 adds owner-issued, hashed, ten-minute, single-use pairing grants scoped to one saved post. Generating a new grant revokes the old one. The helper receives neither the owner login cookie nor Instagram cookies. Extension-origin CORS does not replace token validation; an atomic claim rejects concurrent/repeated uploads, then the existing bounded media handler and capture advisory lock protect writes. Failed uploads require a fresh pairing code. Media read access still requires an owner session.

CDN file URLs, slide order and image/video-cover kind are retained. Source images use a distinct role and take precedence over earlier Open Graph cards for the library preview. Signed queries are not rewritten. Duplicate files are promoted to the source-image role without replacing owner metadata. Completeness remains partial even when the final carousel image was reached because mixed video originals and source completeness need owner review.

### User-Started Recording

The local library invokes getDisplayMedia only from Choose Instagram tab & record. The user chooses a browser tab and tab audio; screen/window selections are rejected. MediaRecorder uses an available WebM/MP4 format, stops on tab sharing end, ten minutes or the 64 MiB limit and releases tracks/timers on completion/unmount. Over-limit results are discarded. The user stops, reviews the local video, confirms its post identity and attaches it explicitly. Discarding does not upload.

Stored recordings use `recorded-playback` provenance, retain source attribution and remain partial. They are re-encoded playback, not extracted originals. The in-app browser may lack display capture; Chrome/Edge provide the intended path. No real screen recording is initiated by automated tests.

### Local Capture

The PREVIEW_ONLY queue/worker rejection is removed. The separate preview database still isolates local testing, while source requests now work. An `item:<uuid>` queue scope supports testing one saved post through the existing worker, locks, pacing, collection cooldown and access-stop behavior. No collection is silently added or resumed. Browser-helper capture is separate from unattended public preview capture; server HTML cannot click a JavaScript carousel or guarantee every slide.

## Verification and Known Limits

Regression checks cover source-image preference, largest srcset, rewinding/ordered mixed slides, stalled/missing media, post/access changes, bounded traversal, grant expiry/reuse/CORS/wrong-post validation, recorded provenance and preserved metadata, single-post queueing and removal of the preview-only rejection.

A live LECHAT one-post job completed through port 3001 and the capture worker. Its clean CDN cover preview was read back byte-for-byte. A live three-slide DAHLIA carousel was stepped through semantic Next controls with the observed `_9zm2` div present, and the three CDN images (2471×3091, 2547×3186 and 2122×2652) were uploaded through the paired endpoint and read back with identical SHA-256 checksums. Earlier thumbnails were retained. Installed-extension execution remains for user verification in Chrome/Edge; its traversal core and paired transport were tested separately.

The real recording component was exercised with a generated canvas stream, without accessing a user's screen/tab/microphone/camera: local playback decoded at 480×270, explicit confirmation enabled attachment and private storage retained a 173,835-byte WebM with recorded-playback role. The temporary test route was removed and its item moved to recoverable Trash. Actual Instagram-tab permission, audio and playback recording await the owner's local test.

## October 16 Worker Source Correction

The owner explicitly clarified that the worker should read the rendered Instagram page, where the correct image links appear. This expands queued public-post acquisition to isolated browser rendering of each selected post, replacing the initial-HTML-only worker path. It does not authorize personal browser profile/cookie import, private API replay, feed crawling, automatic video recording or restriction bypass. Browser rendering runs after date-independent retained-image checks and before the existing download/storage pipeline. The manual helper remains available for carousel interaction and user-started recording. Implementation and live acceptance evidence are recorded in the [queue contract](../../docs/reference/reference-capture-queue.md#rendered-page-acquisition); human code review remains pending.

## October 16 Automatic Carousel Request

The owner subsequently requested that the spawned browser navigate carousels and retrieve their images, then requested 6–10 seconds between navigation actions and no other worker wait below 1,000 milliseconds. This authorizes bounded Next/Previous interaction within each queued post, with source restriction stops preserved. The implementation reuses active-frame helper detection, confirms slide transitions and end state, retains partial media, and keeps actual video recording separate. It does not authorize resuming an HTTP 429 stop, importing account cookies, crawling related posts or replaying private APIs. See the [implemented queue contract](../../docs/reference/reference-capture-queue.md#automatic-carousel-navigation-and-pacing).

## December 19 Automatic Playback Recording Request

The owner asked why the agent could not initiate recording, then explicitly requested: “update the code for this so it can be automated.” This expands queued acquisition to automatic recording of the selected rendered video element, replaying from its beginning and attaching successful recordings through the existing worker storage path. It supersedes the earlier manual-only video boundary for queued posts. The browser's native media-element capture stream is used when available; desktop/tab sharing permission is not requested or bypassed. The existing manual permission-based recorder remains a fallback.

Recording remains scoped to queued posts, with existing isolated browsers, sandboxing, identity/access checks, pacing, file and operation limits. Blob/manifest reconstruction, private API replay, account profile import, related-feed crawling and restriction bypass remain outside scope. Successful files retain recorded-playback provenance and partial archive completeness. See [automatic recording](../../docs/reference/reference-capture-queue.md#automatic-playback-recording). Human code review remains pending.

## December 1 Video Download Request

Keily directly requested downloading videos for posts tagged as having video. This expands acquisition to complete CDN video files exposed in the exact selected public post's published JSON. The local batch command retains existing files and owner metadata, skips posts with saved videos and validates decoding, audio when declared and stored checksums. Private API replay, account-cookie import and manifest/segment extraction remain outside this implementation. See [video download contract](../../docs/reference/reference-video-downloads.md). The live batch saved 56 video files across 52 posts with no failures; all 53 marked posts now have saved videos, including one existing video retained. Code review remains pending.

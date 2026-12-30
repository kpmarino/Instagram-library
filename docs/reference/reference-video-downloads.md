# Video File Downloads

Choose **Missing video** in the library archive filter, select posts, and choose **Queue video download**. The capture worker processes this as a video-only job. When a verified public post exposes no published file, the worker tries the existing automatic playback recorder. Matching posts have video evidence from a reel URL, source or retrieval metadata, or a video tag, and have no active archived video.

`npm run capture:videos -- --collection Food` counts matching posts in Food without contacting Instagram. Omit `--collection` to check all collections. Add `--limit 1` to select one post, `--apply` to download and attach missing files, or `--report /private/tmp/video-downloads.json` to write a private per-item result report.

Video downloads require the configured PostgreSQL/S3 services, installed Chrome, Playwright, FFmpeg and FFprobe. Both paths respect the capture/read-only feature policy and share the existing media advisory lock. The command does not start or resume the ordinary capture worker or change queue/pause settings.

Each selected public post opens in a fresh sandboxed Chrome context. Exact-post published JSON supplies unchanged HTTPS CDN video file links, including video children of mixed carousels. Unrelated posts, playback byte segments and unsupported hosts are excluded. Existing source identity and access checks apply. The browser is fresh by default or uses the explicitly enabled app-owned account profile. No personal profile/cookie import, private API replay or DASH manifest extraction is used by file discovery. The browser closes after discovery.

Files are downloaded sequentially with credentials omitted, no redirects or automatic retries, a one-second file gap with 30 seconds between posts in the command and the saved pacing settings in the queue. The existing 64 MiB file, 128 MiB post and 20-asset limits apply. The first source/access/storage failure stops the batch for review. A later explicit invocation skips posts with active saved videos; it does not determine whether a previously partially saved mixed post needs additional videos.

FFprobe checks video dimensions, positive duration and an audio track when the source declares audio. FFmpeg decodes the complete file before storage. A SHA-256 readback verifies the S3 bytes before a `source-video` asset is committed. Existing assets and owner metadata are retained. Item metadata records captured slide positions and durations; archive status remains partial because exposed files do not establish complete source preservation. Database failure can leave an unreferenced deterministic S3 object for a later retry; no existing media is deleted.

The queue records unavailable published video files for review and pauses on access restrictions or local failures.

An age-restricted post can return HTTP 200 and valid post identity while exposing no media to the isolated signed-out browser. Its visible age/account restriction is reported as a blocking access restriction rather than a missing-image failure. Configure an eligible account in the [dedicated capture browser](../how-to/how-to-use-signed-in-capture.md) and explicitly resume/retry to let the existing worker capture accessible media. Account eligibility checks remain in force.

# Video File Downloads

`npm run capture:videos` lists the count of active Instagram posts marked video/mixed by content type, retrieval metadata or a video tag, without source requests. Posts with an active saved video are excluded. `--limit 1` selects one post. Add `--apply` to download and attach missing files; `--report /private/tmp/video-downloads.json` writes a private per-item result report.

The command requires the configured PostgreSQL/S3 services, installed Chrome, Playwright, FFmpeg and FFprobe. It respects the capture/read-only feature policy and shares the existing media advisory lock. It does not start or resume the ordinary capture worker or change queue/pause settings.

Each selected public post opens in a fresh sandboxed Chrome context. Exact-post published JSON supplies unchanged HTTPS CDN video file links, including video children of mixed carousels. Unrelated posts, playback byte segments and unsupported hosts are excluded. Existing source identity and access checks apply. No personal browser profile, cookies, private API replay, DASH manifest extraction or recording is used. The browser closes after discovery.

Files are downloaded sequentially with credentials omitted, no redirects or automatic retries, a one-second file gap and 30 seconds between posts. The existing 64 MiB file, 128 MiB post and 20-asset limits apply. The first source/access/storage failure stops the batch for review. A later explicit invocation skips posts with active saved videos; it does not determine whether a previously partially saved mixed post needs additional videos.

FFprobe checks video dimensions, positive duration and an audio track when the source declares audio. FFmpeg decodes the complete file before storage. A SHA-256 readback verifies the S3 bytes before a `source-video` asset is committed. Existing assets and owner metadata are retained. Item metadata records captured slide positions and durations; archive status remains partial because exposed files do not establish complete source preservation. Database failure can leave an unreferenced deterministic S3 object for a later retry; no existing media is deleted.

The command is a local batch operation; ordinary capture-worker video classification and the manual recording UI are unchanged.

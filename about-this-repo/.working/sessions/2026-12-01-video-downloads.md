# Video Download Verification — December 1, 2026

## Request and Delivery

Keily requested downloading videos for items tagged as having video. Implementation is isolated in `.worktrees/video-downloads` on `codex/video-downloads`, based on `71e9b47`. Local implementation commit: `50acb8f`. No GitHub delivery was performed. Human code review remains pending.

## Observed Results

The existing PostgreSQL and SeaweedFS containers were stopped; both were started with their retained volumes. Initial inspection found 53 active Instagram posts marked video/mixed, with one existing saved video and 52 posts lacking videos.

The one-post pilot and remaining 51-post batch saved 56 MP4 files across 52 posts, totalling 293,899,297 bytes. One mixed carousel supplied five video files. Every downloaded file passed FFprobe track/duration checks, full FFmpeg decoding, an audio-track check when declared by the source, and S3 SHA-256 readback. There were zero failed posts. Final database inspection found all 53 marked posts had active video assets and zero marked posts lacked videos. The existing saved video was retained without revalidation or replacement.

Files are attached to existing library posts as `source-video`. Owner metadata and prior assets are retained. Archive status stays partial; exposed video files do not prove complete preservation of every source rendition or slide. No schema migration was required.

## Checks

All 234 tests in 30 files passed, along with `npm run typecheck`, `npm run build`, `npm run docs:check`, `npm run format:check` and whitespace verification. An exact-post routing-wrapper parsing issue was corrected and covered by regression testing before the batch.

## Runtime and Limits

Downloads used exact-post published JSON from fresh sandboxed Chrome contexts, with unchanged signed CDN file links, no account-profile/cookie import, no private API replay, no playback-segment reconstruction and no manifest extraction. Temporary process-launch exceptions allowed Chrome to run while retaining Chrome's sandbox. The local batch did not start the ordinary capture worker or change queue state: paused remained 0, stop reason remained null and both scheduled timestamps were unchanged.

Private detailed reports remain at `/private/tmp/instagram-video-pilot.json` and `/private/tmp/instagram-video-downloads.json`. Temporary video files were removed after verification/storage. PostgreSQL and media storage remain running. The batch process exited successfully.

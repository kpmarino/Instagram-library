# Capture Instagram Images and Record Playback Locally

## Capture Media Automatically

Open a saved post's details in [the local library](http://127.0.0.1:3000/), then choose **Capture & uploads → Capture from Instagram → Refresh media**. The existing queue worker validates retained full images and, when a video is missing, attempts to play and record the selected video automatically. Collection captures use the same path. Playback takes real time; progress and any remaining issues appear in the capture queue. No screen-sharing picker or browser extension is required for this worker recording.

Supported recordings are saved as recorded playback with available audio tracks, rather than original downloads. The existing byte and operation limits apply. If the player cannot be recorded or finish within those limits, use the manual steps below. See the [queue contract](../reference/reference-capture-queue.md#automatic-playback-recording).

## Capture a Full Carousel

1. Open the saved post's details in [the local library](http://127.0.0.1:3001/), then expand **Capture & uploads → Image capture and video recording**.
2. Open **Settings → Media capture → Instagram browser helper** for the download and setup instructions. Download the browser helper ZIP and extract it into a stable folder. In Chrome's extensions page (or Edge's extensions page), enable Developer mode and use **Load unpacked** to select that folder. Installation and its permission prompt are user actions.
3. In the saved post, choose Connect browser for images & slides and copy its one-post pairing code. It expires after ten minutes; generating a new one replaces the previous code.
4. Open that same Instagram post in Chrome/Edge, invoke **Personal Library — Instagram capture**, paste the code and choose **Capture carousel images**. Keep the popup open.
5. Review the downloaded files, then choose **Attach to paired post**. Return to the library and refresh captured media.

The helper walks only that post, starting from its first slide, and selects full CDN files at the largest size exposed in its rendered image references. It never captures page screenshots. `_9zm2` is a fallback for Next; source markup changes may require a selector update. Unsupported slides, unchanged navigation and access restrictions stop the walk. Closing the popup stops work. Failure requires explicit retry and a new pairing code; no automatic source retry occurs.

If a video is playing, its static cover is absent, or an unfinished video has no exposed slide controls, the helper checks the rendered page every 20 seconds for the cover to appear before advancing. Keep the popup open. If playback is paused or needs a click, choose **Stop**, finish playback in Instagram, then reopen the helper and retry. Clicking outside a Chrome/Edge extension popup closes it and stops capture. Next and Go back are checked initially and again after playback stops, even if a cover was already present. The bounded playback wait described below is not a forced delay on ordinary image slides; unresolved playback leaves capture incomplete.

Video slides contribute static covers, not their video originals. The archive remains partial until you review completeness. Older source previews are hidden automatically when full CDN images arrive; their stored bytes and metadata remain recoverable.

## Record a Video Manually

1. Open the local library in Chrome or Edge and sign in. Open the Instagram post in another tab in that browser.
2. In the saved item's **Capture & uploads → Capture from Instagram → Manual video recording** section, choose **Start recording**.
3. Use the browser's picker to select the Instagram tab and enable tab audio if desired. Then choose the browser’s **Share** button to grant recording access to that tab. This browser-owned label cannot be changed by the app; it does not publish the recording. Screen/window selections are rejected. The app does not request your microphone or camera.
4. Play the post normally in Instagram. Stop recording in the library or stop sharing in the browser.
5. Review the video, confirm that it shows the selected post and choose **Attach recording**, or discard it.

Recordings are re-encoded playback with explicit provenance; controls and audio availability depend on your browser and what was played. Limits are ten minutes or 64 MiB. The Codex in-app browser’s installed-helper and tab-recording execution remain unverified; Chrome/Edge are the intended testing browsers. No playback endpoint or blob stream is extracted.

## Test Public Preview Capture

The worktree preview on port 3001 now accepts live capture. In a saved post, choose **Refresh capture (static images)** to queue only that item. The main library queue shows pause/cooldown/progress state; its worker must be running:

```bash
npm run db:migrate
npm run browser:package
npm run dev -- --port 3001
# In another terminal, from the same worktree and .env:
npm run capture:worker
```

One job at a time, post pacing and collection cooldown remain enforced. The worker now renders the selected post in an isolated Chrome context before reading its image links. Chrome must be installed. The worker navigates the post carousel automatically; use the helper for manual review if navigation remains incomplete. `PREVIEW_ONLY` is no longer a capture-disabling setting. The primary worktree/database are separate from the preview database.

## Refresh One or Several Posts

Use an item’s three-dot menu → **Refresh capture**, or select items and choose **Refresh capture selected** from the filter-row actions menu. This queues static images and video covers directly through the app; no extension is required. Refresh first validates retained uncropped images without a date cutoff. When retrieval is needed, the worker renders the post, downloads its exposed CDN files and retains asset identifiers and owner metadata. Queue pauses and source restriction stops still apply. Downloads are stored unchanged, without app resizing or cropping.

The worker clicks through the rendered carousel and waits 6–10 seconds after each navigation action. A stalled carousel or source restriction can still require review. For missing slides, use the separate **Capture full carousel with helper** card action or **Capture full carousels with helper** selection action. This opens the manual browser-assisted flow. Choose **Connect browser for images & slides**, copy the fresh code into the helper, walk all slides, review and attach. For several posts, finish attaching each one before choosing **Next post after attaching**. This optional flow rejects known cropped CDN variants and requires reaching the last slide; signed URLs are never altered.

Video recording remains a separate user-started browser permission flow. Static covers can be captured directly even when the post contains video.

The library opens in infinite scrolling mode. Choose **Numbered pages** in Browse mode when page navigation is preferred.

## Manage Stored Captures

Open a saved item’s media viewer and use the persistent three-dot menu beside a capture to **Hide capture**, **Archive capture** or **Restore to gallery**. Hidden and archived files are excluded from gallery thumbnails and active file counts. Enable **Manage hidden and archived captures** to inspect retained files and restore them. These actions change database visibility; they do not delete storage objects, modify Instagram saves or remove the library item. An explicitly restored preview stays visible on subsequent captures.

## Browser Documentation

Chrome documents [temporary activeTab access](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and [extension-origin network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests). Browser tab recording uses [getDisplayMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) and [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), with user permission and explicit review.

Track granted, required and revoked access in the [local permissions register](../runbooks/runbook-local-permissions.md).

## Delayed Video Covers and Recovery

Helper 0.1.4 checks the already rendered post every 20 seconds when video playback or a missing cover delays slide navigation. It first checks for an image immediately inside the Video player element, then other images in the same slide and the video poster. It never reloads the page or starts playback for you. Keep the popup open and finish playback normally. A loaded duration gets 40 seconds of grace, with a one-minute minimum and a 30-minute application bound; an unknown duration gets the 30-minute bound. Stop remains available. Closing the popup abandons the attempt; nothing uploads until review and Attach.

These checks capture images and video covers, not video files. For an actual video, use Capture & uploads → Record video in the object's details, select its playing tab in the browser's sharing picker and enable audio if wanted. The picker labels belong to the browser. Tab recording captures the tab, so avoid overlays. captureStream integration is still a separate unverified experiment.

The staged run report in Settings → Activity log identifies affected object UUIDs and links to original posts and Capture & uploads or Record video. Retry selected issues is explicit and uses normal configured pacing. Unknown post types are available through the Unknown type filter; Video includes known video/mixed posts, while Non-video requires image-only evidence. Merely seeing images in initial public HTML does not establish absence of video.

## Worker Browser Requirement

Normal queue capture now reads a rendered page and navigates its carousel automatically; a helper installation is not required. Install Chrome before starting the worker. The worker uses a temporary, isolated browser context and does not sign into Instagram or read your personal browser profile. Set `CAPTURE_BROWSER_CHANNEL=msedge` to use an installed Microsoft Edge instead. If using Playwright's own Chromium, install it with `npx playwright install chromium` and set `CAPTURE_BROWSER_CHANNEL=chromium` for the worker. Keep the browser sandbox enabled.

A missing browser pauses capture with a local setup error. Login walls, challenges and rate limits still require review. Resume retains existing queue positions; retry a completed run's selected failures to process them again. No automatic rerun is performed when the worker is updated.

## Queue Carousel Pauses

The worker spawns its own headless browser; no manually opened Instagram tab is needed. It rewinds to the first slide, follows Next, collects exposed full image links and closes the browser after the post. It waits a random 6–10 seconds after every Next/Previous click, then checks the new slide at one-second intervals. Other explicit worker waits are at least one second, including the gap between CDN file downloads. A ten-minute operation limit accommodates larger paced carousels. Video covers are collected as images; actual video recording remains separate.

A successful image-only walk no longer asks for routine manual carousel review. Missing controls/images or an incomplete walk still produce a report. Rate-limit stops remain paused for owner review; neither these delays nor updating the worker resumes them.

The optional packaged helper is now version 0.1.6 and also uses random 6–10-second carousel navigation pauses. Its existing 2.5-second file gap and 20-second video-cover checks remain in place. Reload the unpacked extension after extracting the new ZIP if you use the manual helper; this is separate from normal worker capture.

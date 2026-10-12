# Capture Instagram Images and Record Playback Locally

## Capture a Full Carousel

1. Open the saved post's details in [the local library](http://127.0.0.1:3001/), then expand **Capture from Instagram**.
2. Download the browser helper ZIP and extract it into a stable folder. In Chrome's extensions page (or Edge's extensions page), enable Developer mode and use **Load unpacked** to select that folder. Installation and its permission prompt are user actions.
3. In the saved post, generate and copy its one-post pairing code. It expires after ten minutes; generating a new one replaces the previous code.
4. Open that same Instagram post in Chrome/Edge, invoke **Personal Library — Instagram capture**, paste the code and choose **Capture carousel images**. Keep the popup open.
5. Review the downloaded files, then choose **Attach to paired post**. Return to the library and refresh captured media.

The helper walks only that post, starting from its first slide, and selects full CDN files at the largest size exposed in its rendered image references. It never captures page screenshots. `_9zm2` is a fallback for Next; source markup changes may require a selector update. Unsupported slides, unchanged navigation and access restrictions stop the walk. Closing the popup stops work. Failure requires explicit retry and a new pairing code; no automatic source retry occurs.

Video slides contribute static covers, not their video originals. The archive remains partial until you review completeness. Older previews remain stored; clean CDN images take precedence for the card preview.

## Record a Video

1. Open the local library in Chrome or Edge and sign in. Open the Instagram post in another tab in that browser.
2. In the saved item's **Capture from Instagram** section, choose **Choose Instagram tab & record**.
3. Use the browser's picker to select the Instagram tab and enable tab audio if desired. Screen/window selections are rejected. The app does not request your microphone or camera.
4. Play the post normally in Instagram. Stop recording in the library or stop sharing in the browser.
5. Review the video, confirm that it shows the selected post and choose **Attach recording**, or discard it.

Recordings are re-encoded playback with explicit provenance; controls and audio availability depend on your browser and what was played. Limits are ten minutes or 64 MiB. The Codex in-app browser may not support tab recording; Chrome/Edge are the intended testing browsers. No playback endpoint or blob stream is extracted.

## Test Public Preview Capture

The worktree preview on port 3001 now accepts live capture. In a saved post, choose **Queue public preview of this post** to queue only that item. The main library queue shows pause/cooldown/progress state; its worker must be running:

```bash
npm run db:migrate
npm run browser:package
npm run dev -- --port 3001
# In another terminal, from the same worktree and .env:
npm run capture:worker
```

One job at a time, post pacing and collection cooldown remain enforced. Public server HTML may provide only an Open Graph preview; use the browser helper for the rendered carousel. `PREVIEW_ONLY` is no longer a capture-disabling setting. The primary worktree/database are separate from the preview database.

## Browser Documentation

Chrome documents [temporary activeTab access](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) and [extension-origin network requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests). Browser tab recording uses [getDisplayMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia) and [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), with user permission and explicit review.

# Browser Capture Contracts

## Pairing

Owner-authenticated same-origin JSON `POST /api/library` accepts `action: "browser-pair"` and `input: {itemId}` for an existing, non-deleted Instagram post. Local HTTP loopback origins are supported. The response contains a JSON pairing string with endpoint, token and post URL plus expiresAt. Tokens are stored only as SHA-256 hashes, expire after ten minutes, are scoped to one item and consumed atomically before upload. New codes replace older codes for that item.

`POST /api/browser-capture` uses `Authorization: Bearer <pairing-token>` and multipart `files`/`sourceInfo`, with no login cookie. Same-origin or Chrome-extension-origin requests are accepted; OPTIONS exposes only the relevant upload headers/method. Token scope determines the destination item, irrespective of URL query values. A token does not authorize reading assets or metadata. Invalid/expired/used tokens return 401, unsupported origin returns 403 and malformed/different-post source details return 400. Existing media limits, checksum deduplication and capture locking apply. Upload failures consume the code and require an explicit fresh pairing step.

## Source Details and Provenance

`sourceInfo` retains url, optional creator, caption, capturedAt, method, completeness and restriction. Methods are browser-selected, browser-cdn and recorded-playback. Completeness remains visible-only. Browser-cdn uploads require ordered assets with URL, zero-based slide (0–19), and image/video-cover kind, matching the uploaded file count. Source URLs must be HTTPS on supported Instagram CDNs without credentials or custom ports. visitedSlides and reachedEnd describe traversal, not full-media completeness.

CDN files receive source-image role and originalUrl, and are preferred over earlier previews for the card. Duplicate CDN files can upgrade this provenance while preserving stored bytes and owner edits. Recorded uploads must contain supported video bytes and use recorded-playback role; empty recording captions/creators preserve existing attribution. Images under browser-cdn must contain supported image bytes. Captures remain partial. Media listing includes role so the viewer labels CDN files and recorded playback.

## Helper and Packaging

The helper is sourced in `extensions/instagram-capture/`. `npm run browser:package` creates ignored `public/browser-helper.zip`; production prebuild packages it automatically. The helper uses activeTab/scripting and specific CDN/loopback host permissions, without persistent Instagram page or cookie access. It downloads raw CDN bytes, without cropping/resizing or screenshot overlays, using the largest exposed image reference. No account credentials, network manifests or private application state are inspected.

Only an actual video element belonging to the selected media frame can trigger a video wait. A labelled player wrapper alone cannot. When that video is playing without Next controls, or has no supported cover image or poster yet, carousel capture checks the rendered DOM every 20 seconds for the loaded duration plus 40 seconds (one-minute minimum, 30-minute application bound; unknown duration uses 30 minutes), before advancing. A newly exposed CDN image is retained as a video cover, even if the video element has disappeared after playback. It never starts playback. Covers already available are captured immediately unless playback/navigation is still unresolved. The helper checks Next/Go back initially, polls playback state and rechecks both controls after playback stops, including when the cover existed before playback. Newly appearing controls are allowed; a changed identifiable slide still stops capture. Stop, a changed post/identified slide, and access restrictions abort the wait; a timeout leaves traversal incomplete and prevents forced attachment.

Chrome/Edge installation and real-tab recording permission remain user-operated. Keily reports that the helper is installed in the in-app browser. Installed-popup execution is not yet verified through the available agent controls; page automation does not expose an extension launcher. Chrome/Edge remain the documented setup path. Recording support depends on the browser. See the [capture guide](../how-to/how-to-capture-instagram-in-browser.md).

## Capture Management

Owner `asset-edit` mutations accept `visibility: active | hidden | archived`; the compatibility boolean `disabled` cannot be supplied with visibility. Default item counts, thumbnails and media list/stream requests exclude disabled files. Owner-authorized `GET /api/media?item=…&includeDisabled=1` lists all retained captures, and the same query flag on an asset request permits inspection. Disabled media requests without the flag return 404. The flag never bypasses owner authentication.

Full CDN ingestion hides superseded previews rather than deleting them. Duplicate source-image ingestion preserves explicit owner-hidden, owner-archived or restored state. The viewer exposes these states through an always-visible capture menu and a management checkbox.

## Forced Full Refresh

Pairing input optionally sets `forceRefresh`; it is included in the helper code. The helper requests CDN bytes with `cache: no-store`, rewinds and walks the carousel, and refuses forced attachment if the end was not reached. Browser-CDN uploads with `forceRefresh: true` require `reachedEnd: true` and reject known `stp` crop transforms. Signed references are never rewritten to invent image variants. Storage writes preserve the received bytes; identical hashes rewrite the existing object key and return a `refreshed` count. Asset identifiers, owner workflow/alt text and visibility decisions are retained. Known previews are superseded through the existing visibility service.

Library individual/selected refresh actions use direct static capture. Separately labelled full-carousel helper actions open this manual per-post browser flow. Public-preview retrieval remains separately labelled and can be incomplete or cropped by the publisher. No server-rendered browser, logged-in extraction or unattended carousel traversal is added.

Track granted, required and revoked access in the [local permissions register](../runbooks/runbook-local-permissions.md).

## Static Image Transform Selection

Helper 0.1.5 accepts unchanged Instagram CDN image URLs such as `stp=dst-jpg_e35_tt6` and `stp=dst-jpegr_e35_tt6`. It rejects explicit crop transforms and all `sWxH`/`pWxH` size transforms, including `s150x150`, `s640x640` and larger renditions. Every repeated `stp` parameter is checked. The transform is a quality signal, not proof that an image belongs to the selected post; selection remains confined to the post/active slide. A video cover may be injected alongside its player in the same slide, so the helper first checks the immediate image child and then the slide frame as well as the player itself.

A video cover without an explicit size transform can still have limited pixel dimensions. The application preserves the exposed signed URL and actual bytes; it does not fabricate a larger file by removing query parameters. Ordinary image refresh still reads initial HTML. Its discovery groups post-bound image identities across preloads, page images and matching embedded post/carousel data; see the [queue contract](reference-capture-queue.md#image-discovery-and-renditions). It does not render JavaScript.

## Static Images versus Video Waits

Helper 0.1.4 chooses the active media anchor before resolving its same-slide player/video. A video in a different slide cannot force the selected static image into a playback wait. A supported static image returns immediately even inside a labelled player wrapper if no actual video element exists. A ready cover plus Next also advances without waiting for playback. A paused unfinished video with a ready cover and no Next returns an incomplete result promptly, retaining that cover for review rather than waiting for playback that cannot finish on its own. A paused video whose cover is still loading receives only a bounded one-minute DOM wait. Actual playback without Next retains the duration-based 20-second polling described above.

This logic is separate from the public-HTML worker, which does not run timers for video playback or render a page. The legacy initial-HTML missing-image stop therefore indicates a queued source issue, not a video wait.

## Navigation Pacing — Helper 0.1.6

The packaged helper now waits a fresh random 6–10 seconds after each Next/Previous click. Its existing 2.5-second file-download gap and 20-second video-cover checks remain unchanged; no explicit helper wait is below one second. Permissions and one-post pairing are unchanged. Download/extract the updated helper and reload the unpacked extension to use it; rebuilding the ZIP does not update an already loaded extension. Normal queue capture uses its own spawned browser and does not require this helper reload.

## Shared DOM Reader — Helper 0.1.7

The shared post reader recognizes plural `/reels/` URLs and exposes scoped, line-preserving rendered captions. The queue worker uses the shared reader's bounded reveal/play activation described in the [queue contract](reference-capture-queue.md#playback-controls-and-rendered-captions). The extension's capture/recording actions remain user-operated; updating the package does not install or reload the extension.

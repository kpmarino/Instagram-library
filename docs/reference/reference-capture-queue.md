# Capture Queue Reference

## Scope and Completeness

Bulk add automatically schedules eligible Instagram links for unattended capture. The owner can also start capture for All items, Unfiled or a named collection. The import request performs no source requests; the existing worker downloads images and records video after claiming the durable queue entry. Add link and the ingestion API remain record-only. The capture worker renders selected public Instagram post pages in an isolated Chrome context, then downloads their exposed metadata and media. By default it uses a fresh signed-out context. The owner can explicitly enable an app-owned signed-in profile for the same selected-post workflow; it does not call private APIs or traverse Saved feeds. It reads images and exact-post carousel data exposed after rendering, without guaranteeing complete carousel data. Each post remains one SavedItem. Public preview capture remains partial; inspect the original before deleting its Instagram save.

The connector imports no account credentials, cookies or personal browser profile. Anonymous page cookies exist only in its temporary context and are discarded at close. It validates post identity, redirects and Instagram/CDN HTTPS hosts. It verifies Open Graph post identity, discovers image renditions in the rendered document, then downloads selected files sequentially with credentials omitted and the existing personal-archive user agent. A logical post operation can involve several HTTP requests. Post pacing supports fixed or random configured delays; it does not simulate human behavior. No proxy rotation or restriction bypass is implemented. Pauses limit activity; they cannot guarantee permission or prevent restrictions.

## Durable Queue

Migration 0002 adds `capture_queue`, `capture_jobs` and `capture_job_items`. Jobs snapshot up to 250 currently non-archived items in the selected scope; at most 100 queued/active jobs are permitted. Later bulk imports create or fill queued import jobs without changing an active job’s snapshot. Other ingestion paths still require an explicit capture action. Duplicate open scopes return the existing job. Jobs run FIFO, with at most one active job enforced by a database index.

The singleton control row stores pause state, stop reason and next eligible collection/post timestamps. Job states are queued, active, completed and cancelled. Per-post states are queued, awaiting_capture, captured and skipped. Awaiting capture is the worker's durable in-flight claim; an explicit resume retries that post with checksum deduplication.

Posts default to a 30-second fixed gap after completion. Settings → Media capture allows a fixed duration or random whole-second range (1–3,600 seconds). The sampled next eligible timestamp is persisted once; polling/restarts do not resample it. Settings → Media capture and the queue control share a persisted collection pause. Presets are 10, 20 (default) and 30 minutes; custom values accept whole minutes from 10 through 1,440. Changes apply to newly queued jobs, including single-post previews; existing jobs and cooldown timestamps are unchanged. The gap starts when the current collection finishes or its active job is cancelled, rather than when it was queued. Restarting the worker preserves timestamps and progress.

A process-lifetime PostgreSQL advisory lock permits one worker. Source/storage capture shares a transaction advisory lock with manual uploads, so another upload cannot overlap a source operation. The worker polls only the local database every ten seconds while idle. A running operation may finish after Pause. Actual image-request access denial or rate limits, login requirements, challenges and local database/storage failure stop the queue. Page-resource error statuses alone are logged without stopping acquisition. Ordinary missing/unavailable/incomplete media is recorded and skipped, retaining normal pacing. No automatic source retry occurs; Resume is an explicit owner action after review. Successful assets from a partial source/storage failure remain usable.

## Internal API

Authenticated `GET /api/library?view=queue` returns control, up to 100 jobs (pending first), the current post, server time and mode `unattended-public`. Mutating JSON `POST /api/library` actions require the same Origin and existing 32 KiB body limit:

| Action                        | Payload                                                                  |
| ----------------------------- | ------------------------------------------------------------------------ |
| `queue-capture`               | `input: {scope: "all" or "unfiled" or UUID, cooldownMinutes?: 10–1,440}` |
| `queue-pause`, `queue-resume` | No input                                                                 |
| `queue-cancel`                | `input: {id}`                                                            |
| `queue-next`                  | No input; advances only when eligible                                    |
| `queue-finish-post`           | `input: {jobId, itemId, outcome: "captured" or "skipped"}`               |
| `queue-block`                 | `input: {reason, detail?}`; bounded supported stop reason                |

The UI queues, pauses, resumes and cancels. The worker claims/finishes posts. A captured outcome requires stored media. Queue controls serialize under a transaction advisory lock.

## Operation and Resources

Start PostgreSQL and private S3 storage, apply migrations, then run the app from the configured worktree. `npm run dev` starts the worker after the server begins listening:

```bash
npm run db:up
npm run media:up
npm run db:migrate
npm run dev
```

Keep the app running and the computer awake. To run the worker separately, use `npm run capture:worker` from the same worktree. This is a local process, with no operating-system service or cloud deployment configured. It uses the existing server-only database/S3 environment variables and requires Chrome, or another installed Playwright Chromium channel selected with `CAPTURE_BROWSER_CHANNEL`. An empty queue causes no Instagram requests.

Each operation has a ten-minute source/storage deadline, including paced carousel navigation. HTML is bounded to 3 MiB; media to 64 MiB per file and 128 MiB total. At most 20 archived assets belong to an item. SHA-256 deduplicates bytes; private S3 keys are deterministic. Database/storage failure can leave unreferenced objects, as described in [Media Capture](reference-media-capture.md). Owner titles, notes, save dates and memberships survive capture; existing creator/caption are preserved. Object cleanup remains deferred.

## Saved Pause Preference

`app_settings.preferences.capturePauseMinutes` stores the default in existing JSONB. Migration 0016 expands the job cooldown constraint to 10–1,440 minutes without changing existing jobs. Queue reads return `cooldownMinutes`, and queue creation snapshots the saved preference if no explicit override is supplied. `settings-save` accepts `capturePauseMinutes` alone to atomically merge that field without resetting theme, accessibility or AI settings. The Settings page saves this preference with its normal Save settings action; the queue control uses Save pause. These settings never start source capture.

## Refresh Selected Posts

Library card and selected-item Refresh capture actions use the direct public-page queue. Optional full carousel review uses the manual browser flow described in the [capture guide](../how-to/how-to-capture-instagram-in-browser.md). Requests use `queue-capture` with either a scope or `ids` (1–250 UUIDs), and `refresh: true`. Refresh includes previously complete Instagram posts, excludes Trash and non-Instagram objects, retains media and owner metadata, and uses the saved pause. A single selected post uses its existing item scope; multiple posts use a stable hash of the sorted unique selection to deduplicate repeated pending requests. New refresh jobs follow the same FIFO, post pacing, collection cooldown and stop-on-restriction rules. They use the same capture runtime and enabled dedicated account profile as bulk capture; source eligibility and existing carousel/video limits still apply.

## Direct Static Refresh Restored

Library Refresh capture and Refresh capture selected again queue direct static images/video covers through the worker, without browser-helper installation. Migration 0018 adds `capture_jobs.force_refresh`; refresh requests snapshot this flag, and matching pending jobs are upgraded to forced mode without changing their cooldown. The worker first validates retained uncropped images as described below. When source retrieval is needed, forced mode rewrites checksum-identical files under existing object keys, preserving asset identity, alt text, workflow and visibility. Rendered-CDN duplicates can upgrade provenance. Public HTML completeness remains unconfirmed; a separately labelled helper action is available for missing carousel slides.

## Object Pacing Settings

`app_settings.preferences.postDelay` stores mode fixed/random, seconds and minSeconds/maxSeconds. Missing preferences resolve to fixed 30 seconds with a 10–60-second random range. Configuration affects subsequent completion scheduling; an already scheduled deadline is preserved. Queue UI displays seconds for short waits. Worker polling may start a capture slightly after its eligible time. These controls govern spacing only; source restriction stops and sequential capture remain unchanged.

## Per-Download Pacing Override

Capture start, individual refresh and selected refresh offer Use download pacing, checked by default and reset to checked after successfully queuing a download. Migration 0019 stores `capture_jobs.pacing_enabled` (true for existing jobs). An unchecked new job skips its own object and collection delays while preserving previously scheduled waits, sequential work and access-restriction stops. Repeated requests for an already pending scope reuse that job; cancel and requeue to change its pacing choice.

## Current Log and Activity History

The visible log lists queued/running captures. Once idle it shows only the latest result. Starting or refreshing a capture clears older finished rows immediately; Settings → Activity log retains the 100 most recent completed/cancelled jobs independently of the pending-job limit. It includes queued time, name, progress and outcome. Older records remain in PostgreSQL. Queue reads return history alongside jobs; no schema migration or record deletion is required.

Activity history lives on `/settings?section=activity`, with result, processed count and queued time. The queue panel links to that page and displays only current capture progress. Refresh activity reloads the saved records; this page has no settings-save action.

## Selected Count versus Eligible Count

The URL parser recognizes both bare and username-prefixed Instagram posts. Migration 0020 repairs legacy classification. Selected refresh reports excluded non-Instagram/removed items instead of silently implying every selection was queued, and job labels distinguish requested versus eligible counts. Previously completed jobs are not rerun by the repair. Explicit Refresh capture can queue complete Instagram posts again.

## Display Order and Live Progress

Explicit selected IDs retain their supplied order in immutable job-item positions. Select all uses the gallery’s pinned-first sort and filters, including items beyond the loaded page. Individual selection follows the displayed card order. Collection Start capture snapshots the current gallery sort; later sorting, metadata edits and captures do not reorder an existing job. Pending-job deduplication still compares the same selection set and never replaces its positions.

The library polls its local queue every five seconds. The collapsed queue header separates captured, need-attention and pending counts, with direct cancellation. Active progress identifies the object UUID without a caption/title. When progress changes, owner-authenticated `items-read` requests refresh loaded card metadata in batches of at most 250 IDs. These reads make no Instagram requests and preserve card positions, selection and scroll. Thumbnail URLs include the item update timestamp to refresh byte-identical asset IDs after forced capture. This keeps all loaded infinite-scroll pages current rather than refreshing only the most recent page.

## Cropped Sources and Carousel Limits

Public-page capture rejects CDN image URLs with explicit `stp` crop or size transforms, including `s640x640`, `s1080x1350` and `p1440x1440`. It filters exposed alternatives before selecting one allowed rendition per image and requests HTML/media with `cache: no-store`. It never rewrites signatures, invents larger URL variants or resizes received bytes. If only a cropped preview is exposed, capture skips that object before downloading it and records browser recovery in its run report. A small uncropped reference may still be the largest file exposed; this is not proof of original resolution.

The worker runs page JavaScript and navigates the selected post with Next and Go back/Previous controls, including the `_9zm2` fallback. It records visited slides and whether it reached the end. Missing or stalled controls leave an explicit incomplete result. Captured/processed job counts describe post operations, not a verified count of carousel slides. Whole stored images now fit inside gallery cards without a CSS crop; existing cropped bytes remain cropped until replaced. The worker opens and closes one context per attempted post. By default it is isolated and signed out; when explicitly enabled, the same app-owned profile persists account state across those contexts. There is no continuously open collection browser runner.

## Queue Recovery and Manual Overrides

This behavior is active in the local preview after the owner-approved October 14 activation. That activation preserved the existing paused run; later explicit queue operations determine its current state. Migrations 0021 and 0022 add a typed stop-category column, per-object JSONB issue reports and retry lineage. Existing paused reasons have no category and conservatively require review. No migration resumes jobs or erases diagnostics.

Ordinary typed missing-media, source-unavailable, incomplete and video-needed outcomes persist an issue and finish the object as skipped. Successful, skipped and pending counts are distinct. Covers without a video file are not counted as successful video capture. Exposed carousel images are retained, but unconfirmed remaining slides generate an issue. Restrictions and local failures retain the awaiting object and pause. If report/debug persistence itself fails, the worker stops rather than silently continuing. Partially stored files remain; unreferenced storage objects may require later cleanup after a database rollback.

Authenticated queue reads include report rows for affected objects in the current/history jobs. Each contains job/object UUIDs, source URL, ordinal position, outcome, bounded reason, category, recovery path and recorded timestamp. Reports are accessible inside the queue's latest completed-run summary and Settings → Activity log. Retry selected issues creates/reuses an explicit new queue job with original report order, refresh enabled, original pacing/cooldown and retry_of lineage. It preserves previous reports, owner metadata and files. No automatic retry loop exists. A job must be completed/cancelled before its report can be retried.

Cancel refresh remains visible while the panel is collapsed; expanded jobs retain direct cancellation. An in-flight post may finish before cancellation obtains the job lock. The UI displays Cancelling after current object and retained files. Pending counts on a cancelled job describe work not attempted.

Manual pauses have Resume now; app pacing delays have Skip wait. Both atomically clear current post/collection waits while retaining future pacing preferences. The shared capture lock rejects an override during actual capture. Reload retains the new eligibility. Source restriction/local failure stops instead require Resume after review, which preserves existing timestamps. Legacy untyped stops also require review. These actions never bypass access controls.

Additional authenticated actions:

| Action           | Payload             | Result                                         |
| ---------------- | ------------------- | ---------------------------------------------- |
| queue-resume-now | No input            | Clear manual pause and current waits           |
| queue-skip-wait  | No input            | Clear one app-imposed wait, only when unpaused |
| queue-retry      | input: {jobId, ids} | Retry selected recorded issues in report order |

All existing capture-file and sequential processing limits continue to apply. [Requirements and acceptance](../../about-this-repo/planning/24_CAPTURE_QUEUE_RECOVERY_AND_MANUAL_CONTROL.md) record the delivery gate and actual review state.

## Image Discovery and Renditions

`selectInstagramImages` in `src/services/media/instagram-images.ts` groups image renditions by HTTPS origin plus pathname; query parameters are excluded only for identity comparison. Selection retains the exact exposed signed URL. It reads image preloads (`href` and `imagesrcset`), `img` references (`src` and `srcset`), and inert JSON supplied in the same HTML document. The parser itself does not execute scripts or make requests. The worker supplies its rendered document; the HTTP-only parser remains available for fixtures. Neither component traverses feeds or manually replays private API requests.

Only JSON media records whose `code` or `shortcode` exactly matches the verified post may introduce image identities. Their `image_versions2.candidates`, display references, `carousel_media` and sidecar nodes seed one group per slide in source order. Other JSON references and preloads may supply renditions of those known images; unrelated records cannot introduce images. Existing article/player images also seed groups. Outside article, a `main img` must match a known identity or the verified Open Graph image identity. A matching image can anchor sibling images within its carousel list; linked recommendation tiles and profile images are excluded.

Open Graph identifies the first image when no richer source is available. Its cropped/sized variant is not itself an acceptable fallback. All candidates for each image are inspected, rejecting every explicit crop or `sWxH`/`pWxH` size transform in any `stp` parameter. Among acceptable references, the largest reported width is preferred. Missing transformations are not proof of original resolution. Missing slide renditions produce a recoverable `missing-media` issue while keeping successfully downloaded assets. Carousel captures still require completeness review.

## Retry Missing Images

For a completed or cancelled run, expand its Run report, select affected objects, and choose Retry selected issues. The existing authenticated `queue-retry` action creates a forced-refresh job in report order, preserves pacing/cooldown and retained files, and deduplicates the same pending selection. It does not change the queue pause or clear source restrictions. An active worker may process a newly queued job when the queue is unpaused.

The local debug command offers an image-only preview and explicit apply step. Run it from the configured worktree; `--job` is the run UUID shown in capture diagnostics:

```bash
npm run capture:retry-images -- --job <run-uuid>
npm run capture:retry-images -- --job <run-uuid> --apply
```

The first command reads the database without writing or making source requests. It lists unresolved skipped `missing-media` issues with image recovery, excluding Trash and non-Instagram items. `--apply` passes only that selection through the existing retry service. It never cancels an unfinished run, resumes a queue or overrides a wait. Finish or explicitly cancel the original run before using retries. Files, owner annotations and the original report are retained. Direct database access makes this a local administration tool; it is not exposed as a new HTTP endpoint.

## Retained Images and Deleted Posts

Every worker attempt, including forced refresh and selected report retries, checks existing assets before requesting Instagram. Reuse has no capture-date cutoff. An active `source-image` must have an acceptable uncropped CDN reference and stored bytes that match its recorded length and SHA-256 and expose image dimensions. CDN expiry parameters are not used to expire locally stored bytes. Previews, disabled assets, known crops, missing objects and invalid bytes cannot satisfy reuse. Storage outages remain blocking local failures; missing objects may be reacquired.

A valid retained image set satisfies the image step without a new source request or storage rewrite. Owner metadata and file identity remain unchanged. Known incomplete carousels still attempt source retrieval; a missing-media response then reports retained images and remaining slides rather than claiming no image was saved. A completed browser carousel can satisfy that completeness check only when all recorded images validate. Retained covers do not satisfy actual video recovery. These checks preserve the public-preview completeness boundary; they do not claim an entire Instagram post was archived.

An Instagram post-page HTTP 404/410 or a visible deleted/unavailable page message without post identity is skipped with no retry issue or attention count. CDN file failures and other source failures retain their existing categories. Login, challenge, image-download rate-limit and storage failures still pause. Skipped totals include ignored posts, and normal job pacing still applies. No owner post or retained media is deleted. Earlier run reports remain historical; loading this update does not rerun already processed entries or resume a paused queue.

## Rendered Page Acquisition

The owner explicitly corrected the worker on October 16: queued acquisition must read the rendered page rather than only its initial HTML. `captureQueueTick` now defaults to `downloadRenderedPost`. Retained-image validation runs first. When retrieval is needed, `renderInstagramPost` launches headless Chrome through Playwright with the Chromium sandbox enabled and a new, nonpersistent context. `CAPTURE_BROWSER_CHANNEL` defaults to `chrome`; `msedge` can use an installed Edge, or `chromium` an installed Playwright Chromium. Missing browser/runtime support is a blocking local failure; the worker does not silently fall back to initial HTML.

The reader waits for the browser load event (document and load-blocking resources, bounded to 30 seconds), then checks rendered post media every 1,000 milliseconds for at most 30 seconds. A shell or usable Open Graph card without matching post media does not satisfy readiness. A usable image set must stay unchanged for one second; known missing renditions continue waiting until the render deadline. A remaining partial image set can still be saved with its issue. The whole operation has a ten-minute deadline, including up to eight minutes for carousel navigation; media limits, the shared PostgreSQL capture lock, job pacing and sequential downloads are retained. The browser and temporary context close on success, failure and cancellation.

Only the selected post may be the top-level document. Page resources are restricted to Instagram/CDN HTTPS hosts; off-post navigation, popups and child-frame navigation are blocked. Video streams and fonts are not fetched by the renderer. Normal JavaScript page requests may load post data; the application does not manually replay private APIs, import login state, bypass challenges or follow related posts. Page HTTP error responses are logged without stopping acquisition by status alone. Actual login/challenge pages and identity changes still prevent capture of the selected post. A failed image download remains a capture error. Deleted pages remain ignored skips. Waiting is DOM polling within one navigation, not automatic source retry.

`publicCapture.method` records `rendered-page` and diagnostics include browser-rendered selection evidence. Initial-HTML fixture parsing continues to identify itself separately. Signed file URLs remain unchanged and stored bytes are not cropped or resized. Carousel completeness is recorded from traversal; incomplete walks and actual video remain explicit recovery boundaries. Existing reports are historical; worker activation does not requeue processed failures or change pause state.

## Automatic Carousel Navigation and Pacing

The owner requested that the worker spawn a browser, click through the post's carousel and retrieve its images. After rendered-page readiness, `readRenderedCarousel` uses the existing helper's active-frame DOM detector in the isolated browser. Source-independent traversal lives in `src/domain/media/carousel.ts`. It rewinds with Go back/Previous when necessary, then follows Next within the selected post for at most 20 slides. Hidden/offscreen siblings and unrelated post controls do not identify the active slide. The worker records links during traversal, then closes its browser/context before downloading files sequentially. Recording each slide preserves links even if earlier slide DOM is recycled. Full links can come directly from the active image's references or matching exact-post renditions discovered in the document; signed query strings are unchanged.

Each Next or Previous click is followed by a separately sampled 6,000–10,000-millisecond pause. Afterward the reader polls at 1,000-millisecond intervals for a changed slide with a stable full image link. The ordinary stable interval is at least 1,000 milliseconds; missing end controls get a 2,000-millisecond settling window. When more slides are known, missing controls are checked through the per-slide deadline of 10 seconds. The walk is bounded to eight minutes, and the source/storage operation to ten minutes. Sequential CDN file downloads have a 1,000-millisecond gap. All explicit production worker waits are at least one second. Existing post/collection pacing remains separate; sampled navigation pauses do not alter preferences or scheduled queue times. These are workload controls, not an assertion that Instagram permits or will not throttle capture.

Snapshots verify source identity and restrictions before/after navigation. Repeated/unchanged slides, missing full images, loops, early disappearance of controls, the 20-slide cap and timeout produce explicit incomplete results while retaining available image links and previously archived files. Byte downloads remain deduplicated. Distinct slide positions can share the same file; that file is downloaded once. A confirmed image-only end clears stale missing-slide flags and allows later runs to reuse the validated stored image set rather than render it again.

`sourceMetadata.carouselWalk` records ordered image/video-cover references, visited count, end state and reason. A completed walk clears `carouselNeedsBrowser`; a generic remaining-carousel warning is no longer emitted after a successful traversal. The archive still remains partial rather than claiming complete source preservation. Video detection requires an actual active-frame video element; a labelled wrapper alone is an image. Covers with available Next controls advance without starting playback. A cover is not an original video, and an unfinished terminal video with unknown remaining controls stays incomplete. The worker attempts automatic playback recording; manual recording remains the fallback. See Automatic Playback Recording below.

HTTP 429 from page resources is diagnostic evidence and does not stop the queue by itself. Missing images, failed image retrieval, incomplete traversal, actual login/challenge pages and local failures still produce capture issues. A pacing change or worker activation does not clear an existing restriction or automatically rerun failed objects.

## Browser Failure Diagnostics

When detailed diagnostics are enabled, rendered capture records the main-document status and failed-response URL, resource type, HTTP method and Retry-After header. Page responses, including 401/403/429 subrequests, are diagnostic only: after the load event, acquisition succeeds or fails from actual image discovery, traversal and file retrieval. Deleted main documents remain ignored skips. The worker also records up to ten console warnings/errors/page exceptions and ten allowed-host request failures. Message lengths are bounded and URL queries, credentials and common authorization/token forms are redacted; request bodies, account cookies and arbitrary response headers are not logged. Critical failed responses and the final capture result remain in a capped trace even when image-discovery events fill it.

A successful main document and a failing JavaScript subrequest can coexist. The diagnostic does not establish whether that subrequest is optional or why a separate existing browser session succeeds. The owner explicitly authorized continuing after page-resource HTTP 429 responses when the page finishes loading. This change does not resume the queue or suppress failures when retrieving the actual image files.

## Local Completeness Audit and Selected Refresh

`npm run capture:audit -- --report /private/tmp/capture-audit.json` audits active Instagram items using PostgreSQL and retained S3 files only. It makes no Instagram request. It verifies each active image's byte length, SHA-256 and decodable pixel dimensions. Storage outages abort the audit instead of marking all files missing. Add `--backfill` to save measured width/height for valid retained images; this does not recapture the source.

Repair reasons include cropped-preview-only/no validated full image, missing/corrupt files, incomplete carousel traversal, known missing slides and missing video recordings. A small pixel size alone is not a failure. Completed traversal may legitimately contain repeated files; a successful walk avoids comparing distinct-file counts to slide counts. Owner-hidden-only objects, Trash and posts with a recorded deleted-source outcome are excluded. This is an evidence-based completeness check; matching dimensions do not prove that the image visually matches the source.

Add `--apply` to queue only repair candidates not already queued or awaiting capture in an open job. Existing pending repairs remain in their current runs. New refresh selections use the existing queue service in batches of at most 250, retaining pacing, stored files and owner metadata. Already validated complete captures are not selected. A missing video alone is listed for user-initiated recording rather than queued for an image-only repair. Applying never changes the queue pause or cancels a run; an already unpaused worker may process the selection. The worker rechecks retained images and known incomplete-carousel evidence before source acquisition, so successful prior images remain reusable without a date cutoff.

The media list API also returns `width`, `height` and `byteSize` for individual assets.

## Retrieval Type from Active Media

The worker classifies retrieval from the helper's selected active frame after the page load event. A visible same-frame video is sufficient rendered-media evidence even when it has a blob source and no poster. A video-labelled wrapper, hidden video or unrelated frame is not evidence of active video. Exact post identity, source-host checks and access restrictions still apply; a metadata-only image shell does not satisfy readiness.

Traversal records `carouselWalk.videoSlides` and `imageSlides` separately from downloaded assets. A confirmed video slide can have no image/cover asset and still advance through Next with the existing 6–10-second pause. Static image slides without an uncropped image remain incomplete. Without a reliable frame change, the walk stops rather than assuming that Next succeeded. Unknown terminal video controls remain an explicit video-recovery boundary; a standalone Reel is treated as a single video object. Its cover does not become still-image slide evidence; observed carousel controls and later still slides take precedence over the URL form.

`source_metadata.retrieval` records `objectType` (image, carousel, video, mixed or unknown), `imageMethod`, `videoMethod`, optional-cover method, observed slide positions, carousel traversal and completion. The video method is playback recording; queued attempts now use automatic media-element recording when supported, with manual recording as fallback. A video-only object may legitimately have no downloadable image; its type/metadata are saved and any remaining recording issue stays explicit. Available cover links may still be downloaded. The stored `content_type` remains image/video/mixed; an image carousel is distinguished by the retrieval plan and carousel metadata. Current active-media classification replaces stale image-only metadata.

These changes affect subsequent retrievals. Loading the update does not rewrite historical reports, start a new run or change pause/pacing state.

## Current Attention versus Historical Issues

Report reads reconcile old issues against active, nonempty media records and later successful captures. Image recovery requires an uncropped source-image reference; video recovery requires an actual video asset. A later video upload also resolves an older video issue. Cropped previews and covers do not satisfy video recovery. This uses retained asset metadata/provenance, not a fresh physical storage audit on every report request.

Derived resolution affects attention counts and retry eligibility, including image-repair selection. Original run outcomes and recorded issue evidence remain unchanged. An issue newer than the completion evidence remains actionable. Explicitly recorded resolutions remain authoritative.

## Playback Controls and Rendered Captions

The rendered worker supports both `/reel/` and `/reels/` post routes, retaining the singular canonical URL. After verifying post identity and access state, it can activate the selected media up to twice: reveal the player, then press its visible play control. An already playing video is left playing. Existing navigation and queue pacing remain in force.

Captions are read from visible semantic elements in the selected post, preserving line breaks and nested hashtag text. This avoids depending on generated CSS class names. Signed CDN links, including regional `cdninstagram.com` hosts, retain their original query strings. Blob-backed playback can use the automatic recording path below when the browser exposes a recordable media stream; this does not reconstruct segmented video or count a cover as a saved video.

## Automatic Playback Recording

The worker now attempts recording for actual active video slides during each queued post. `recordPlayback` uses the selected video element's native `captureStream()` and MediaRecorder, with normal browser playback requests allowed on existing permitted hosts. It does not invoke getDisplayMedia, capture another tab/the desktop, import an account profile, fetch a blob address outside its page, or reconstruct media segments. Browser security/CORS/codec failures remain failures with manual recording recovery.

The selected player is paused, rewound to zero, set to normal speed with looping disabled, then played and recorded through its end before the worker advances. A recorded video is distinct from its optional cover. The recorder includes exposed audio tracks and records their presence in metadata; audio presence is not proof of audible source content. An unsupported/unknown duration, insufficient remaining time, encoding failure, changed player/source, playback jump, 15-second stall, source restriction, byte limit or operation abort prevents that recording from being accepted as completed. Existing cover files and successful earlier slides remain retained where the normal queue policy permits.

Some signed-in reels place an unlabelled video and its overlaid cover in separate
wrappers. Active-media selection can associate them when their visible bounds
overlap by at least 90% of the smaller element and each contains the other's
center. This fallback cannot cross carousel list items or labelled player
ownership. Offscreen/clipped media still fails the existing visibility checks;
an exposed cover alone remains insufficient evidence of a saved video.

The recording end listener runs in the capture phase so the native end position
is checked before normal page handlers rewind the player for replay. This keeps
the existing near-end duration check; an early ended event is still rejected.

Limits remain 64 MiB per file, 128 MiB per post, 20 stored assets, the eight-minute traversal budget and ten-minute overall operation budget. Recording uses real playback time; long videos may need the manual recorder. Production polling remains at least one second. File types are checked from their bytes. Successfully recorded files use the `recorded-playback` asset role, their post URL as provenance, and `sourceMetadata.playbackRecording` with automatic/complete flags plus per-slide duration, audio presence and failure reasons. Whole-source completeness remains partial.

A valid retained cover no longer skips acquisition when the actual video is missing. Previously processed video-needed issues are not silently requeued by a code update; explicitly selected retries use the new path. The existing manual tab recorder is unchanged and still uses the browser's permission picker and owner review. `npm run test:recording` runs sandboxed, fixture-only playback/encoding tests without screen, camera or microphone capture.

## Dedicated Account Profile

The optional local profile is shared by published-file discovery and rendered recording through `capture-profile.server.ts`. Setup pauses the queue and opens a dedicated native Chrome window; after manual sign-in and close/Finish, subsequent bulk/manual queue operations reuse that profile. The setup/status API is authenticated, same-origin and loopback/development only. Profile storage is private local browser data, with only mode/status booleans exposed to the UI. Chrome retains its sandbox and native exclusive profile lock. Active setup, invalid configuration or profile startup failure stops locally; expired/ineligible source access remains a restriction stop. No automatic fallback exports or transfers account state. See [setup and revocation](../how-to/how-to-use-signed-in-capture.md).

# Media Capture and Viewing

## Implemented Acquisition Path

The Media action on a saved item attaches owner-selected local files to that item and displays its ordered images/videos. A separately started unattended worker can now retrieve selected public Instagram previews through the [capture queue](reference-capture-queue.md). It uses no account cookies and does not crawl feeds or collections. A separately authorized browser-assisted test captured one visible Instagram image and its source details; the import path is documented below. Bulk paste remains URL-only.

One explicit submission is one logical capture, accepting several files in a single multipart request. S3 writes happen sequentially. A PostgreSQL transaction advisory lock, shared by all application processes using the same database, permits one capture at a time. A competing request receives 409; it is not queued or automatically retried.

## HTTP Contract

All operations require a valid owner session. Responses use private/no-store caching. POST also requires the exact same Origin as the request URL.

| Request                       | Result                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `GET /api/media?item=<UUID>`  | Archive status and ordered asset IDs, MIME types, positions and byte sizes                                      |
| `POST /api/media?item=<UUID>` | Multipart `files` entries plus optional `expectedCount`; saved/duplicate/failed counts, status and total assets |
| `GET /api/media?asset=<UUID>` | Authenticated object stream with MIME type, nosniff and optional single byte range                              |

Bucket names, keys and S3 credentials are not returned to the browser. The server streams from the configured object store. Video playback uses controls with no autoplay and `preload="none"`. Images load from the private library endpoint, never the original source.

## Resource and Format Limits

Up to 20 distinct assets per saved item, 20 selected files per submission, 64 MiB per file and 128 MiB of file data per submission. The streaming multipart reader permits an additional 64 KiB of multipart overhead. Upload body reading has a two-minute deadline; S3 upload calls share a one-minute operation deadline. S3 requests have automatic retries disabled. These are local resource limits, not safe Instagram collection rates.

Supported signatures are JPEG, PNG, GIF, WebP, common MP4/QuickTime-container brands and WebM. The server checks file headers rather than trusting names or browser MIME claims; this is not full codec decoding or malware scanning. SVG, HTML and unknown signatures are rejected before storage. A recognized container may still contain a codec the browser cannot play; Open media provides access to the original file.

## Identity, Order and Completeness

SHA-256 of the file bytes determines identity within an item. Repeated bytes are stored once and preserve existing order. New assets append in selection order; the dialog lets the owner move selected files up/down before submitting. Existing title, notes, saved date and source URL are untouched. Reordering/deleting already stored assets is not implemented.

Without an expected total the item is partial, even when all selected files succeed. `expectedCount` means the owner has checked the original post and supplied its total number of distinct media files. Matching that count marks it archived; it is an owner-confirmed count, not independently verified source completeness. Failed object writes produce partial when some assets exist and failed when none exist. Previously stored assets remain usable. Identical-file retries of an already complete item preserve its status.

Object storage and PostgreSQL cannot commit atomically. Database failure aborts that metadata transaction and may leave unreferenced objects; deterministic per-item hash keys make retries reuse those objects. Automated orphan cleanup and object deletion policy remain deferred. No destructive cleanup runs on user media.

## Local S3-Compatible Storage

SeaweedFS 4.48 runs through the optional Compose `media` profile, with a persistent `library-media` volume. Only S3 port 8333 is published, on loopback. Setup generates private credentials in ignored `.env` and preserves existing nonempty values. The container refuses to start without credentials; the bucket is not anonymous-readable.

```bash
npm run media:setup
npm run media:up
npm run dev
```

| Server variable              | Purpose                                                       |
| ---------------------------- | ------------------------------------------------------------- |
| `MEDIA_S3_ENDPOINT`          | S3-compatible endpoint; local default `http://127.0.0.1:8333` |
| `MEDIA_S3_BUCKET`            | Private archive bucket                                        |
| `MEDIA_S3_REGION`            | Signing region; local default `us-east-1`                     |
| `MEDIA_S3_ACCESS_KEY_ID`     | Server-only access key                                        |
| `MEDIA_S3_SECRET_ACCESS_KEY` | Server-only secret                                            |

These are development settings, not a production provider decision. Production needs storage/transport policies, backups, lifecycle decisions and resource review. Existing asset metadata schema is reused; no migration was needed.

## Verification

`npm test`, `npm run typecheck`, `npm run build`, `npm run docs:check` and `npm run format:check` are required. The integration smoke uses disposable fixtures against the local PostgreSQL and S3 services and cleans up only those fixtures:

```bash
node --env-file=.env --import tsx scripts/smoke-media.ts
```

## Browser-Selected Source Details

Multipart uploads may include a `sourceInfo` JSON string with `url`, `creator`, `caption`, ISO `capturedAt`, `method: "browser-selected"`, `completeness: "visible-only"` and optional `restriction: "none" | "sign-in-prompt"`. The validator accepts Instagram post/reel/TV URLs with or without a username prefix and requires the captured post ID to match the saved item. Unknown fields, credentials, foreign hosts and claims of complete capture are rejected.

Source creator/caption and capture provenance are stored separately from owner title/notes. Source imports remain partial regardless of expectedCount because full post completeness was not verified. No publication date is inferred from comment timestamps. The library displays a private archived image preview, creator and caption, and search includes source creator/caption. The viewer links back to the original source. There is no automatic unsave action.

Current limitation: a browser agent downloaded the displayed image and passed its file and observed metadata to this endpoint for the single-post test. A user-operated browser helper and reviewed recording are now implemented; see [browser capture](reference-browser-capture.md). The separately started public-preview capture button is documented in the [queue contract](reference-capture-queue.md). This test is evidence of capture feasibility, not a completed collection importer.

## Public Metadata and Reel Covers

Public capture maps a verified source/submitted URL to creator, strips recognized Instagram description wrappers from the caption and stores display name/date text/Open Graph originals as provenance. It fills the first-caption-line title only when no owner title exists, preserves owner overrides and classifies Reel content as video even when only an image is available. Browser-selected capture also fills title and content type. Hashtags derive from the caption and owner hashtags; card menus offer exact or substring-similar matches across the library.

Public/browser-selected image files are previews. An Instagram JPEG cover is not a captured video and remains partial. See [Video Capture Options](../../about-this-repo/planning/22_INSTAGRAM_VIDEO_CAPTURE_OPTIONS.md) for a review-only proposal; recording is now implemented after user acceptance; blob extraction remains unimplemented.

Browser-cdn captures retain source URLs/slide order and take precedence for static card previews. Recorded playback is labeled separately. SourceInfo now accepts optional creator plus browser-cdn/recorded-playback methods and ordered CDN asset metadata; see [the updated contract](reference-browser-capture.md).

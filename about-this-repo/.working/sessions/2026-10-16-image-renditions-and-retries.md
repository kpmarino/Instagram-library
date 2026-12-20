# Image Rendition Discovery and Failed-Image Retries

## Scope and Findings

The owner requested a fix after inspecting rendered HTML for five missing-image failures. Open Graph exposed a cropped/sized first-image rendition, while preloads and rendered media exposed acceptable alternatives. Two carousel documents also contained exact-post embedded JSON for five and seven slides. This authorizes improving the existing public-document parser and providing a local administration retry option; it does not start a capture or add browser rendering to the worker.

## Implementation

Image discovery is isolated in `src/services/media/instagram-images.ts`. It compares origin plus pathname for image identity, groups source-provided renditions per slide, and retains signed queries unchanged. Candidate sources include preloads, page images and inert JSON. Exact post codes/shortcodes gate JSON slide identities; unrelated posts and linked recommendation tiles cannot introduce images. Article/player image discovery remains supported, and a matching main image can anchor its carousel list.

The domain validator and helper 0.1.5 reject all explicit crop and size transforms, including larger `s640x640`/`p1440x1440` variants and repeated `stp` parameters. Missing slide originals retain a recoverable issue even when other slide files are saved. No schema change is required. The legacy `rendered-cdn` metadata label is retained for source-image provenance compatibility; it is not evidence that the worker rendered a browser page.

The existing Run report supports selected retries. The additional `capture:retry-images` command defaults to a read-only list of unresolved skipped image-recovery `missing-media` issues. Only `--apply` invokes the existing retry service; pacing, cooldown, pause/restrictions, owner metadata and retained files are preserved. The original run must be completed or cancelled. No new HTTP endpoint is exposed.

## Verification

- 169 tests pass across 21 files, including rendition discovery, explicit resizing, exact-post/carousel grouping, signed-reference preservation, unrelated-source exclusion, partial slide outcomes, read-only retry planning, deduplicated enqueue order and preservation of paused/restricted state and annotations.
- Typecheck, production build, documentation checks, formatting and Git whitespace checks pass.
- Offline replay of the five saved browser documents selects 1, 1, 5, 7 and 1 acceptable images. Removing rendered `main`/`article` elements while retaining the same preloads and JSON produces the same counts. This is a diagnostic replay, not proof that a new initial HTTP response contains the same data.
- The retry CLI help runs without a database. A read-only preview against the configured local PostgreSQL database lists 52 unresolved missing-image failures from the completed 106-post refresh. No apply operation or source request was performed against owner data.
- Local configuration is copied exclusively into an ignored mode-600 `.env` from the existing color-workspace settings; existing configuration is not overwritten or printed.

## Runtime and Review

The pre-start database check found no queued/active jobs and no holder of the capture-worker advisory lock. Starting the updated worker with an empty queue performs only local polling; queue state remains unchanged. The development preview uses the queue-recovery source. Installed browser-helper reload and fresh source/media download acceptance remain unverified. This work is local and pending human review; no GitHub delivery is requested.

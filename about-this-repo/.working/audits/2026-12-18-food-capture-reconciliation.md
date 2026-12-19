# Food Capture and Activity Reconciliation

- Project: Instagram Library
- Owner: Keily
- Status: Local implementation and verification; human review pending
- Last Updated: 2026-12-18

## Request and Initial Evidence

The owner reported stale activity attention entries and missing Food media, and supplied the visible Press to play control and split caption markup. Live local inspection found 196 Food items with no assets, captions or prior capture attempts. No open capture run existed before this task queued Food.

The historical report contained 211 issue entries. Comparing later successful captures and active media metadata resolved 203 entries in the read view, leaving eight historical issue entries (which can refer to the same post across runs). The latest 89-post run changed from 53 historical skipped outcomes to four currently actionable issues, with 49 resolved. Original records were not rewritten.

## Source and Saved Results

An existing signed-in browser and a separate public page both exposed the Eggnog Chai Reel at `DgxTACQB6oE`. Clicking its player revealed Press to play; clicking that control started playback. Video used a blob URL. Instagram redirected the signed-in view to plural `/reels/`, which the earlier identity matcher rejected. Captions used nested spans, line breaks and hashtag links.

The isolated sandboxed capture browser retrieved an unchanged uncropped cover reference from a regional Instagram CDN host and read the rendered recipe. After the fix, Food job `031ca1d6-00fb-495a-80a7-24a6ec99f02e` was queued with existing pacing and saved covers and captions for the first six posts. The Eggnog Chai caption contained 822 characters and began with the recipe, without the creator/time wrapper. Masala Chai retained its recipe line breaks. These are covers, not saved video recordings. The remaining Food queue was still running at this checkpoint; full-collection completion was not verified.

The worker retains its isolated browser, Chromium sandbox, source-identity checks, queue pacing and access-stop behavior. No account cookies were imported. No video manifests, segments or private APIs were reconstructed or requested directly. Regional CDN suffix support already existed; signed query strings remain unchanged.

## Verification

- `npm test`: 264 tests passed across 33 files. Typecheck and production build passed.
- Unit/integration coverage includes plural routes, caption identity, two-stage activation, preserving already playing video, later full-image/video completion, cropped previews, newer failures and resolved retry exclusion.
- All 24 fixture-served real-browser scenarios passed, including the new staged playback and split-caption fixture. Those fixture requests did not contact Instagram.
- Live Activity showed four actionable / 49 resolved entries for the latest historical run. Show resolved displayed historical issues without retry checkboxes. Desktop and 390-pixel mobile screenshots were inspected; controls wrapped within the report.
- The local app was restarted. The updated helper package is version 0.1.7; an installed extension was not reloaded automatically.
- Final live checkpoint: eight Food posts had captions and active cover assets, zero video assets, and 188 posts remained pending. The queue was active and unpaused. Gallery previews for Eggnog Chai, Masala Chai and Butter were visually verified.

See the [queue reference](../../../docs/reference/reference-capture-queue.md#current-attention-versus-historical-issues) for the read-time resolution contract. Asset metadata reconciliation is not a physical byte audit of every stored file.

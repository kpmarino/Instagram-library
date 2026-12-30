# Use the Local Library

## Start and Sign In

From the repository checkout:

```bash
npm ci
npm run local:setup
npm run auth:setup
npm run db:up
npm run db:migrate
npm run dev
```

Open `http://127.0.0.1:3000/`. Read the private password locally with `cat .local-login`, then enter it at Sign in. Do not paste credentials into chat or commit them. Setup preserves existing environment configuration and never prints the password. The generated password file is mode 600 and ignored by Git.

If Colima is stopped, start your native runtime first; see [Local Development Runbook](../runbooks/runbook-local-development.md). The database volume is shared across worktrees through the stable Compose project name.

## Browse Your Library

The home page is your Library. Choose Library in the header to return to the newest saved links and clear any search or pagination. Open a saved URL to view the original source in a separate tab. Choose **Details** beside a saved link to view attached files or add images and videos you already have. If a library URL no longer resolves, choose **Back to the library** on the missing-page screen.

## Capture and Annotate

Choose Add link. Enter an HTTP(S) URL, an optional title and notes, then Save link. Duplicate captures show a notice and keep your existing title and notes. Choose Edit to update them explicitly. Search matches title, notes or canonical URL; Numbered pages show your current page and total, with ellipses for longer ranges. Choose Infinite scrolling in Browse mode to append cards as you scroll, or use Load more.

Captured URLs do not automatically fetch media. The Details action attaches local files; choose Start capture to separately queue public Instagram previews.

## Reset Local Login

Stop the dev server. Remove the `OWNER_PASSWORD_HASH` line from `.env`, remove `.local-login`, then run `npm run auth:setup`. Revoke existing sessions before restarting:

```bash
docker compose -p instagram-library exec db psql -U library -d library -c 'DELETE FROM owner_sessions;'
```

This signs out every browser but leaves saved links intact. Retain `.env` file permissions at 600. A missing generated password file cannot be recovered from its hash; reset it using these steps.

## Bulk Add Extracted Links

Choose Bulk add. Paste one URL per line, then Import links. The app accepts plain URLs, bullet or numbered lists, Markdown links such as `[Post](https://www.instagram.com/p/ABC/)`, and angle-bracket URLs. Remove headings, prose, code fences and multiple URLs on the same line from AI output; these are reported as invalid entries. Markdown labels are not imported as titles.

Paste up to 10,000 nonblank entries and 2,000,000 characters. The preview shows valid/invalid counts and the number of queued blocks. Import links sends up to 100 valid URLs per block, one block at a time; very long links use smaller blocks automatically. Blank lines are ignored. Existing titles, notes and collection placements are kept.

Keep this dialog open while importing. Progress shows completed and remaining blocks. If a request fails, Resume import retries the interrupted block and continues with the rest; completed blocks are retained. Closing or reloading discards the unsent queue, while links already saved remain in the library. You can safely paste the original list again if needed.

Results combine all blocks, labelled Saved, Already saved, Invalid or Failed with the original pasted line numbers. Use Previous results / Next results to browse 100 results per page.

Choose View library after import to close the results and browse your saved links. Choose Edit list to correct invalid lines. Retry failed links prepares a list containing only failed URLs; choose Import links to submit it. Each URL saves independently, so earlier successful entries remain saved if a later one fails. Repeating a batch after an interruption is safe: duplicates preserve existing data.

Bulk add automatically queues Instagram media capture as links are saved. The result for each link shows whether capture was queued, was already pending, is disabled, or needs review of an earlier attempt. Downloads and video recordings continue after the import dialog closes; track actual captured/attention/pending counts in the media capture queue. Existing pauses and Instagram access restrictions still apply.

AI extraction takes place in your own external tool. The app does not access that AI. Its separate capture worker fetches eligible queued source posts and archives their available media.

## Attach and View Media

Run `npm run media:setup` and `npm run media:up` from the repository checkout, then restart the dev server. Choose Details beside a saved post, expand **Capture & uploads**, select its images and videos, and adjust the upload order with Up/Down. Choose Attach media. New files append to that same post; duplicate bytes are kept once.

Enter the total number of files only if you checked the entire original post. Without this confirmation the archive remains partial. The media slider displays videos first, then images in capture order. Videos have playback controls. Close the viewer with the close button or Escape. This flow makes no Instagram requests; it requires files you supply. See [Media Reference](../reference/reference-media-capture.md) for supported formats and limits.

## View the Tested Instagram Capture

The saved `swaggy_nailbox` post with ID `DdpyCRfAWhg` has archived preview images and its observed creator/caption. Search that post ID or creator and choose Details. The preview and image are served from local archive storage. Choose Open original on Instagram to inspect the post or manually remove its save there; the library does not unsave posts. This capture is partial, so check the full original post before relying on it as a complete backup.

## Organize Collections and Filter Hashtags

Choose New collection, type a name such as Nails in Collection, and leave the field or press Enter to save and select it. Choose Done to close; Done also waits for any pending save. Select its name in the collection navigation to browse it. All items shows your complete library; Unfiled shows posts without a collection.

Choose Move on a card, select a collection and confirm Move. You can also create a destination in that dialog. Choose Unfiled to remove its collection placement. Move keeps the post's media, source information, notes and saved date together.

During Bulk add, open Collection to scroll existing names or type to search. To create one, enter a new name and leave the field, press Enter, or choose its Create option. The saved collection is selected automatically. Import links waits if that save is still in progress; if saving fails, correct the name and retry. An exact name match reuses the existing collection, including differences in letter case. Clear the field or choose Unfiled (no collection) for no membership. If a saved collection is actually named Unfiled, typing that name selects the saved collection. Press Escape while editing to restore the previous choice. New links are filed there. Already-saved links retain their previous collection placement; use Move if you want to change it explicitly. Creating a collection saves it immediately, even if you cancel the batch.

Use Filter by hashtag to match hashtags from captured captions. It combines with the selected collection and search. A link with no captured caption will not have source hashtags yet. Hashtags do not assign a collection automatically.

Browse each post’s media directly in its gallery card or choose **Details** for a larger viewer. Use the arrows, the left and right arrow keys when focused on the slider, or a horizontal swipe. The gallery expands to four cards per row at 1536 CSS pixels and five at 1792 CSS pixels. The viewer shows the caption, hashtags and notes alongside the media at wider viewport sizes and below it on smaller screens. Choose **Edit** to change post metadata or **Capture & uploads** to manage the selected file. These local collections are independent of Instagram Saved collections.

In **Edit post**, use **Add link** under **Related links** for websites, stores, or social profiles. Enter a web URL and an optional label. Select **Show in Quick View** on one link to display it next to **Original post** in the Details viewer. Clear the selection or remove the selected link to hide it. Choose **Save changes** to apply your edits.

## Retry incomplete captures

Open a collection such as **Food** and choose **Incomplete posts** in the archive filter. Check individual cards or choose **Select all** to select every matching post in the collection, then choose **Queue redownload**.

Choose **Missing video** to find posts with video evidence and no active archived video. Select the posts and choose **Queue video download**. The capture worker tries to save published video files and reports items that need attention in the Capture Queue. See [Video File Downloads](../reference/reference-video-downloads.md) for requirements and limits.

## Collection Menu and Unattended Downloads

Choose the three dots beside a collection to rename, pin, quick add links, move its items or delete the group. Delete group only keeps posts and media in the library. Move items places all members in the chosen collection or Unfiled and leaves the source group empty. Quick add opens Bulk add with that collection selected.

`npm run dev` starts the worker with the app. Keep the app running and the computer awake. You can also start the worker separately with `npm run capture:worker` from the same worktree. Select a collection (or All items/Unfiled), choose the collection pause (default 20 minutes), then Start capture. Import alone saves links without downloading. Each queued group is a snapshot; queue another run for links added afterward.

The worker captures one public post at a time, waits at least one minute between posts and 10–30 minutes after a collection finishes. Pause stops new work; an in-progress capture may finish. Cancel removes that queued job. If access or storage fails, review the displayed stop reason before choosing Resume. There is no automatic source retry.

Public previews remain partial: private/login-required posts and full carousels may be unavailable. Inspect the original before removing its Instagram save. No pause setting guarantees protection from restrictions. See [Queue Reference](../reference/reference-capture-queue.md) for exact limits.

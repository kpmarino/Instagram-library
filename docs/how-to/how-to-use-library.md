# Use the Local Library

## Start and Sign In

From the UI implementation worktree:

```bash
cd /Users/KevinM/Projects/instagram-library/.worktrees/instagram-post-test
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

The home page is your Library. Choose Library in the header to return to the newest saved links and clear any search or pagination. Open a saved URL to view the original source in a separate tab. Choose Media beside a saved link to view attached files or add images/videos you already have.

## Capture and Annotate

Choose Add link. Enter an HTTP(S) URL, an optional title and notes, then Save link. Duplicate captures show a notice and keep your existing title and notes. Choose Edit to update them explicitly. Search matches title, notes or canonical URL; Previous/Next browse additional pages.

Captured URLs do not automatically fetch media. The Media action attaches local files; automatic Instagram retrieval is not implemented.

## Reset Local Login

Stop the dev server. Remove the `OWNER_PASSWORD_HASH` line from `.env`, remove `.local-login`, then run `npm run auth:setup`. Revoke existing sessions before restarting:

```bash
docker compose -p instagram-library exec db psql -U library -d library -c 'DELETE FROM owner_sessions;'
```

This signs out every browser but leaves saved links intact. Retain `.env` file permissions at 600. A missing generated password file cannot be recovered from its hash; reset it using these steps.

## Bulk Add Extracted Links

Choose Bulk add. Paste one URL per line, then Import links. The app accepts plain URLs, bullet or numbered lists, Markdown links such as `[Post](https://www.instagram.com/p/ABC/)`, and angle-bracket URLs. Remove headings, prose, code fences and multiple URLs on the same line from AI output; these are reported as invalid entries. Markdown labels are not imported as titles.

A batch can contain up to 100 nonblank entries and 20,000 characters, within the endpoint's 32 KiB UTF-8 JSON body limit. Blank lines are ignored. The preview shows valid and invalid counts. Each result is labelled Saved, Already saved, Invalid or Failed with its original line number. Existing titles and notes are kept.

Choose View library after import to close the results and browse your saved links. Choose Edit list to correct invalid lines. Retry failed links prepares a list containing only failed URLs; choose Import links to submit it. Each URL saves independently, so earlier successful entries remain saved if a later one fails. Repeating a batch after an interruption is safe: duplicates preserve existing data.

AI extraction takes place in your own external tool. The app does not access that AI, fetch source pages or download media.

## Attach and View Media

Run `npm run media:setup` and `npm run media:up` in the media implementation worktree, then restart the dev server. Choose Media beside a saved post, select its images/videos, and adjust the upload order with Up/Down. Choose Attach media. New files append to that same post; duplicate bytes are kept once.

Enter the total number of files only if you checked the entire original post. Without this confirmation the archive remains partial. Images display in order and videos have playback controls. Back to library closes the viewer. This flow makes no Instagram requests; it requires files you supply. See [Media Reference](../reference/reference-media-capture.md) for supported formats and limits.

## View the Tested Instagram Capture

The saved `swaggy_nailbox` post with ID `DdpyCRfAWhg` now has one archived image and its observed creator/caption. Search that post ID or creator and choose Media. The preview and image are served from local archive storage. Choose Open original on Instagram to inspect the post or manually remove its save there; the library does not unsave posts. This capture is partial, so check the full original post before relying on it as a complete backup.

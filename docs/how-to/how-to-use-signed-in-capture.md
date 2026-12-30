# Use a Dedicated Instagram Capture Account

## Set Up the Local Browser

1. Open Settings → Media capture in the local app.
2. Choose **Open Instagram sign-in**. This pauses the media queue. If a post is
   currently using the dedicated browser, let it finish before trying again.
3. Sign into an eligible Instagram account in the separate Chrome window.
   Complete any account verification yourself. This browser does not inherit the
   built-in browser's login or your normal Chrome profile.
4. Return to Settings and choose **Finish sign-in**, or close the dedicated browser.
   Finish sign-in closes only the setup process owned by this app server. If the
   app restarted during setup, close the dedicated window manually instead.
5. Check that Settings shows **Dedicated profile enabled**. This means a profile
   was saved, not that every Instagram post is accessible.
6. Resume the media queue from the library. For past completed failures, open
   Settings → Activity log and explicitly retry the affected posts.

Bulk imports still save links and durable queue entries together. The existing
worker now uses the enabled dedicated profile for both published video-file
discovery and rendered image/video recording. No manual per-post helper action is
needed when the account and source permit the queued capture.

## Renew or Stop Using the Session

If Instagram requires login again or shows a challenge/access warning, the queue
pauses with its current object retained. Open the sign-in browser, complete the
required account steps, finish setup and explicitly resume. The app does not
automatically retry restrictions or bypass age/account eligibility.

Choose **Use signed-out capture** to use fresh isolated contexts for subsequent
posts. The saved profile remains on this computer so **Use saved profile** can
enable it again. To remove Instagram access from the profile itself, open its
browser and sign out there. Mode changes save immediately; existing in-flight
captures may finish. Pacing controls still use Save settings.

## Local Storage and Requirements

The app creates its own profile under the primary checkout's ignored
`.local-tools/capture-browser/instagram-profile/`. It keeps the parent/profile
directories private to the current OS user and writes its non-secret mode/status
files with owner-only permissions. Chrome owns its session storage; the app does
not export cookies, copy personal browser data, put credentials in PostgreSQL/S3,
or send them to the client bundle. Keep this directory outside cloud sync and out
of backups shared with others. It must not be served as a public asset directory.

Setup controls require the owner session and same-origin POST protection and are
available only in the loopback local/development app. Production/remote browser
setup is intentionally unavailable. Read-only, editing and capture controls still
gate setup; an authenticated local owner may finish an already open setup window
even if capture has since been disabled.

Chrome and native process launch must be available. Chrome's own sandbox stays
enabled. Native profile locking prevents the login window and worker from opening
the same profile concurrently; a conflict is a local stop, not a signed-out
fallback. Use the installed capture browser channel consistently with its profile.

For terminal setup, run `npm run capture:login` from the configured checkout. It
also pauses that checkout's configured queue and waits for the browser to close.
`CAPTURE_BROWSER_STATE_DIR` may select a dedicated empty local directory, with a
separate app-owned `instagram-profile` child. Existing unrelated directories and
symbolic-link profile directories are rejected. Do not point it at a personal
browser profile.

Existing per-file/post byte, duration, carousel and operation limits still apply.
Saving a session does not prove account eligibility, source availability or full
batch completeness. Verify the capture report and archived playback before
relying on a post as backed up.

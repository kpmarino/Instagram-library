# Restricted Reel Queue Verification

## Reproduction

After the owner completed manual sign-in in the dedicated profile, Settings
reported that profile enabled and no open setup window. A single-post Refresh
capture for `DBKVgLDycfc` was submitted and resumed through the app UI. Its durable
queue job `59e02ac9-c42d-4b00-ad1c-b30a637b2fe3` used the dedicated browser, passed
source access/identity checks and saved a cover, but finished with `video-needed`.
No video was archived by that attempt.

Bounded live player diagnostics showed the selected 89.1-second blob-backed reel
playing inside the viewport. The DOM selector reported no active video because
the cover and video used different unlabelled nested wrappers. No credentials or
account cookies were exported or printed.

## Change

Keep the existing frame ownership checks and permit a geometric match for
unlabelled layers sharing the same visible frame. Require 90% overlap of the
smaller rectangle and mutual center containment; reject different carousel list
items or labelled player owners. No navigation/access, size, playback or queue
policy is relaxed. No UI, schema or dependency change is involved.

The new Chrome fixture failed against main with `videoPresent: false`. Its
positive case now selects and records the layered video; a negative case keeps
overlapping elements in separate carousel list items distinct. Live queue result,
final checks and review state are recorded with delivery and the PR.

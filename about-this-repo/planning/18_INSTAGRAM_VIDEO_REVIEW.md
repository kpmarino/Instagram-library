# Instagram Video Acquisition Review

**Project:** Instagram Library
**Owner:** Kevin
**Status:** Proposal only; awaiting Kevin's review
**Last Updated:** 2026-10-11

## Request and Evidence

Kevin reported that posts containing video are archived without video and explicitly requested analysis/options without implementation. The primary local archive had 29 image assets and zero video assets when inspected during his running capture test. This is a point-in-time count, not a completed test result.

The existing connector reads only public Open Graph og:video, og:video:secure_url and og:image values, validates their post/host identity and downloads exposed files sequentially. It does not enumerate carousel children, execute Instagram's player, inspect private JSON endpoints or assemble streaming segments. A public page with only og:image therefore produces a cover/preview image and partial status even when Instagram's interactive post includes video. This code limitation is confirmed; which delivery mechanism is used by a specific missing video has not been inspected or bypassed.

The source connector is unchanged by this feature work. Trash/local-image exclusion and preview guards affect queue lifecycle only; no video discovery, source API or account access was added. Existing supplied-file MP4/WebM attachment/playback still works.

## Reviewable Options

| Option                                          | Fit and boundary                                                                                   | Required review/input                                                                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Owner supplies a downloaded original/video      | Existing local-file attachment groups it under the same post with zero Instagram calls by this app | Obtain the file through a creator-provided/download-enabled route; check it is the full selected post                                 |
| Native Instagram Download when offered          | Potential user-operated route for creator-enabled Reels; import the resulting file afterward       | Confirm availability for the actual post/account in the app; this review could not independently verify current Help Center rules     |
| Creator-provided original/media share           | Captures the permitted original supplied to the owner, without scraping                            | Available creator/source files and retention permission                                                                               |
| Official API for a managed professional account | Supported provider integration may return eligible media/children under its real permissions       | Account type, app registration/permissions, current endpoint and media-field verification; not a promised Saved-collection downloader |
| Live embed or Open original                     | Retains viewing access without claiming a permanent video backup                                   | Verify current embed/provider requirements; playback can disappear                                                                    |
| Logged-in browser handoff or player extraction  | May expose media beyond public metadata, but browser automation is still automated collection      | Separate scope/terms review; no cookie export, hidden API probing, segment reconstruction or restriction bypass authorized here       |

Preferred near-term proposal: provide an explicit missing-video/completeness review step and use owner-supplied or creator-enabled downloads, grouped under the existing post. An official API connector should be considered only for media/account access it actually supports. Increasing randomized delays does not change the public connector's visibility or turn automation into a non-scraping mechanism.

## Source Verification and Limits

Meta's [official Instagram API material](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api?entity=request-23987686-db99ce99-bf76-475c-8b76-718576c11cae) describes professional-account management and notes that the Facebook Login path does not access consumer accounts. The reviewed material does not establish an arbitrary personal Saved-video endpoint. Direct developer/Help Center pages were not fully readable during this check; no claim is made that all current API/video fields or download eligibility were verified.

[Meta's automated-collection explanation](https://about.fb.com/news/2021/05/scraping-by-the-numbers/) distinguishes authorized collection from unauthorized collection. A logged-in browser or a slow schedule alone does not establish permission. No new source-post requests were made for this investigation; only local code/archive data and publisher research were read.

## Decision Needed Before Implementation

Kevin should choose whether to start with a manual/creator-enabled video import flow, provide managed-account API details for further verification, or review a narrowly scoped browser handoff. No option above has been implemented as a new Instagram video acquisition mechanism. Full-post completeness must remain unconfirmed until the actual images/videos are checked.

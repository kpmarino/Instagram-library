# Instagram Acquisition Options

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft
**Last Updated:** 2026-10-09

## Request and Current Delivery

Keily requested media capture, another check for a feed of Instagram collections, and consideration of timing to avoid account restrictions. The storage/viewing phase attaches supplied files to one saved post, including mixed images/videos. Following the later direct unattended-download request, a public-page preview connector and durable queue are implemented; see [Queue and Library Controls](15_CAPTURE_QUEUE_AND_LIBRARY_CONTROLS.md). Full carousel/private access and official Saved-feed sync remain unresolved.

Randomized delays are not proof of permission or protection from enforcement. Do not add timing, spoofing, proxy rotation or simulated human behavior to conceal collection. A supported API must follow its actual permissions and limits; a warning or restriction must halt work.

## Verified Options and Limits

| Option                                                 | What was verified                                                                                                       | Fit for this archive                                                                                                                                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accounts Center information export/transfer            | Meta documents downloading account information and transferring photos/videos uploaded by the account                   | Prefer an official export for available data. A real sample is required to verify saved links, collection membership and whether other creators' saved media are included; do not promise these contents |
| Instagram API with Instagram Login                     | Meta's official Postman material describes professional business/creator accounts managing their presence               | Potential access path for an account the owner manages, subject to permissions and provider setup; not evidence of access to personal Saved collections                                                  |
| Instagram API with Facebook Login                      | Official material describes professional-account media, comments, mentions, hashtags and professional-account discovery | No supported personal Saved-collection feed was found in the documentation reviewed; this is a research finding, not proof that no future feature could exist                                            |
| Instagram embeds/oEmbed                                | The current primary developer page could not be read by the research tool                                               | Treat embeds as a potential live display separately from permanent backups; do not approve persistence or implement archival downloading based on unverified terms                                       |
| User-supplied media files                              | No Instagram calls are needed; implemented storage/viewer tests cover this path                                         | Available now; owner supplies the files and confirms completeness                                                                                                                                        |
| Unofficial downloaders or logged-in browser collection | No supported authorization for the requested saved-collection feed was verified                                         | Account/cookie access and automated source fetching require a separately chosen mechanism and explicit risk discussion; do not describe them as safe through random delays                               |

## Sources and Verification Date

Verified on 2026-10-09 from primary publisher material:

- [Meta: Information controls in Accounts Center](https://about.fb.com/news/2023/10/manage-your-information-across-apps/), published 2023-10-17. Describes account information and media uploaded by the account, not a guarantee of other creators' media in Saved exports.
- [Meta's official Postman profile](https://www.postman.com/meta) and [Instagram API collection](https://www.postman.com/meta/instagram/collection/6yqw8pt/instagram-api).
- [Instagram API with Instagram Login](https://www.postman.com/meta/instagram/folder/6raa77c/instagram-api-with-instagram-login).
- [Instagram API with Facebook Login](https://www.postman.com/meta/instagram/folder/u4g5a2a/instagram-api-with-facebook-login).
- [Meta: Scraping by the Numbers](https://about.fb.com/news/2021/05/scraping-by-the-numbers/), published 2021-05-19. Defines automated collection and distinguishes authorization; low volume does not establish permission.

Direct Meta developer pages returned research-tool errors. The Help Center export page redirected to login/restriction text, so collection-export structure and current terms were not verified. During this initial research no Instagram account was accessed, no source post was fetched by the application, and no workaround was used to bypass those research limits. The later separately authorized public-preview test is recorded in [session verification](../.working/sessions/2026-10-09-capture-queue-and-browsing.md).

## Next Decision

Choose among user-supplied files, official API media from a managed professional account, or further assessment of automatic downloading of other creators' posts. Keep the [capture constraints](13_PERSONAL_ARCHIVE_CAPTURE.md) regardless of the chosen source. If using an export, inspect a user-selected Saved/collections JSON sample before designing its importer; avoid collecting unrelated messages or account data.

## Review State

This is AI research and implementation guidance pending human review. It records verified limits and uncertainty rather than authorizing source automation, claiming current terms permit it, or promising no account restrictions.

## Authorized Single-Post Browser Test

Keily clarified that the goal is browsing captured collections locally and then opening Instagram to manually remove saves. Keily authorized normal Instagram browser access and asked to test at least one saved link. One public saved post was opened in the in-app browser; its visible image, creator and caption were imported to that existing item. A sign-in prompt was observed; source browsing stopped and completeness remains visible-only/partial. No cookies were extracted, no private APIs were called and no Save/Unsave control was used. A repeatable browser handoff and full carousel/video traversal remain unfinished. The original requirement to stop at restrictions remains in force.

# Static CDN Samples and Object IDs — 2026-10-12

## Request and Design Review

Kevin supplied two rendered img examples, asked to test uncropped stp values against small s150x150 variants, refresh several saved objects, and add object IDs to aid issue reports. The existing standing design workflow applies: design-critique identified that card positions are unstable under sorting; design-system places a selectable Object ID in the existing metadata grid rather than adding header clutter; frontend-app-builder treats this as a scoped fix within the established system, without a generated concept. Existing spacing/type/color tokens are reused. Desktop/mobile rendered checks follow.

## Selection Changes

The server and helper reject explicit crop transforms and stp size variants with longest edge at most 180px, retaining original signed URLs. Rendered images outside article can be parsed only when their CDN path matches the verified post OG image; unrelated related-post tiles remain excluded. The helper checks cover images alongside a player inside its slide. Helper version is 0.1.2.

Saved cards, detail dialogs, media rows and swatch cards expose data-object-id using their respective existing UUIDs. Post details show Object ID as selectable text. No schema migration is required.

## Live Sample Refreshes

The user explicitly authorized updating several items. IAB inspected ordinary visible DOM and navigated real Next controls, with no private API calls, cookie extraction, retries or URL rewriting. Three rendered-page sample manifests were attached through the existing paired browser-CDN ingestion service; one-time grants were consumed. The paused unattended worker and queue were not restarted or resumed.

| Author         | Saved object ID                      | Result                                                                               |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------------------ |
| titzonwheelz   | f7f5fbde-9fa1-47fa-9252-88370913217e | 1 image, 1440×1612                                                                   |
| clawsbytenshi_ | c61933f2-095b-44eb-a342-238f67500512 | Complete seven-image carousel, each 1440×1920                                        |
| polishmebean   | b167d689-858a-47df-9e3e-004453630ffc | Three 1440px photos (heights 1440/1439/1440) plus a 640×640 video cover; reached end |

Stored object SHA-256 readback matched each downloaded CDN byte buffer. New source-image assets superseded previous previews without deleting owner files or metadata. All three remain partial archives because browser image capture does not archive original video content. The 640×640 file is explicitly a video-cover asset from Instagram, not an application crop or screenshot. This sample verification does not claim that unattended initial-HTML refresh now renders pages.

## Verification and Review

Human review pending. Automated tests cover static transforms, thumbnail rejection, post-bound non-article selection, unchanged URLs and visible Object ID metadata. Final checks and UI evidence are recorded before local commit. Temporary manifests contain signed URLs and are removed after verification.

IAB verified the refreshed titzonwheelz media loads as 1440×1612 with object-fit contain, all seven ClawsbyTenshi images appear in Details, and card/dialog data-object-id matches the database UUID. The ID is visible and selectable in desktop metadata. At 390×844 there was no horizontal overflow; the ID remains in the body scroller. Desktop/mobile screenshots were inspected with view_image: `/private/tmp/instagram-object-id-desktop.png` and `/private/tmp/instagram-object-id-mobile.png`. Vite port 3001 was restarted after verifying PID 64466 belonged to this worktree; current session 87102. Worker session 71900 remains untouched.

Final verification: 141 tests, typecheck, production build, docs:check, format:check, documentation-hub scaffold validation and git whitespace checks passed. Temporary signed-URL manifest and test runner were removed. Human review remains pending; no GitHub push.

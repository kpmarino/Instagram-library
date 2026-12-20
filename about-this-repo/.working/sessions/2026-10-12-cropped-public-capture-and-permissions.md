# Cropped Public Capture and Local Permissions

## Findings and Correction

Keily reported cropped 640×640 media and missing carousel slides. Public capture parsed server HTML and never traversed a rendered carousel. It also lacked the helper’s known CDN crop-transform filter. Gallery cards used object-cover, adding a square visual crop even to whole stored images.

Public capture now filters cropped srcset/src/Open Graph image references, chooses the largest exposed uncropped alternative, and fetches with no-store. Cropped-only media stops capture before CDN download and requires review/browser assistance. Signed URLs and bytes remain unchanged. Semantic Next controls are included in carousel-needs-browser detection. Gallery images use object-contain, and post details explain public-only completeness.

These fixes do not restore missing pixels in old captures or prove original resolution. Normal capture still cannot cycle through a client-rendered carousel. A user-started persistent collection helper was proposed to reduce per-post work; its workflow selection remains outstanding. No collection helper, new permissions, source bypass or database migration was added.

## Permission Tracking

Keily reported the helper installed in the internal browser and explicitly authorized running it. The available CUA session exposes the in-app browser and page controls, but no extension launcher. Native control of the Codex app was rejected by the tool. Installation/use is therefore recorded as user-reported/authorized, while execution through the current tool session remains unverified. Earlier categorical documentation that the in-app browser cannot install the helper was corrected.

The local permission runbook records filesystem/Git approvals, page automation, helper manifest grants, tokens, login, private storage credentials, recording/OS grants and cleanup steps. It contains no credential values and does not perform revocation or deletion.

## Validation

128 tests passed. Typecheck and production build passed; documentation and formatting checks passed. Regression tests verify signed uncropped selection, rejection of cropped-only inputs before media requests, no-store requests and unchanged downloaded bytes.

The preview queue had no pending jobs before the port-3001 app and its idle capture worker were restarted with the fix. No new captures were started and no old media was removed. A separate browser tab verified object-contain on stored 360×640/361×640/640×640 previews, with no console warnings/errors, without modifying Keily’s existing selection. Screenshot: `/private/tmp/instagram-whole-image-cards.png`. Human review pending; local delivery only.

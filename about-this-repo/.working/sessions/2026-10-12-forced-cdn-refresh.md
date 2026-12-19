# Forced CDN Refresh Correction

## Root Cause and Delivery

Keily reported cropped, incomplete refresh for swaggy_nailbox/DdAcvq5AZk5. Library refresh had been wired to the public-preview queue, whose server HTML cannot navigate the rendered carousel and may expose a cropped Open Graph card.

Individual/selected refresh now opens a manual browser-helper flow. Pairing codes carry forced refresh intent. The helper bypasses cache, walks from first to last slide and refuses forced attachment without reaching the end. Known CDN crop transforms are rejected without changing signed URLs. Identical media is explicitly rewritten under its existing key; owner metadata and visibility decisions survive. Public-preview retrieval is separately labelled. No automatic browser worker or source restriction bypass is introduced.

## Live Verification

The named post exposed four images, not just three. Manually navigated that single post to its end, recording only its rendered CDN references. Private archive upload saved all four, then a second forced upload reported four refreshed, zero newly saved and zero failed. SHA-256 readback matched every downloaded file. Dimensions/bytes: 2160×2880/2371533, 2159×2878/1754853, 2160×2880/2053207, 2160×2880/2033702. The prior preview was disabled; no retained asset was deleted.

107 tests, type checking and production build passed, including known cropped-variant rejection and forced identical-byte rewrite preserving asset metadata. Real extension installation and execution remain user-operated; verification used its paired-upload service plus manual visible carousel navigation. Documentation, formatting and documentation-hub checks passed. Browser UI verification confirmed that Refresh capture opens Force full-image refresh instead of queuing a public preview.

## Review State

Implemented; pending human review. Isolated preview database only; no remote push.

# Video Navigation Recheck and One-Minute Wait

## Request and Delivery

Keily identified aria-label Next and Go back as Instagram slide controls that must be checked at initial load and after video playback stops, including video-first posts. The helper now observes native video playing/ended state, waits for unresolved playback or a missing cover with a one-minute deadline and at most 24 checks spaced 2.5 seconds apart, then rechecks controls after the playback transition settles. Newly appearing controls no longer cause a false slide-change failure.

A cover present before playback no longer makes the helper declare an actively playing video to be the last slide. A timeout retains available files for review, marks traversal incomplete and prevents forced full attachment. It never starts playback or extracts video streams. Paused unfinished video-first posts without controls require the user to finish playback and retry. Ordinary image slides retain normal pacing. The packaged helper version is 0.1.1; the installed version must be reloaded/updated by the owner.

## Validation

Deterministic tests exercise delayed navigation after playback despite an existing cover, one-minute timeout with retained covers, and actual DOM helper detection/clicking of Next and Go back before/after playback-state changes. All 130 tests, typecheck, production build/helper packaging, docs/format checks, documentation-hub validation and diff checks passed. ZIP inspection confirmed manifest version 0.1.1. This is helper behavior; the public HTML worker still cannot cycle browser slides. Live installed-popup execution remains unverified as documented in the permission register. Human review pending; local delivery only.

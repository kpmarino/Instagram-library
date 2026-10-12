# Initial HTML Image Gap — 2026-10-12

## Observed Failure

The paused preview job `2c7c28f5-504d-4ecf-8151-e6034c5bf348` identifies saved item `f7f5fbde-9fa1-47fa-9252-88370913217e`, post `DR2ed67D0Ae` by titzonwheelz. Kevin reported that refresh stopped although the image was visible in page HTML.

One diagnostic request with the existing connector headers returned HTTP 200, 889456 HTML characters, zero img elements and zero article elements. Its og:image and twitter:image point at an explicitly cropped variant: `c288.0.864.864a_dst-jpg_e35_s640x640_tt6`. No alternative uncropped file for that image was found in the initial response. The response is retained only as a private temporary diagnostic file, not committed.

IAB loaded the same public post without sign-in. Its visible post image uses the same filename with `stp=dst-jpegr_e35_tt6`, natural dimensions 1440×1612 and no article ancestor. No private page state, cookies or hidden API responses were accessed. This verifies a source-response/rendered-DOM mismatch, not absence of a full image on Instagram.

## Change and Outstanding Work

The stop message now names the initial HTML response and acknowledges that browser rendering can expose a full image. Candidate diagnostics record the bounded non-authentication stp transformation separately from redacted URLs. Signed query values remain excluded. A regression test distinguishes this failure from a claim that the rendered post has no full image.

Normal refresh still lacks a browser-rendered acquisition path. Merely broadening img selectors cannot fix an initial response containing zero img elements. Rejecting cropped fallback remains intentional. No capture was resumed, retried or attached; the diagnostic page request and IAB inspection did not mutate archive data. Worker activation still awaits the pending restart permission from the preceding turn.

## Review

Human review pending. Functional and documentation checks are required before local commit. This diagnostic correction is not a claim that normal still or carousel capture has been repaired.

Verification completed: 138 tests, typecheck, production build, docs:check and format:check passed. Git diff whitespace checks passed. Delivery remains local.

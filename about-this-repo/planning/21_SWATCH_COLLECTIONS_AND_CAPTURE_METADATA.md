# Swatch Collections and Capture Metadata

**Project:** Instagram Library
**Owner:** Kevin
**Status:** Implemented; pending human review
**Last Updated:** 2026-10-11

## Direct Requirements

Swatch collections are a separate collection type used for color matching, outside the personal photo library. Retain collection membership, brand, product/color name, color information and the originating website link. Give swatches the familiar organizing and metadata controls. Correct public-page source metadata mapping, offer exact/similar hashtag filtering from cards and test image download/storage. Research video options for review without implementing video acquisition.

## Design and Architecture

`color_sets` and `color_set_swatches` are the separate collection model; they never become personal `collections`. `color_swatches` retain brand, name, HEX, original color input, product URL, image references and many-to-many set membership. HEX drives derived RGB, HSV and CMYK displays; photo-derived colors remain approximate. Dedicated swatch references use reserved local URL namespaces and are excluded from personal library results, counts and hashtags even when favorited or annotated. A personal photo used for matching remains a personal photo.

Migrations 0012–0013 add swatch favorite, pin, NEW/USED/DONE status, notes, hashtags, alt text and recoverable Trash, plus set favorite/pin and removed-group state. Swatch-library controls support selection, bulk metadata/status/favorite/pin/move/Trash and individual metadata editing. Removing a set detaches membership without deleting swatches or media; cancel or finish an associated catalog job first. Pins order each collection surface. Product links open in the overflow menu and remain editable metadata. Automatic imports preserve existing product metadata on exact duplicate ingestion.

Public capture verifies the post identity before reading Open Graph metadata. Creator comes from the verified source URL, submitted URL or recognized description wrapper; display name and date text remain separate provenance. Caption strips the recognized Instagram likes/comments wrapper, title uses the first caption line when no owner title exists, and Reel URLs identify video content even if only the cover is available. Owner title/notes/metadata overrides remain intact. Browser-selected media also populate title and video/image content type. Public/browser-selected JPEGs are preview assets and completeness remains partial.

Hashtag buttons open an overlay menu for exact matches or substring-similar hashtags, resetting the text search and collection to cover the whole personal library. Similar is deterministic text matching, not semantic AI similarity. The filter row remains the persistent control surface.

## Verification and Boundaries

Automated tests cover metadata parsing, exact/similar hashtag behavior, separate swatch visibility, editable provenance, set removal and reversible Trash. A real public-page request returned creator/caption and one JPEG without direct video; a visible Reel-cover download was imported, read back from private S3 with identical SHA-256, then re-imported as a duplicate in the isolated preview database. No additional video acquisition, private API inspection, account-cookie transfer or scraping workaround was implemented.

See [Video Capture Options](22_INSTAGRAM_VIDEO_CAPTURE_OPTIONS.md) for the review-only proposal. Primary runtime/database migrations were not applied during preview verification.

# Color Workspace Design

**Project:** Instagram Library
**Owner:** Kevin
**Status:** Implemented in part; pending human review
**Last Updated:** 2026-10-11

## Gallery and Organization

Keep the photo grid as the principal surface. Replace stark neutral surfaces with muted sage/warm backgrounds, restrained accent actions and readable text. Sand and slate provide predefined alternatives; dark mode has a quieter neutral palette. Custom light colors validate text/background and button foreground contrast. Preserve shadcn Base UI Nova primitives and semantic tokens.

Header controls: icon theme cycle and a signed-in account menu linking to Settings, Administration and Sign out. Settings uses addressable page sections; Colors & sets lives within Settings. Gallery filters combine collection, hashtag, literal search and all/favorites/done/used status. Selection checkboxes expose item names; Select and Select all have loaded/all-matching scopes. Search precedes one filter/selection row; its overflow menu offers move/edit/Trash and local batch matching without shifting media. Card actions use persistent pin/heart/overflow icons, hashtags and a one-word status. Pins sort before unpinned posts; collection favorites are independent of navigation pins.

Bulk edit chooses a single field and explicitly applies it to the selected snapshot. Tag operations add, replace or remove manual tags. Source caption/creator edits are display overrides; the editor exposes captured source metadata separately. Trash confirmation states that media remains stored and recoverable.

## Color Studio

Two main areas: catalog import and image matching. Brand/product rows accept HEX, RGB, HSV or CMYK notation and optional product URLs. Folder selection is a browser file picker rather than unrestricted filesystem access. Imports process sequentially with a progress/result count and checksum deduplication. Original images remain in private storage; the default swatch is their dominant whole-image color.

An image region can be dragged or entered using labelled percentage controls. Local color clustering returns a short palette and area shares. Selecting a palette color ranks imported products with CIELAB ΔE76, displaying numeric distance, swatch, brand/name and optional product link. No exact-match guarantee is made, especially for glitter, magnetic, holographic or translucent products. Saved analyses retain asset/region/method/palette/rank provenance. Batch analysis examines archived images only, skips videos and labels whole-image limitations.

## Settings and Administration

Appearance supports mode/palette/custom colors. Accessibility supports larger text, reduced motion and higher contrast. Alt text is editable per image and post; contextual drafts are labelled for review and make no claim of image understanding.

AI settings expose provider/model identifiers, input/output caps, monthly token/request/budget limits and manually verified pricing. Activation remains unavailable until a concrete server adapter is wired and reviewed. The admin section distinguishes actual settled usage from reservations/uncertain failures. Local login and library-view counts use a session digest, without logging passwords/cookies or installing external tracking.

## Pending Design Decisions

DND is now identified from the owner-supplied source URL. Confirm further source catalogs. Choose a supported provider/model configuration and budgets before paid activation. Decide AI prompt/response retention and eventual user/admin roles before multiuser deployment. Consider polygon/manual masks, calibrated swatch workflows and semantic object detection after real nail-art acceptance testing.

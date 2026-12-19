# Library UI Refinement and Color Sets

**Project:** Instagram Library
**Owner:** Keily
**Status:** Implemented; pending human review
**Last Updated:** 2026-10-11

## Direct Requirements

Keily requested compact cards with hashtags rather than collection/unfiled labels, persistent pin/heart/three-dot actions, a single NEW/DONE/USED status and status changes within the menu. Search precedes a single filter/selection row. Desktop controls must not wrap and push media content. Settings is a page with section navigation, an icon theme control, visible signed-in identity and owner administration.

Color sets group swatches by brand or source collection. Keily supplied the [DND Duo source](https://www.dndgel.com/collections/dnd-duo), resolving the earlier D and D brand identity to DND. Website color/image import is explicitly authorized for product catalogs; Instagram video acquisition remains under its previous review gate.

## Design and Behavior

Use existing shadcn Base UI primitives and Tailwind layout utilities. Card footers never wrap; pin and heart use pressed-state icons, current status is one word, and the persistent overflow button holds details/edit/move and status radio items. Image hover details remain available. Fixed title/tag rows keep cards aligned. Filters and select/select-all occupy one horizontally scrollable row on narrow screens. Selection actions use a popup so selection does not add a new toolbar or move the gallery.

The account menu shows the owner display name and signed-in state, links to `/settings` and Administration, and offers sign-out. Settings has addressable appearance/accessibility/colors/account/admin/AI/trash sections. Display name is configurable; authentication remains one owner password/session, not a username-based multi-user identity system. Admin uses summary cards and audit/AI tables; provider setup remains incomplete as previously documented.

Color sets and many-to-many memberships allow one product swatch to belong to a brand set and a named source collection without duplicating its identity. Manual imports without an explicit set receive their brand set, or Unbranded. Existing imported swatches are migrated into brand sets.

## Original Website Import Boundary

The following describes the initial delivery. The later direct request for an automatic all-collections default supersedes it; see [Automatic Catalog Imports](20_AUTOMATIC_CATALOG_IMPORTS.md).

The owner previews one supplied public HTTPS page, then selects up to 25 products to import sequentially. The first image in each product card is archived privately and its central 50% region supplies an approximate dominant color unless explicit HEX is present. Product names, original image references and product links are retained. Named source collection links prepare the next preview/set; they do not infer per-product memberships. Product-type filters are displayed separately. Pagination is owner-driven, not an automatic crawl of all pages.

DND verification on 2026-10-11 found 52 first-page product cards and a next-page link. The first Cherry Mocha image is a dot swatch, followed by alternate nail imagery. The source offers named DND collection links, while native filter values such as Gel Polish Only describe product types. Do not claim all 521 products were imported or that image-derived colors are calibrated brand HEX values.

Network reads omit credentials, use an honest product-import user agent, enforce size/time/redirect bounds, validate public IPv4 DNS results and pin that address into the actual TLS connection. Literal IPs, non-HTTPS/custom ports, credentials, local/private destinations and Instagram pages are rejected. No login, hidden APIs, browser simulation or automatic retries are used.

## Review and Validation

Human review is pending. See [website import reference](../../docs/reference/reference-website-color-import.md) and [color studio guide](../../docs/how-to/how-to-use-color-studio.md). Migrations 0007–0008 add color sets, source image references, owner display name and memberships. Preview migrations affect the copied database only.

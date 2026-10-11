# Website Color Import

## Contracts

All browser actions require the existing owner session, matching Origin and bounded JSON input.

| Action               | Input / result                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| color-set-save       | name 1–100, brand up to 100, optional HTTPS sourceUrl; creates/updates set by name                                                                |
| site-catalog-preview | HTTPS url up to 2000; one bounded HTML page, up to 100 product candidates, collection links, product-type filters and a same-origin next-page URL |
| site-swatch-image    | HTTPS url up to 2000, product name up to 200; downloads one supported image, checksum-deduplicates private storage and returns itemId/assetId     |
| swatches-import      | Existing color fields plus optional colorSetId/imageUrl; exact product identity is retained once and multiple set memberships are supported       |
| settings-save        | Existing preferences/AI plus ownerName 1–80                                                                                                       |
| GET view=colors      | Color sets and first 5000 swatches with setIds membership arrays                                                                                  |
| GET view=settings    | Owner display name, owner role, preferences and disabled provider policy                                                                          |

## Network and Parsing

Public HTTPS only, no credentials/custom ports or literal IPs. DNS resolves IPv4 and must yield public addresses; the validated address is pinned into the TLS request. Up to two redirects are separately validated. HTML is at most 2 MiB; swatch image downloads at most 10 MiB. Each request has a 20-second deadline and no retry. Native DNS failure/network errors stop the operation. IPv6-only sites are unsupported by this importer.

Product cards use heading/product links and their first image. The parser supports Shopify-style product grids and explicit product-card markers; sites that render products only with JavaScript may return no candidates. No arbitrary script execution, hidden catalog API or linked-product traversal occurs. Collection links and next-page references are never followed automatically.

The UI imports 1–25 selected candidates sequentially. Images are stored through private S3-compatible media storage. Approximate color is sampled from the central 50% of the first image, reducing surrounding whitespace for DND dot swatches. A finish or patterned image may need manual region refinement. Unsupported/failed products are reported individually; successful products remain saved. Retry exact rows and bytes deduplicate. Original image references remain provenance, not remote images automatically loaded by the browser.

A single swatch can join multiple sets. Existing brand/name/HEX identity is preserved on duplicate ingestion; memberships are added without clearing prior annotations or memberships. Source collection membership is established by importing that collection page into its named set, not by guessing from product titles or filter names.

## DND Source

Use [DND Duo](https://www.dndgel.com/collections/dnd-duo). Its first product image is the swatch candidate. Named DND collection links prepare separate set/page imports; product-type filters such as Gel Polish Only remain source facets. More pages require Prepare next page followed by Preview website page. A preview does not mean the entire brand catalog is loaded.

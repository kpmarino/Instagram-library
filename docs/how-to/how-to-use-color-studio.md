# Use Color Studio and Bulk Organization

## Open the Preview

Open `http://127.0.0.1:3001/`. This isolated preview is separate from your ongoing capture test at port 3000. It reads a database snapshot; source downloading is disabled. Sign in with the same configured owner password if needed.

## Import Product Colors

Open the account menu → Settings → Colors & sets. Choose an existing color set or save a new set with its name/brand. Paste a list in this form, using your actual product color data:

```text
Brand | Product name | #RRGGBB | optional product URL
Brand | Another product | rgb(120, 80, 100)
Brand | HSV product | hsv(340, 35%, 80%)
Brand | CMYK product | cmyk(0%, 35%, 23%, 21%)
```

Choose Import color list. Names/product colors come from your supplied catalog; website imports use the explicit preview/select workflow below. DND, OPI and Mooncat appear as brand suggestions for image imports. No real product RGB data is preloaded.

For images, enter the brand then choose Bulk swatch images or Choose image folder. The browser grants access only to selected files. Up to 500 supported images process sequentially; progress reports saved/failed counts. Retry failed files after resolving storage/capture conflicts. Existing bytes and exact swatch rows deduplicate. View image opens an imported swatch for region analysis.

## Match Nails or Another Object

Open Details for an archived post and choose Match colors in this image, or choose a local image in Colors & sets. Drag a rectangle around the nail, excluding skin/background and bright reflections where possible. Keyboard users can enter Left/Top/Width/Height percentages. Choose Analyze selected region, then select a palette chip to compare products. Narrow Match color set or Product search. Save region analysis preserves its image/region/method and rankings when using an archived image.

These are approximate sRGB/CIELAB comparisons. Metallic, glitter, magnetic, holographic, translucent and changing-light products need visual judgement. A product match is not proof of its formulation or actual brand.

Select posts or Select all, then open the filter row's selected-item overflow menu and choose Color match selected. Analyze archived images processes local images in those posts and skips videos. Whole-image analysis may include skin/background; open an individual saved analysis and select a region for more precise work. No Instagram source requests are made.

## Organize and Annotate

Use card checkboxes, Select or Select all (up to 500). Move selected replaces collection placement. Edit selected chooses one field, including bulk hashtags with add/replace/remove. Move selected to Trash moves items to recoverable Trash; restore from Settings → Trash. Media stays stored.

Favorite and Pin are independent. Pins sort posts first; collection pins stay near the top of navigation. Set a post status to new/done/used; Details also offers a separate state for each image/video. Edit supports titles, notes, source display caption/creator, manual hashtags, scalar JSON metadata and alt text. Captured source originals remain recorded. Caption-derived hashtags union with your own tags for filtering/search.

## Appearance and Administration

Theme cycles system/light/dark. Settings offers sage/sand/slate and custom light colors, larger text, reduced motion and higher contrast. Custom text/background and button colors must retain readable contrast. Edit alt text manually or start with the caption-based draft and review it; that draft does not analyze the image.

Owner admin shows local login/view counts and AI ledger summaries. AI identifiers/budgets/prices can be prepared, but activation remains disabled pending a concrete provider adapter and credentials. No paid AI or third-party tracker runs. Provider-side quotas must be configured separately when choosing a provider.

## Import DND or Another Product Website

In Settings → Colors & sets → Color sets, provide a brand, set name and Catalog source URL, then choose Import all collections. By default the background worker discovers color collections, follows their pagination and uses each product's first listing image. No per-product selection is required. Progress and skipped/failed items appear in the queue. You can leave this page while the worker continues.

Expand Customize collections and images for only one collection, detail-gallery source or image positions such as 2 or 1, 2, 3. All chosen images are archived; the first chosen image defines the swatch color. Load product gallery allows image choices for a particular product while others keep the default. Save those choices, then start the import. Manual page preview & selection remains available when desired.

The catalog worker must be running; see [worker instructions](../runbooks/runbook-catalog-worker.md). Pause/cancel may allow the current operation to finish. Review before explicitly resuming access failures. See [website import bounds](../reference/reference-website-color-import.md).

## Compact Cards and Account Navigation

Cards show hashtags, pin/heart icons, the single current status and an always-visible three-dot menu. Use the menu for move/edit/details or NEW/DONE/USED. Search is above the filter row, which includes hashtags, status, Select and Select all. Selected-item actions are in that row's overflow menu. The theme icon cycles system/light/dark. The account menu shows the configured display name and opens Settings or Administration. Set the name in Settings → Account.

## Organize Swatches Separately

In the Swatch library tab, the reference browser searches brand, name, HEX and hashtags. Select a color set or Favorites/USED/DONE/Trash filter. Use pin and heart buttons or the always-visible three-dot menu for metadata, original product website, status, moving to another color set and Trash. Select individual swatches or Select all for bulk metadata, status, favorite, pin, move or Trash. Restore swatches from the Trash filter. Product metadata shows the stored HEX and derived RGB/HSV/CMYK values; photo samples remain approximate.

Each color-set menu edits the group name, brand and website, toggles favorite/pin or removes the group while retaining its swatches. Finish or cancel a related import before removing that group. These collections are separate from the personal photo library.

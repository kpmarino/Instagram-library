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

In Settings → Colors & sets, use the Color sets tab and expand Import from a product website. The DND Duo URL is supplied as a starting point. Preview website page, select the product swatches, then Import selected swatches & images. Up to 25 selected products process sequentially; Select up to 25 skips products successfully imported earlier in the current preview session. First images are archived privately; their central image region supplies approximate color. Product links remain available.

Source collections prepares a named DND collection URL/set name; preview that page before importing. Product-type filters are distinct from collection membership. Prepare next page sets the next URL; Preview website page loads it. Nothing crawls subsequent pages automatically. See [website import bounds](../reference/reference-website-color-import.md).

## Compact Cards and Account Navigation

Cards show hashtags, pin/heart icons, the single current status and an always-visible three-dot menu. Use the menu for move/edit/details or NEW/DONE/USED. Search is above the filter row, which includes hashtags, status, Select and Select all. Selected-item actions are in that row's overflow menu. The theme icon cycles system/light/dark. The account menu shows the configured display name and opens Settings or Administration. Set the name in Settings → Account.

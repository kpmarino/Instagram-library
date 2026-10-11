# Use Color Studio and Bulk Organization

## Open the Preview

Open `http://127.0.0.1:3001/`. This isolated preview is separate from your ongoing capture test at port 3000. It reads a database snapshot; source downloading is disabled. Sign in with the same configured owner password if needed.

## Import Product Colors

Choose Colors. Paste a list in this form, using your actual product color data:

```text
Brand | Product name | #RRGGBB | optional product URL
Brand | Another product | rgb(120, 80, 100)
Brand | HSV product | hsv(340, 35%, 80%)
Brand | CMYK product | cmyk(0%, 35%, 23%, 21%)
```

Choose Import color list. Names/product colors come from your supplied catalog; the app does not download brand catalogs. D and D, OPI and Mooncat appear as brand suggestions for image imports. No real product RGB data is preloaded.

For images, enter the brand then choose Bulk swatch images or Choose image folder. The browser grants access only to selected files. Up to 500 supported images process sequentially; progress reports saved/failed counts. Retry failed files after resolving storage/capture conflicts. Existing bytes and exact swatch rows deduplicate. View image opens an imported swatch for region analysis.

## Match Nails or Another Object

Open Details for an archived post and choose Match colors in this image, or choose a local image in Colors. Drag a rectangle around the nail, excluding skin/background and bright reflections where possible. Keyboard users can enter Left/Top/Width/Height percentages. Choose Analyze selected region, then select a palette chip to compare products. Narrow Match brand or Product search. Save region analysis preserves its image/region/method and rankings when using an archived image.

These are approximate sRGB/CIELAB comparisons. Metallic, glitter, magnetic, holographic, translucent and changing-light products need visual judgement. A product match is not proof of its formulation or actual brand.

Select posts or Select all matching, then Color match selected. Analyze archived images processes local images in those posts and skips videos. Whole-image analysis may include skin/background; open an individual saved analysis and select a region for more precise work. No Instagram source requests are made.

## Organize and Annotate

Use card checkboxes, Select loaded or Select all matching (up to 500). Move selected replaces collection placement. Edit selected chooses one field, including bulk hashtags with add/replace/remove. Delete selected moves items to recoverable Trash; restore from Settings → Trash. Media stays stored.

Favorite and Pin are independent. Pins sort posts first; collection pins stay near the top of navigation. Set a post status to new/done/used; Details also offers a separate state for each image/video. Edit supports titles, notes, source display caption/creator, manual hashtags, scalar JSON metadata and alt text. Captured source originals remain recorded. Caption-derived hashtags union with your own tags for filtering/search.

## Appearance and Administration

Theme cycles system/light/dark. Settings offers sage/sand/slate and custom light colors, larger text, reduced motion and higher contrast. Custom text/background and button colors must retain readable contrast. Edit alt text manually or start with the caption-based draft and review it; that draft does not analyze the image.

Owner admin shows local login/view counts and AI ledger summaries. AI identifiers/budgets/prices can be prepared, but activation remains disabled pending a concrete provider adapter and credentials. No paid AI or third-party tracker runs. Provider-side quotas must be configured separately when choosing a provider.

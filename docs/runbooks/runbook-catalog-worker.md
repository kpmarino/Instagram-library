# Run the Product Catalog Worker

## Start Locally

Use the same worktree and server-only `.env` as the library. Apply all migrations to the intended database, then start a separate process:

```sh
npm run db:migrate
npm run catalog:worker
```

The preview at port 3001 uses its copied database. Its `PREVIEW_ONLY=1` guard disables Instagram source capture; product-catalog imports use this separate worker and remain available. Do not migrate the primary capture database merely to test this preview.

Open Settings → Colors & sets → Color sets. Supply brand/name/catalog URL and choose Import all collections. No per-product selection is required. The worker continues if you leave or close the browser page. Keep the host/process running; sleep or shutdown pauses execution.

## Queue and Image Policy

Queued imports run in creation order. All discovered same-origin color collections, including the publisher’s All Collections index when linked and their pagination are included by default. Listing image 1 supplies the swatch. Customize import scope, listing/detail source and image positions before starting. For individual products, Load product gallery displays up to 20 public thumbnails and lets you save image choices for the next job. The first chosen position supplies the color; other chosen images remain archived references.

A database session lock prevents duplicate CLI workers; task claims prevent concurrent source operations. The worker spaces source reads by at least two seconds, skips cached external downloads and never simulates an Instagram login/session. Storage, HTTP denial, parsing bounds or request failure pause the job. Skipped/failed pages and products appear in the queue.

## Stop, Resume and Recover

Pause or Cancel import stops later source requests; the current operation may finish. Resume after review explicitly retries failed tasks. Stop the process with Ctrl-C. If it stopped during a task, the next worker startup pauses that job for review instead of silently retrying it. Restarting preserves cancelled jobs.

Completion means the bounded discovered queue finished, not proof of the publisher's full catalog completeness. JavaScript-only pages, unexpected layouts and unavailable image positions need review. Task count is capped at 20,000 per import; HTML/image/redirect/DNS bounds remain enforced. Orphaned storage after interruption is not purged automatically.

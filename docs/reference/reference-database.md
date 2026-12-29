# Database Reference

## Runtime and Migration

PostgreSQL plus pgvector using Drizzle/node-postgres. SQL and snapshots live under `src/db/migrations`; `src/db/schema/index.ts` is the typed schema. Initial migration enables the vector extension; embeddings are not stored yet.

## Tables

| Table              | Key Data                                                                                                                                   | Constraints                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `saved_items`      | Original/canonical URL, source/ID, title, notes, related links, creator/caption/type, source JSONB, save/create timestamps, archive status | UUID primary key; unique canonical URL; valid archive status           |
| `archived_assets`  | Item ID, bucket/key, original URL, role, MIME, bytes, SHA-256, position/date                                                               | Item FK; unique bucket/key; nonnegative bytes; lowercase 64-digit hash |
| `tags`             | UUID and name                                                                                                                              | Unique name                                                            |
| `collections`      | UUID, name, description/date                                                                                                               | Unique name                                                            |
| `item_tags`        | Item and tag IDs                                                                                                                           | Composite primary key; cascading FKs                                   |
| `item_collections` | Item and collection IDs                                                                                                                    | Composite primary key; cascading FKs                                   |
| `item_metadata`    | Item, key, JSONB value, provenance/date                                                                                                    | Item FK; valid provenance                                              |

Archive statuses: pending, fetching, archived, partial, unavailable, failed. Provenance: user, imported, instagram, ai. Foreign keys cascade item-owned records. Object deletion is not implemented by a database cascade.

## Save Semantics

The service inserts with conflict-do-nothing on canonical URL, then reads an existing duplicate. User title/notes/save date are preserved. The owner-session library API creates collections and explicitly moves item memberships. Manual tag/custom-metadata editing remains unimplemented. Bulk ingestion can atomically file newly created items into one selected collection; duplicates retain their existing memberships. Caption hashtags are derived on read and are separate from the manual tags tables. No schema change or migration was needed.

## Limitations

The owner_sessions table stores session digests, expiry and creation timestamps. Migration 0001 adds it. No multiuser ownership/capture-token tables, worker queue, full-text index or embedding dimension. Asset metadata does not prove that a storage object exists or that its hash has been verified by a worker.

## Queue and Pinned Collections

Migration 0002 adds singleton `capture_queue` controls/timestamps, `capture_jobs` scope/state/cooldown and `capture_job_items` ordered snapshot/progress. Partial unique indexes enforce one active job and one pending job per scope. Job/item foreign keys cascade deleted rows; queue scope/name are historical snapshots. Migration 0003 adds `collections.pinned` default false. Group deletion cascades memberships rather than saved items or media. See [Queue Reference](reference-capture-queue.md) for lifecycle constraints.

## Color Workspace Migrations

0004 adds saved-item favorite/pin/workflow/deleted_at/manual_hashtags/alt_text/metadata_overrides, collection favorite, asset alt_text/workflow, and color_swatches/app_settings/audit_events/ai_requests. 0005 adds reserved AI tokens for stable reservation accounting even if policy caps change. 0006 adds color_analyses with asset foreign key, region/palette/ranking JSON and method/time provenance. Source originals remain separate from owner overrides; Trash retains rows/objects. See [Color Contracts](reference-color-workspace.md) and [Architecture](../explanations/explanation-color-workspace-architecture.md).

Migrations 0007–0008 add `color_sets`, `color_set_swatches`, optional swatch source image/set references and `app_settings.owner_name`. Existing swatches receive brand sets and memberships; one product can belong to several sets without copying the product row.

Migrations 0009–0011 add `catalog_imports` and `catalog_import_tasks`, per-set task uniqueness, source/image policies and independent update timestamps for durable background catalog imports.

Migrations 0012–0013 add separate swatch lifecycle metadata (favorite, pin, workflow, notes, hashtags, alt text and soft deletion) and color-set favorite/pin/removal state. Removing a color set detaches swatches without removing its private media; personal library collection tables remain independent.

Migration 0014 adds `browser_capture_pairs`: hashed primary token, saved-item foreign key, owner actor digest, expiry, atomic usedAt and createdAt. This is a one-post media-upload grant, not an owner session. Existing asset roles now distinguish source-image and recorded-playback without changing their storage/checksum schema.

## Capture Visibility

Migration 0015 adds nullable `archived_assets.disabled_at` and `disabled_reason`. Active files have no disabling timestamp; hidden and archived states retain all bytes, attribution and owner metadata. Reasons distinguish `owner-disabled`, `owner-archived`, `superseded-preview` and the active restoration marker `owner-restored`. No storage object is deleted.

The migration backfills superseded image previews only when the item already has an active source-image. Legacy public Instagram original-role images also qualify when their CDN URL, public-capture provenance and creation time identify them as older previews. Local uploads and videos are excluded. The capture services apply the same rule on later ingestion, preserving explicit owner visibility decisions.

## Custom Capture Pauses

Migration 0016 expands `capture_cooldown_valid` from 10–30 to 10–1,440 whole minutes. The saved default resides in `app_settings.preferences.capturePauseMinutes` (20 when absent). New jobs snapshot that value; existing job values and eligible timestamps are retained.

## Library Update Times and Sorting

Migration 0026 adds `capture_jobs.video_only` for queued published-video downloads. Existing jobs keep their ordinary capture behavior.

Migration 0025 adds `saved_items.related_links` as an ordered JSONB array. Existing posts start with an empty list. Owner edits can set a URL, an optional label, and a Quick View selection for each entry. The library API validates HTTP and HTTPS URLs and allows one Quick View selection per post.

Migration 0017 adds `saved_items.updated_at`. Existing records use their saved date as an initial baseline because historical edit times were not recorded. PostgreSQL triggers advance the timestamp on changed item rows, archived-asset changes and collection-membership changes; saved dates are preserved. New records default to insertion time. Capture and owner edits therefore participate in updated-date sorting. No-op row updates do not advance the timestamp.

Library requests accept validated `sort` values: `saved-desc` (default), `saved-asc`, `updated-desc`, `updated-asc`, `title-asc`, `title-desc`, `author-asc`, `author-desc`. Sorting applies before pagination, with pins first and a UUID tie-breaker. Author uses the displayed creator override when present, ignoring a leading @ and letter case; unknown authors are last in both directions. Title uses case-insensitive title order, falling back to the canonical URL when blank.

## Forced Static Refresh Jobs

Migration 0018 adds `capture_jobs.force_refresh`, default false for existing jobs. New refresh requests set it; a repeated refresh upgrades an already pending job. It controls rewriting of downloaded checksum-identical media without altering cooldowns or asset owner metadata.

## Download Pacing Overrides

Migration 0019 adds `capture_jobs.pacing_enabled`, default true. Object fixed/random settings are stored in existing `app_settings.preferences.postDelay` JSONB and sampled into `capture_queue.next_post_at` after completion; disabled jobs store an immediate deadline and skip their own collection cooldown. Catalog jobs persist their independent override in existing `options.pacingEnabled`; swatch delay settings live in preferences.swatchDelay.

## Instagram Username URL Repair

Migration 0020 corrects recognized `/username/p|reel|tv/shortcode/` and bare-post URLs misclassified as web links. It preserves IDs, original URLs, saved dates, owner metadata, assets and memberships. Canonical URLs normalize to the bare Instagram post path when no collision exists; colliding records remain separate and are still correctly classified. No merge or deletion occurs. Historic capture labels distinguish actual queued counts from larger requested selections when they differ.

## Capture Recovery Fields

Migrations 0021/0022, applied to the local preview on October 14, add capture_queue.stop_category (manual, restriction or local-failure; null for legacy state), capture_job_items.issue (bounded typed reason/recovery/timestamp JSONB) and capture_jobs.retry_of (original job UUID). Existing per-item state values remain unchanged; skipped rows identify needs-attention outcomes and report data remains after explicit retries. No existing queue or media data is removed/resumed. See the [queue reference](reference-capture-queue.md).

## Global Feature Overrides

Migration `0023_unusual_ultragirl.sql` adds non-null JSONB `app_settings.feature_flags`, default `{}`. It stores optional booleans for read-only mode, capture, uploads, editing, colors and debug tools. Absence means inherit the environment/default policy. Strict application validation rejects unknown keys and authentication overrides. Feature updates modify only this column and append an audit event. Owner sessions, preferences, AI settings and saved content are preserved. Environment values take priority over stored overrides; authentication bypass is never stored in this column.

## Stored Image Dimensions

Migration 0024 adds nullable `archived_assets.width` and `height` pixel dimensions. Both must be positive integers together or both null. `byte_size` remains the stored file size in bytes. New image writes through automatic capture, manual upload and swatch ingestion measure the stored bytes with Sharp; duplicate capture updates dimensions without replacing owner metadata. Video dimensions are left null. Older rows remain unknown until the local capture audit measures their retained files; null dimensions alone do not justify an Instagram refresh.

## Retrieval Classification Metadata

`source_metadata.retrieval` stores the active-media retrieval plan: object type, image download, optional video-cover download, video recording, carousel controls/completion and observed image/video slide positions. `carouselWalk.videoSlides` retains video evidence even when there was no downloadable cover asset. Existing `content_type` remains image/video/mixed; image-only carousel is a retrieval-plan distinction. No migration is needed for these JSONB fields.

## Collection Settings and Typed Metadata

Migration `0027_collection_metadata_settings` adds collection `types` and `hashtags` JSON arrays, nullable `metadata_default_type`, and the global `app_settings.metadata_default_type` (initially string). A null collection default inherits the global value. Changing defaults affects new definitions; existing definitions and post values are preserved.

`metadata_properties` stores a UUID, optional collection FK, immutable property key and explicit type (`string`, `integer`, `number`, `boolean`). A partial unique index protects global keys; `(collection_id, key)` is unique within a collection. Collection definitions override matching global keys. Property keys match existing JSON metadata keys exactly. Source metadata remains in `item_metadata` and owner overrides remain in `saved_items.metadata_overrides`; this migration does not convert either.

`collection_palettes` links personal collections to existing `color_sets`, with a composite primary key and cascading FKs. Removing a collection or palette removes associations, not posts/swatches. Previously linked palettes in Trash remain visible and can be retained or detached; new associations require an active palette.

Definition changes evaluate effective types against stored values, including retained source values, owner overrides, memberships and trashed posts. Incompatible changes are blocked. Compatible changes affecting stored values require explicit impact confirmation. Null or absent values are allowed. Integer validation requires safe whole numbers; numeric strings are not coerced.

Metadata definition changes, collection settings, bulk metadata edits and membership moves serialize through PostgreSQL transaction advisory lock `741930`. Existing collection/bulk locks are acquired first where applicable. Bulk validation reads definitions and relevant stored values once per batch and commits atomically. Successful settings mutations add an owner audit event without recording metadata values.

### Global Collection Types — Migration 0028

`collection_types` gives each reusable type a stable UUID and a case-insensitive unique name. `collection_type_memberships` assigns multiple types to a collection through cascading FKs and a composite primary key. `metadata_properties.collection_type_id` adds a type scope, with its own unique `(collection_type_id, key)` index. A check prevents a definition from being both collection-scoped and type-scoped. The global-key index now covers rows with neither scope.

Migration 0028 converts the previous collection `types` JSON labels into shared types and memberships before dropping that array. It includes Food, Nails and Places to visit as initial editable names from the user's examples. Collections with no previous assignment are matched only to an exactly named type, ignoring case. It preserves existing properties, posts, source/owner metadata and filing. It does not classify posts from captions or fill metadata values.

Resolution is global definitions → assigned type definitions → explicit collection definitions. Matching type definitions may share a key only when their types agree or a collection override resolves the difference. Ambiguous assignments or definition changes are blocked, including for empty collections. Reset-to-inherited is unavailable for keys without an unambiguous inherited target. Existing-value checks also run when assigning types and when editing type-owned definitions, using the same lock and confirmation rules as other metadata changes.

The default property type remains global with a nullable collection override. A type-owned property takes the global default at creation unless an explicit type is chosen; changing a default does not reinterpret saved definitions or values.

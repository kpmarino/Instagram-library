# Library Architecture

## Initial foundation

The first implementation establishes TanStack Start with React/TypeScript, PostgreSQL/pgvector and Drizzle migrations, source-independent saved items, archived-asset metadata, tags, collections, custom metadata provenance, and authenticated `POST /api/v1/items`. It includes a minimal responsive shell, meaningful tests and these decisions. Rich UI and retrieval/enrichment adapters are deferred.

## Boundaries

```text
External capture / future Apple Shortcut
  -> POST /api/v1/items (server route, bearer authentication)
  -> input validation / canonical URL
  -> ingestion service
  -> Drizzle -> PostgreSQL

Explicitly started public-preview worker -> S3-compatible storage
                     -> asset metadata in PostgreSQL
```

Neither normalization nor saving makes outbound requests. Original URL is retained as provenance. Canonical URL has a unique constraint so concurrent ingestion cannot create duplicate records. Repeat capture is a read of the original record, not a metadata update. Future mutations should have explicit semantics.

The initial deployment model is single user. A server-side ingestion token gates the only data endpoint. This is not a full user session/login system. Add session auth and CSRF protection before app-internal mutations or exposing a private library UI. Implement token rotation/management, rate limits and a request-size limit at the reverse proxy before public deployment. Do not store the API token in browser code.

## Models

`SavedItem` stores URL provenance, source/source ID, optional original content fields, user title/notes, source metadata, save/create timestamps and archive status. `ArchivedAsset` references an item and identifies an S3-compatible bucket/key, role/order, MIME type, byte size and SHA-256. Binary data is not stored in Postgres. Asset record creation does not itself verify an object exists; a future worker must perform upload and hash verification.

`Tag` and `Collection` have many-to-many joins to items. `ItemMetadata` contains a JSONB value, key, timestamp and provenance (`user`, `imported`, `instagram`, `ai`). Enrichment should add provenance-bearing metadata and must not silently overwrite user fields. Foreign keys cascade item-owned records; deleting a database row does not delete archived objects. Object cleanup requires an explicit future policy.

pgvector is enabled by the initial migration. No model-specific embedding dimension is frozen before selecting an enrichment provider. Semantic indexes and full-text search arrive with search implementation.

## Browser Library

Session and origin checks gate the internal library endpoint. Route files delegate to server services; list/edit query logic stays outside routing. The browser receives only list fields, never password hashes, session digests or ingestion credentials. The official shadcn/ui Base UI Nova components are the default UI system. See [Browser Library Reference](../reference/reference-browser-library.md).

## Media Storage and Source Boundary

The authenticated media route delegates to the media service, which validates supplied files, takes a shared PostgreSQL transaction advisory lock and writes objects sequentially through the server-only S3 SDK. Existing archived_assets metadata carries stable bucket/key, SHA-256 and order; binaries stay outside PostgreSQL. Authenticated streaming supports video byte ranges. No schema migration was required for this phase.

The local provider is SeaweedFS through an optional Compose profile, not a production storage selection. User metadata is untouched. Object and metadata commits are not atomic; deterministic keys allow retries, while orphan cleanup remains deferred. Explicitly queued public previews are now fetched by a separate worker; cookie reuse, disguised/random-delay activity and Saved-collection feeds remain absent. See the [media contract](../reference/reference-media-capture.md) and [acquisition research](../../about-this-repo/planning/14_INSTAGRAM_ACQUISITION_OPTIONS.md).

## Source Metadata from the Browser Test

The single-post test imports browser-selected creator/caption and capture provenance through a validated multipart sourceInfo field. It matches the saved Instagram post identity, preserves owner fields, and records visible-only completeness as partial. Existing creator/caption/sourceMetadata columns are reused without a migration. Private image previews and source-text search support local browsing; public-preview acquisition is now implemented separately; unsaving remains unimplemented.

## Photo Library Organization

The library service queries local collection memberships and derives caption hashtag facets in PostgreSQL. Collection mutations live in a separate server service. An explicit move locks the item and replaces its memberships in a transaction. Bulk ingestion adds a membership only when the canonical item was newly created, in the same per-item transaction. Existing duplicates are read without altering their filing or metadata. Collection-name creation uses a transaction advisory lock to reject case-insensitive application collisions.

The browser composes shadcn Card, HoverCard and NativeSelect into a photo grid, collection navigation and bulk picker. The hover surface shares its details content with the accessible media dialog. Cards load only private archived images. Local organization neither contacts Instagram nor modifies its Saved collections. These behaviors reuse the existing schema and migrations.

## Queue and Collection Lifecycle

The [queue service](../reference/reference-capture-queue.md) owns snapshots and durable cooldown/state transitions outside routes. A separately running worker holds a process advisory lock and shares the media transaction lock with manual uploads. It commits successful files before globally pausing on partial capture failure. PostgreSQL state survives process restarts; S3 credentials never enter browser bundles.

Collection management shares the queue control lock when cancelling jobs, and a collection-name lock for collision checks. Member item locks serialize placement changes. Numbered and infinite browsing share the same filtered query/count contract; infinite mode appends deduplicated local cards.

## Color Workspace and AI Governance

The separate preview adds pure color analysis, source-preserving bulk annotations and workflow flags, settings/audit and a provider-neutral AI reservation gateway. See [Color Workspace Architecture](explanation-color-workspace-architecture.md). External AI drivers remain unconfigured, and the [Instagram Video Review](../../about-this-repo/planning/18_INSTAGRAM_VIDEO_REVIEW.md) adds no acquisition code.

User-invoked browser carousel capture and reviewed tab recording now feed the existing bounded private-media storage service. A separate expiring, single-use, one-item pairing grant allows an extension upload without exposing owner/Instagram cookies. The public preview worker cannot navigate JavaScript carousels; the browser helper and manual recorder are separate acquisition paths. See [browser capture contracts](../reference/reference-browser-capture.md).

## Capture Diagnostics

Normal capture diagnostics use the existing audit event store with a versioned, bounded JSON trace. Source parsing/fetching emits diagnostic steps; the worker persists them outside the media transaction so failed captures remain reviewable. Owner-only administration retrieves the latest 50 attempts. See [capture debugging](../reference/reference-capture-debugging.md) for event coverage, redaction and crash limitations. The trace does not change source access, navigation or retry policy.

## Capture Recovery Boundaries

The queue recovery implementation separates typed ordinary object issues from source restriction/local failure stops. Issue outcomes are persisted on capture_job_items; completed reports join saved object URLs and retain retry_of lineage on subsequent explicit jobs. Scheduling and overrides live in the queue service, independent of TanStack routes, under the existing queue/capture advisory locks. DB/storage failures preserve diagnostic evidence and stop rather than reporting success.

The extension is a user-initiated rendered-page adapter. Helper 0.1.4 prefers the immediate Video player image child and inspects DOM state every 20 seconds while waiting for delayed covers and carousel navigation. It does not reload the source or inspect hidden streams. The normal public-page worker remains an initial-HTML client and cannot observe later DOM insertion. Video recovery uses tab recording; covers and videos remain distinct. See the [queue contract](../reference/reference-capture-queue.md) and [browser capture guide](../how-to/how-to-capture-instagram-in-browser.md).

## Post Image Discovery

The public connector delegates rendition discovery to `src/services/media/instagram-images.ts`. Post identity is verified before inert embedded JSON can seed carousel image groups. Origin/path identity comparisons join exposed renditions without rewriting signed download references. Source selection stays outside routes; crop/size eligibility lives in domain validation, with matching browser-helper regression coverage. The local image-retry command builds a read-only plan and uses the existing durable queue service only on explicit apply. No schema changes are required.

## Global Capabilities and Development Authentication

Pure flag resolution lives in `src/domain/settings/features.ts`; the server policy service reads stored overrides and environment values. Authentication bypass is limited to loopback local/development requests, with an explicit full-login test override and a production guard. HTTP handlers enforce global capabilities before mutations, media upload and bearer ingestion; capture/catalog workers check capabilities before claiming work. A worker operation already in progress may finish. Disabling debug tools hides detailed trace access and stops recording detailed traces on subsequent capture ticks. Policies do not create multiple accounts or per-person roles; this remains a single-owner application.

## Rendered Worker Acquisition

The explicitly started queue now checks retained uncropped files, then renders the selected public post in an isolated Playwright browser context when retrieval is needed. Rendered-DOM readiness precedes the existing source-independent signed-link/media validation and sequential S3 persistence. The renderer stays in a server-only service outside TanStack routes. It holds the same shared capture lock, uses no personal browser state and closes its temporary context after each post. HTTP-only parsing remains a fixture-level adapter; it is no longer the queue's source acquisition path. No schema migration is needed because acquisition provenance uses existing source metadata. See the [runtime contract](../reference/reference-capture-queue.md#rendered-page-acquisition).

## Carousel Traversal Boundary

`rendered-carousel.server.ts` adapts the existing active-frame browser-helper detector to the worker's temporary browser. The domain walker owns first-slide rewind, ordered visits, duplicate-file handling, the 20-slide bound and end/stall decisions. The server adapter owns safe page evaluation, source checks, delayed readiness and the owner's 6–10-second navigation pause. `capture-timing.ts` centralizes the worker's minimum one-second waits and bounded deadlines. A complete image walk clears missing-slide flags; actual video remains a separate recovery need. The shared capture lock covers the whole rendered walk and sequential storage operation. No schema migration or personal browser profile is needed.

Stored media dimensions are asset metadata, measured server-side from image bytes rather than rendered CSS. Migration 0024 adds nullable pixel width/height alongside byte size. The local completeness audit shares retained-image integrity validation with the capture worker, keeps selection rules in domain code, and delegates selected refreshes to the existing queue service. An audit/backfill reads local PostgreSQL/S3 only; Instagram retrieval remains a separately paced queue operation.

Queued video capture records the selected rendered media element through its native capture stream and MediaRecorder while the capture browser remains open. Carousel visitation is awaited so recording finishes before navigation. Successful WebM bytes join the existing bounded media pipeline with recorded-playback provenance; they are re-encoded playback, not original downloads. Covers alone cannot short-circuit a missing-video attempt. Recording failures preserve covers and recovery issues. The [queue contract](../reference/reference-capture-queue.md#automatic-playback-recording) defines limits and fallback behavior. This adds no schema or credentials to the browser bundle.

## Collection Settings and Metadata Definitions

The Settings route validates navigation state and composes the existing settings shell. Collection gear links select `/settings?section=metadata&collectionId=<uuid>`; the global Metadata section omits the collection ID. `MetadataSettings` owns collection drafts, loading and save/impact feedback; `MetadataPropertyEditor` owns definition editing; `PropertyTypeSelect` shares type/default control behavior across both forms. Existing shadcn Field, Input, Button and Card primitives provide tokens and accessibility behavior.

Source-independent definitions, type checks and input schemas live in `src/domain/metadata/properties.ts`. `src/services/metadata/properties.server.ts` resolves inheritance, associates palettes, checks the impact of changed definitions and validates existing bulk writes/moves. The authenticated same-origin library HTTP service dispatches these operations through the existing editing feature policy. No provider calls, new runtime dependencies or credentials are introduced. See [database contract](../reference/reference-database.md#collection-settings-and-typed-metadata).

The first slice stores collection hashtags but does not yet apply automatic hashtag groups or generic typed search filters. Post editing still uses the existing metadata UI; new type-specific post inputs and per-change bulk Set/Clear controls belong to subsequent slices. Palette purpose labels, composed post palettes, video color sampling and AI integration also remain planned.

### Global Type Metadata and Compact Editing

`CollectionTypeSettings` manages the shared type catalog. `MetadataSettings` renders the selected General or Metadata page; `MetadataPropertyEditor` reuses the row structure for read, inline edit and add states. Scope is an optional collection ID or collection-type ID, never both. The domain resolver merges global/type/collection definitions and detects ambiguous types; the server checks collection assignments and all affected stored values before committing. Migration 0028 preserves prior labels as shared types and associations.

The preview was checked against a separate local copy of the 302 captured post records and their collection/source/owner metadata, plus existing palette names. Media objects, credentials and the active queue were not copied. The primary library was read in a read-only transaction and not migrated or edited. No content values or provider calls were generated from this inspection.

## Bulk Import and Durable Capture

`import-link.server.ts` composes duplicate-safe saving, initial collection filing and queue scheduling in a per-link transaction. It shares the queue advisory lock with manual scheduling and worker transitions. Queued import jobs accept up to 250 entries; active snapshots remain fixed. Per-result capture states survive client import checkpoints. Existing history is retained and source restrictions are never retried implicitly. Queue capacity failure rolls back the new saved link and membership, while other successful lines remain committed. This adds no schema, account-state transfer or source requests to the HTTP import handler.

## Dedicated Account Capture Runtime

`capture-profile.server.ts` owns app-only profile location/permissions, non-secret status and mode, manual login lifecycle, and shared browser creation for rendered and file capture. Persistent contexts reuse Chrome-managed account state without exporting it. Source identity/navigation/media policies and queue/storage services remain the acquisition boundary. `capture-profile-control.server.ts` exposes only loopback local/development setup after owner/Origin and feature checks; it can stop only the login child it launched. Chrome owns exclusive profile locking. Browser setup pauses existing work; it does not resume jobs or rewrite failures. Profile mode is host-local rather than a database credential setting. Existing public-mode historical descriptions above are superseded only when the owner explicitly enables this dedicated profile.

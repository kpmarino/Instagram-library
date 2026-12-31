# Browser Library Reference

## Interface

When authentication is required, sign in with the owner password. Add a URL with an optional title and notes, search title/notes/canonical URL/creator/caption, and edit titles and notes. Results are ordered by save date then ID, with 25 items per page. Search is a literal case-insensitive substring query; it is not semantic or indexed full-text search. Empty, loading, error and duplicate feedback states are explicit.

The shadcn/ui Base UI Nova preset is the component default. Source primitives are in `src/components/ui`; application compositions are in `src/components/library`. The photo grid uses one column on narrow screens, two on small screens and three on wide screens. Collections appear beside it on desktop and above it on mobile. Hovering a card or focusing its article opens a detail box; Details opens the full viewer on touch and keyboard. Dialogs provide labelled controls, keyboard focus handling and a close/cancel action. Notes are truncated in lists and fully editable in the dialog. URLs open in a separate tab with opener isolation. Bulk imports automatically schedule eligible Instagram media; Add link and the ingestion API still save records without starting capture.

## Internal Endpoint

`GET /api/library?q=...&page=0` requires a valid owner session unless the loopback development login bypass is active. It returns `items`, `hasMore`, `total`, `totalPages`, `collections` (ID/name/pinned/global count), `hashtags` (tag/global count), and `totals` (all/unfiled counts). Search is limited to 200 characters and page numbers to 0–10000. Responses use `Cache-Control: no-store`.

`POST /api/library` requires JSON and an Origin equal to the request URL's origin. Request bodies are limited to 32 KiB.

| Action    | Input                          | Result                                            |
| --------- | ------------------------------ | ------------------------------------------------- |
| `login`   | `password`                     | Creates session cookie; 200 or 401                |
| `logout`  | None                           | Deletes current session and clears cookie         |
| `capture` | `input: {url, title?, notes?}` | 201 new; 200 existing, without metadata overwrite |
| `edit`    | `input: {id, title, notes}`    | 200 saved; 404 missing                            |

When authentication is required, only login is permitted without a session. Titles have a 500-character limit; notes have a 20000-character limit. Edit rejects extra input fields and cannot change URL, source or saved date. Login throttles at ten attempts per minute per server process. Errors use generic persistence messages; credentials and connection details are not returned.

## Session Model

Opaque 256-bit tokens live in an HttpOnly, SameSite=Strict cookie. Only token digests are stored in `owner_sessions`. Expiry is enforced on every request; expired rows are cleaned on login. HTTPS requests receive Secure cookies. Logout revokes the database session. A password-hash change alone does not revoke existing sessions; delete sessions when resetting credentials.

## Limits

Single owner; no roles, public sharing, password reset UI or token manager. No PWA caching, Instagram export import, manual tag editing, media backup or AI enrichment. Production proxy/origin handling, a shared rate limiter, TLS and backup operations need separate verification before deployment.

## Bulk Capture

The Bulk add dialog accepts up to 10,000 nonblank entries and 2,000,000 characters. It validates once, skips invalid entries locally and prepares an ordered queue of at most 100 valid links per request. Long URLs produce smaller blocks so each still fits the endpoint's 20,000-character and 32 KiB JSON limits; encoded block text is capped at 30,000 UTF-8 JSON bytes to reserve room for request framing and the collection UUID. The server's per-request bounds remain unchanged.

Only one block runs at a time. Progress records completed blocks and combines per-link outcomes using the original pasted line numbers, with results paged 100 at a time. A failed request pauses the queue; Resume import retries that block and continues without resending acknowledged blocks. A lost response may have committed some links, so duplicate-safe ingestion handles the uncertain block on retry. Individual per-link failures are reported without stopping later blocks. Edit list clears the queue checkpoint; Retry failed links prepares only final failed URLs.

The import checkpoint lives in the open dialog. Each successful Instagram link is also added to the durable media-capture queue in the same database transaction as saving and initial filing. Closing/reloading discards unsent blocks; committed links and their capture entries remain. Keep the dialog open until import finishes. Existing metadata and collection placement are preserved. No schema migration is required.

Per-link results distinguish media capture queued, already queued, disabled by Administration, and existing capture history needing review. Imported links share queued import jobs of at most 250 posts, with the existing 100-open-job limit. Active jobs are never extended. A full queue rolls back that link and its initial filing, reporting Failed so it can be retried safely. Saved but never attempted duplicates can be queued; existing attempts are retained, with unresolved issues requiring an explicit queue retry. Pauses, restriction stops and saved pacing are preserved. Queued does not mean downloaded; follow the media capture queue for actual outcomes.

Authenticated `POST /api/library` accepts `{action: "bulk-capture", text: "...", collectionId: "UUID or null"}` under the same session and Origin checks. Text is bounded to 20,000 characters and 1–100 nonblank lines. The existing 32 KiB streamed request limit also applies. Unsupported batch structure returns 400 before any writes. Individual invalid URLs are skipped while valid entries are processed.

Supported line formats are a plain HTTP(S) URL, a URL preceded by a bullet (`-`, `*`, `•`) or number (`1.` or `1)`), a complete Markdown link, or an angle-bracket URL. Each line must contain exactly one URL without embedded whitespace or credentials. Markdown labels are ignored. Arbitrary prose/JSON/CSV/code fences are not interpreted as instructions or metadata.

Returns 200 with `results` (line number, URL, status and optional error) and `counts` (saved, duplicate, invalid, failed). Persistence failures are isolated to their entry, with generic error text. Successful entries commit independently; no all-or-nothing batch transaction exists. Re-imports use the existing canonical URL conflict handling and preserve metadata. No schema migration is needed.

## Collections and Caption Hashtags

GET additionally accepts `collection=all|unfiled|UUID` and `hashtag=...` (up to 200 characters, without the leading #). Both combine with search and pagination. Items include collection memberships, caption hashtags, archived-file/video counts and the first archived image preview. Counts are global, independent of active filters. The hashtag picker lists the first 100 distinct caption hashtags alphabetically; the endpoint can filter any stored caption hashtag.

POST actions require the existing owner session, JSON/body limit and same-Origin checks:

| Action              | Input                                     | Result                                        |
| ------------------- | ----------------------------------------- | --------------------------------------------- |
| `create-collection` | `input: {name}`                           | 201 with collection; 400 invalid or duplicate |
| `move-item`         | `input: {id, collectionId: UUID or null}` | 200 saved; 400 invalid/missing target or item |

Names are trimmed, 1–80 characters, and application-created names reject case-insensitive duplicates under a shared transaction advisory lock. The database's existing name uniqueness constraint remains case-sensitive. Move locks the item, validates the target, then atomically replaces its memberships with one destination. Null makes it Unfiled. Titles, notes, source metadata, save dates and media remain intact. Existing multiple memberships are displayed; an explicit Move replaces them all.

Bulk add uses one searchable collection combobox. Open it to scroll existing choices, type to filter, or enter a new name. Selecting Create, pressing Enter without a highlighted choice, or leaving the field saves and selects an unmatched trimmed name. Exact names reuse a saved collection case-insensitively, including a saved collection named Unfiled. Clearing the field or explicitly choosing Unfiled (no collection) selects no membership. Escape restores the prior choice. Creating a collection commits immediately, even if the import is later cancelled. Import waits for an in-flight collection save and uses its returned ID; a failed save retains the draft/error and prevents ingestion. The same picker and save guard are used by Create/Move collection dialogs. Optional `collectionId` defaults to null; a missing target is rejected before ingestion. Each new item and its collection membership commit together. Canonical duplicates keep their existing memberships and metadata. Individual entry failures remain retryable through the bulk report.

Hashtags are derived on read from stored captions, using PostgreSQL `regexp_matches` and `lower`. A hashtag begins at the start or after a non-alphanumeric/non-underscore boundary; its value contains alphanumerics and underscores. Exact normalized values match, so #nail does not match #nails. Duplicates within a caption count once per post. Unicode alphanumeric handling follows the database locale. Captions without hashtags contribute no facets. These source hashtags do not write user tags or choose collections. No upstream calls, workers or schema changes are involved; facets currently scan stored captions and are intended for the personal library scale.

## Collection Menus and Browsing Modes

Migration 0003 adds `collections.pinned`, default false. Pinned groups sort first, then by name. The three-dot menu provides Rename, Quick add links (preselected bulk destination), Move items, Pin/Unpin and Delete collection. Authenticated POST `manage-collection` accepts strict `input` with `kind` and `id`: rename adds `name`; pin adds `pinned`; move adds `destinationId` (UUID or null); delete needs only ID. Names retain the 1–80 character and case-insensitive collision rules.

Move items locks member items and replaces all their memberships with one destination or none; the source group remains. Delete removes only the group/join rows and cancels its queued or active jobs. Items, owner metadata and archived media stay intact. Active cancellation starts its configured collection cooldown.

`total` counts matching results after combined filters; `totalPages` is at least one. Numbered pages show first/last and nearby pages with ellipses for gaps. Infinite scrolling appends 25-item pages, deduplicates by item ID and provides Load more. Filter/mode changes reset to page zero. Both modes query local data only. See [Capture Queue](reference-capture-queue.md) for separately started source requests.

## Development Authentication and Global Capabilities

Loopback development requests use the configured [development login bypass](../how-to/how-to-control-development-features.md). Production and non-loopback requests still require owner sessions. `LIBRARY_AUTH_REQUIRED=true` enables full sign-in testing in development. The existing bearer ingestion and single-use browser pairing tokens remain required independently.

Administration exposes global feature settings for the current single-owner installation. `GET /api/library?view=features` returns effective boolean flags, persisted overrides, environment-locked controls and authentication mode. Authenticated `POST` action `feature-flags-save` accepts only known optional boolean flags. It stores a complete override set and an audit event; owner identity, appearance and AI policy remain unchanged. Disabled capabilities return 403 before performing their action. Global settings remain accessible in read-only mode so the owner can restore capabilities.

## Capture Report Browsing

Activity history uses page scrolling. A run report occupies a full-width table row rather than a narrow column. Its summary and controls remain static above one scrollable issue body within the card. The body is capped at 60% of the dynamic viewport height and supports keyboard scrolling; the activity history adds no enclosing vertical scroll container. Images/Videos/Unknown filters use stored content classification, recorded video evidence and video-recovery requirements. Mixed posts appear in both image and video filters; uncertain posts remain Unknown. Select all applies only to shown unresolved issues. Changing type clears the selection, and Retry remains an explicit separate action. Individual checkboxes preserve report order; successful/resolved issues are not selected.

Capture reports hide resolved issues initially and offer Show resolved for historical inspection. Attention counts reconcile later successful captures and retained media; completed entries cannot be selected for retry. Original captured/skipped run totals remain historical. See [issue reconciliation](reference-capture-queue.md#current-attention-versus-historical-issues).

## Initial Rendering and Refresh

The root document links the complete application stylesheet in its head. Geist fonts are requested normally by that stylesheet, without speculative font preloads. Styling is available to the browser before application JavaScript hydrates; development uses that same explicit stylesheet path instead of a second synthetic stylesheet and its hydration handoff.

The server-rendered library contains the header, collection navigation, search/filter/sort controls, reserved account and queue space, and a responsive gallery skeleton with the same media proportions as real cards. Item requests run after hydration and replace those placeholders. The first three gallery previews load eagerly with high fetch priority; subsequent previews retain native lazy loading. Browsers may report an informational lazy-loading intervention for those later images. Pending counts use a loading value instead of a false zero/empty library. Resolving initial authentication does not repeat the same gallery request. Server authorization continues to govern data and mutations; placeholders do not expose owner data.

A small deterministic head script restores this browser's last synchronized appearance before the body paints. Only mode, palette/color tokens and accessibility flags are cached in local storage. Settings fetched from the server and successfully saved changes update that cache; unsaved appearance previews do not. Default preference effects wait for actual settings instead of temporarily resetting saved appearance. With no cache or unavailable storage, the bootstrap uses the system theme; server settings remain authoritative when they arrive. A new browser may therefore reconcile its first appearance when settings load. The root suppresses the expected attribute difference from pre-paint appearance, while the script source itself is identical in server/client builds.

See the [loading verification note](../../about-this-repo/.working/audits/2026-12-18-loading-shell.md) for scoped evidence and limitations. No gallery contents, identity, authentication tokens or server credentials are stored in this appearance cache.

## Collection and Global Metadata Settings

The settings icon beside a collection opens General. General and Metadata are distinct addressable pages, using `section=collection-general` and `section=metadata` with the collection ID; they are not scroll anchors on one long form. General selects globally defined collection types and associated palettes, and edits hashtags. The captured catalog has enough palette names to need a bounded, keyboard-scrollable selection area.

Main Settings → Collection types creates and renames reusable types. Opening a type shows its own metadata definitions. Main Settings → Metadata defines properties shared across the whole library. Collections inherit global properties, then assigned type properties, with explicit collection overrides taking precedence. Different property types under the same key must be resolved before an ambiguous assignment/change can save.

Properties use the installed shadcn Table composition with Property, Type, Source and Actions headings. One shared editor serves global, type and collection settings. Edit or Override replaces the type and actions in that row; the final blank row uses the same columns and an Add button. Property names remain stable keys when editing existing definitions. Controls have associated field labels, inline Save/Cancel icons and keyboard navigation; Escape cancels and restores focus to the initiating action. Narrow screens scroll the table horizontally within a labelled, focusable region, retaining source information. Empty lists use the shadcn Empty composition. The default property type uses a compact 224px field, not the full panel width. Helper copy uses the readable foreground color; placeholders remain muted and italic so hints are distinct from entered values and guidance. See [UI Component Standards](../standards/ui-component-standards.md).

General settings, metadata defaults and property definitions save independently. Definition changes affecting compatible stored values require Apply after an impact count. Incompatible values block the change. Existing bulk JSON edits and membership moves also validate effective metadata types. No implicit conversion or source-value rewrite occurs. The existing owner authentication, origin checks and editing feature flag cover collection-type management and metadata mutations.

Configured hashtags remain stored settings in this slice; automatic hashtag groups and generic typed search/post editors are still pending.

## Grouping and Original Post Date Search

The Group by control immediately precedes Sort. None preserves the flat gallery. Author, Post month, Status (New/Done/Used), Media type, Archive status and First hashtag create labelled sections inside the current collection/search/filter results. Month groups are newest first; other groups are alphabetical; unknown values are last. The existing Sort orders items within each group, with pinned items first within that group. Grouping changes presentation only and never writes memberships or owner metadata.

First hashtag means the alphabetically first normalized stored caption/manual hashtag, with one section per item; posts are not repeated for every tag. The hashtag filter still matches any hashtag. Media grouping uses the same Video/Non-video/Unknown classification as the media filter, including active stored-video evidence. Archive grouping uses the stored archive status, whereas the existing Incomplete/Missing video filters retain their recovery rules.

Post date opens a labelled date form beside the search workflow. Choose Single date or Date range, then Apply dates; range endpoints are inclusive. Clear date filter removes only the applied dates. Cancel and Escape discard the open draft; Escape returns focus to the date button. Fields stack at narrow widths. Search text and all existing filters combine with the applied dates.

Month grouping and date search use the original Instagram publication calendar date stored in `sourceMetadata.publishedDateText`. Recognized formats are full English month/day/year and ISO `YYYY-MM-DD`; impossible dates, relative dates, missing years and non-Instagram records have no post date. No timezone conversion, save-date fallback, upstream requests or metadata backfill occurs. Unknown dates appear under Unknown post date without a date constraint and are excluded from constrained searches.

GET `/api/library` additionally accepts `groupBy=none|author|month|status|media|archive|hashtag` (default none), `dateFrom=YYYY-MM-DD` and `dateTo=YYYY-MM-DD` (optional inclusive bounds). Invalid dates, reversed ranges and unsupported grouping return 400. A single date uses the same bound twice. Items add nullable `postDate` and `groupKey`. `groups` contains `{key, count}` for all matching items, or an empty array in flat mode. `total`, group counts, pagination and Select all use the same predicates. Server grouping precedes 25-item pagination, so a group may continue on later pages; headings show the number on the current page/infinite list versus the full group total. Groups already loaded grow in place during infinite scrolling. Date/filter/group changes reset the page and selection and hide old result groups while replacement data loads.

No schema migration or new runtime dependency is required. Verification and actual review state are recorded in [the grouping audit](../../about-this-repo/.working/audits/2026-12-30-library-grouping/README.md).

### Collection View UAT

On the collection-uat feature branch, group headings are keyboard-operable collapsible controls. The external-link icon beside an Instagram author opens that profile in a separate tab without toggling the group; post metadata and hover details share the same validated profile link. Unknown authors and non-Instagram sources do not get inferred Instagram links.

Group by and Sort are stored independently for each collection, All items and Unfiled in this browser's `personal-library:collection-views:v1` local-storage entry. Returning to a collection or reloading restores its choices; unavailable storage falls back to in-memory choices. Collapse/Expand all sets the default for every group in the current collection and grouping choice, including groups loaded later. Individual toggles are stored as exceptions. Collapsed state survives revisits and reloads independently per collection and grouping choice. No collection memberships or owner metadata change. This feature is available on localhost for owner UAT; formal review/PR/merge are deferred until owner approval.

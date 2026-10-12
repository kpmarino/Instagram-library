# Color Workspace Architecture

## System Boundaries

The library route delegates authenticated, same-Origin mutations to server services. Pure color conversion, perceptual distance, local pixel clustering, list parsing and preference validation live in domain modules. The browser decodes only owner-selected files or private archived images. Neither palette analysis nor color matching contacts Instagram or product sites.

```mermaid
flowchart LR
  Files[Selected images or folder] --> Canvas[Bounded browser pixel analysis]
  Archive[Private archived images] --> Canvas
  Canvas --> Palette[Region palette]
  Palette --> Catalog[Imported product colors]
  Catalog --> Match[CIELAB rankings]
  Match --> Service[Authenticated workspace service]
  Service --> PG[(PostgreSQL)]
  Files --> Upload[Existing media upload service]
  Upload --> S3[(Private S3)]
  Owner[Owner session] --> Gateway[AI gateway and reservation]
  Gateway --> Adapter[Configured server adapter]
  Gateway --> Ledger[(Request and conversation ledger)]
```

## Persistence and Provenance

Migrations 0004–0006 add item favorite/pin/workflow/Trash/manual tags/alt text/display overrides, collection favorites, asset alt text/workflow, settings, swatches, audit events, AI ledger and saved color analyses. Binaries remain in private S3. Swatches retain the original notation and normalized sRGB, source label/product URL and optional local image-item reference. No RGB values are invented for named real products.

Captured caption/creator/source metadata remain source records. Owner edits live separately in metadata_overrides; effective caption/creator drive display and search. Caption hashtags union with manual hashtags for filtering. Canonical duplicate ingestion remains a read of the existing item and preserves workflow, tags, flags and owner annotations.

Bulk operations lock selected item rows in stable order and share the queue coordination lock. Move replaces memberships atomically. Trash sets deleted_at and skips queued source work without deleting assets; a worker that encounters a trashed in-flight item skips it. New source jobs exclude local swatch items and Trash. Restore clears deleted_at. Historical group deletion still removes the group only.

## Local Color Pipeline

Pixel analysis downsamples to a maximum 512-pixel dimension and at most 4096 visible samples. Twelve deterministic Lloyd iterations produce up to five RGB clusters. Transparent pixels are excluded. The user-defined region provides object isolation; no semantic nail identification is claimed. Catalog ranking converts sRGB to D65 CIELAB and uses Euclidean ΔE76. CMYK is an unprofiled approximation, not an ICC-managed print conversion. Product finishes, lighting and camera/display calibration require owner judgement.

The technique is supported by [OpenCV's color quantization documentation](https://docs.opencv.org/4.x/d1/d5c/tutorial_py_kmeans_opencv.html); this application implements its bounded TypeScript clustering locally without an OpenCV dependency. Rectangular region controls provide a non-AI path. Semantic masks, polygon tools, color calibration and finish-aware ranking remain future work.

## AI Governance Boundary

The provider-neutral adapter contract accepts an authenticated archived image reference, bounded prompt, task and AbortSignal. Concrete provider drivers are not wired yet. OpenAI, xAI, Google, Microsoft, Anthropic and local endpoints can implement the same contract, but their authentication, image-token accounting and billing must be verified independently. Credentials/endpoints remain server configuration, never browser inputs. No external AI request is made in the current app.

The gateway validates a live owner-session digest and an active archived image, then serializes monthly reservations with a PostgreSQL advisory lock. It reserves configured worst-case input/output tokens and USD micro-units before dispatch, checks monthly requests/tokens/cost, applies a deadline and validates returned usage/output bounds. Successful requests settle actual usage; uncertain failures retain reservations instead of permitting repeated budget consumption. The adapter must independently bound image/text input and honor output/deadline limits. A gateway cannot enforce a provider's account-wide spend cap; provider-console quotas remain separate pending setup.

Each ledger entry stores conversation/request IDs, actor digest, provider/model/task, bounded prompt plus asset reference, bounded response, token usage, reservation/settled cost and status. Image bytes and credentials are not logged. The app currently rejects AI activation and analysis calls with an explicit configuration message. Retention, reconciliation tooling and concrete drivers are still required before paid activation.

## Settings, Audit and Accessibility

Preferences persist in the single-owner settings row. Client effects apply semantic tokens, listen for system theme changes and respect reduced motion. Custom light text/background and button foregrounds must maintain at least 4.5:1 contrast, following [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html). This validation is not a full WCAG conformance claim.

Login successes/failures/throttles, local authenticated library views and workspace mutations are logged without passwords, raw cookies, IP addresses or third-party analytics. Admin summaries show recent events and aggregate request/token/cost records. End-user/admin settings are sections in one authenticated-owner app, not RBAC. Audit/AI retention and multiuser permissions require further decisions.

## Preview Isolation

The color-workspace worktree runs on port 3001 against a separate local PostgreSQL copy. Source capture is disabled with PREVIEW_ONLY=1, and the preview worker refuses to start. The primary database and capture process at port 3000 continue unchanged. Existing S3 media can be read through the copied metadata; new fixture uploads have separate item/hash keys. The preview is a test snapshot, not automatic synchronization with the live capture library.

## Color Sets and Website Import Extension

Migrations 0007–0008 add color sets, many-to-many product memberships, image provenance references and an owner display name. The settings route composes reusable forms and owner audit tables. The new product-catalog service validates and pins public DNS addresses before HTTPS reads; it is independent of the unchanged Instagram connector. Website previews and selected first-image imports are explicit owner actions. See [UI and source decisions](../../about-this-repo/planning/19_LIBRARY_UI_AND_COLOR_SETS.md) and [network bounds](../reference/reference-website-color-import.md).

## Automatic Product Catalog Queue

Migrations 0009–0011 add durable catalog imports/tasks. A separate worker claims one operation at a time, discovers root-linked color collections, follows pagination, reads configured listing/detail images, archives selected bytes privately and extracts color server-side through bounded Sharp decoding and the existing domain clustering algorithm. Jobs survive browser closure. Access failures and interrupted work pause for explicit review/resume; cancelled jobs remain cancelled. Shared products reuse bytes and gain memberships without clearing owner metadata. This worker is independent of the unchanged Instagram connector. See [catalog requirements](../../about-this-repo/planning/20_AUTOMATIC_CATALOG_IMPORTS.md).

Color sets and swatches have their own lifecycle and collection membership. Dedicated reference media reuse private asset storage through reserved local item namespaces, excluded from personal library queries and facets. Favoriting, annotating or pinning a swatch does not promote it into the personal archive. Existing personal images can supply swatch samples without changing their personal-library identity. Website product links remain swatch provenance, separate from the media's private storage URL.

# Data Model

**Project:** Instagram Library
**Owner:** Keily
**Status:** Draft
**Last Updated:** 2026-10-09

## Scope

The current schema is source independent and single user. Original URL and source metadata carry provenance; user fields have explicit editing semantics.

## Authentication Tables

Owner sessions are implemented by migration 0001; multiuser identities and capture-token management remain deferred.

## Application Tables

| Table                           | Purpose                                                              | State              |
| ------------------------------- | -------------------------------------------------------------------- | ------------------ |
| `saved_items`                   | Capture/source metadata, user title/notes, timestamps, archive state | Implemented        |
| `archived_assets`               | Bucket/key, MIME type, size, SHA-256, role/order                     | Implemented schema |
| `tags`, `collections`           | Library taxonomy                                                     | Implemented schema |
| `item_tags`, `item_collections` | Many-to-many joins                                                   | Implemented schema |
| `item_metadata`                 | JSONB custom values and provenance                                   | Implemented schema |

Canonical URL has a unique index. Relationships cascade item-owned metadata; object storage deletion remains a separate policy. See [Database Reference](../../docs/reference/reference-database.md) for exact implemented behavior.

## Enums and Lookups

Archive statuses: pending, fetching, archived, partial, unavailable, failed. Metadata provenance: user, imported, instagram, ai. Constraints enforce these values.

## Migration and Governance

Versioned Drizzle SQL enables pgvector. No embedding dimension is selected yet. Future changes require new migrations, refreshed reference docs and regression checks. Keep imported source data and generated values distinguishable from user edits.

## Related Documents

[Architecture](../../docs/explanations/explanation-architecture.md).

## Owner Sessions

Migration 0001 adds owner_sessions with a hashed opaque token primary key, expiry and creation date. It is single-owner authentication; there is no ownership column or multiuser model.

## Collection Filing and Source Hashtags

Collection creation and item moves now use the existing collections/item_collections tables. The schema continues to support many-to-many memberships; the current Move action explicitly replaces memberships with one destination or none. Each new bulk item and its selected membership commit together; duplicates preserve prior memberships. Caption hashtags are derived on read, separate from manual tags. No schema migration is required. See the [Browser Library Reference](../../docs/reference/reference-browser-library.md) for limits and transaction semantics.

## Queue and Pinned Collections

Migration 0002 adds singleton `capture_queue` controls/timestamps, `capture_jobs` scope/state/cooldown and `capture_job_items` ordered snapshot/progress. Partial unique indexes enforce one active job and one pending job per scope. Job/item foreign keys cascade deleted rows; queue scope/name are historical snapshots. Migration 0003 adds `collections.pinned` default false. Group deletion cascades memberships rather than saved items or media. See [Queue Reference](../../docs/reference/reference-capture-queue.md) for lifecycle constraints.

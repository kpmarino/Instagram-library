import {
  pgTable,
  uuid,
  text,
  timestamp,
  jsonb,
  integer,
  boolean,
  bigint,
  primaryKey,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { PropertyType } from '../../domain/metadata/properties'
import type { RelatedLink } from '../../domain/items/related-links'
const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
export const savedItems = pgTable(
  'saved_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    originalUrl: text('original_url').notNull(),
    canonicalUrl: text('canonical_url').notNull(),
    source: text('source').notNull(),
    sourceId: text('source_id'),
    favorite: boolean('favorite').notNull().default(false),
    pinned: boolean('pinned').notNull().default(false),
    workflow: text('workflow').notNull().default('new'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    manualHashtags: jsonb('manual_hashtags')
      .$type<string[]>()
      .notNull()
      .default([]),
    altText: text('alt_text'),
    metadataOverrides: jsonb('metadata_overrides')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    title: text('title'),
    notes: text('notes'),
    relatedLinks: jsonb('related_links')
      .$type<RelatedLink[]>()
      .notNull()
      .default([]),
    contentType: text('content_type'),
    creator: text('creator'),
    caption: text('caption'),
    sourceMetadata: jsonb('source_metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    savedAt: timestamp('saved_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: createdAt(),
    archiveStatus: text('archive_status').notNull().default('pending'),
  },
  (t) => [
    check('item_workflow_valid', sql`${t.workflow} IN ('new','done','used')`),
    uniqueIndex('items_canonical_url_unique').on(t.canonicalUrl),
    check(
      'items_archive_status_valid',
      sql`${t.archiveStatus} IN ('pending','fetching','archived','partial','unavailable','failed')`,
    ),
  ],
)
export const archivedAssets = pgTable(
  'archived_assets',
  {
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    disabledReason: text('disabled_reason'),
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => savedItems.id, { onDelete: 'cascade' }),
    bucket: text('bucket').notNull(),
    objectKey: text('object_key').notNull(),
    originalUrl: text('original_url'),
    role: text('role').notNull(),
    mimeType: text('mime_type').notNull(),
    byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
    width: integer('width'),
    height: integer('height'),
    sha256: text('sha256').notNull(),
    position: integer('position').notNull().default(0),
    altText: text('alt_text'),
    workflow: text('workflow').notNull().default('new'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'asset_dimensions_valid',
      sql`(${t.width} IS NULL AND ${t.height} IS NULL) OR (${t.width} IS NOT NULL AND ${t.height} IS NOT NULL AND ${t.width} > 0 AND ${t.height} > 0)`,
    ),
    check('asset_workflow_valid', sql`${t.workflow} IN ('new','done','used')`),
    uniqueIndex('assets_object_unique').on(t.bucket, t.objectKey),
    check('assets_size_nonnegative', sql`${t.byteSize} >= 0`),
    check('assets_sha256_valid', sql`${t.sha256} ~ '^[a-f0-9]{64}$'`),
  ],
)
export const tags = pgTable('tags', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
})
export const collections = pgTable('collections', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  description: text('description'),
  hashtags: jsonb('hashtags').$type<string[]>().notNull().default([]),
  metadataDefaultType: text('metadata_default_type').$type<PropertyType>(),
  pinned: boolean('pinned').notNull().default(false),
  favorite: boolean('favorite').notNull().default(false),
  createdAt: createdAt(),
})
export const itemTags = pgTable(
  'item_tags',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => savedItems.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.tagId] })],
)
export const itemCollections = pgTable(
  'item_collections',
  {
    itemId: uuid('item_id')
      .notNull()
      .references(() => savedItems.id, { onDelete: 'cascade' }),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.collectionId] })],
)
export const itemMetadata = pgTable(
  'item_metadata',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => savedItems.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    value: jsonb('value').$type<unknown>().notNull(),
    provenance: text('provenance').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'metadata_provenance_valid',
      sql`${t.provenance} IN ('user','imported','instagram','ai')`,
    ),
  ],
)
export type SavedItem = typeof savedItems.$inferSelect

export const ownerSessions = pgTable('owner_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: createdAt(),
})

export const captureQueue = pgTable(
  'capture_queue',
  {
    id: integer('id').primaryKey().default(1),
    ownerName: text('owner_name').notNull().default('Owner'),
    paused: integer('paused').notNull().default(0),
    stopReason: text('stop_reason'),
    stopCategory: text('stop_category'),
    nextCollectionAt: timestamp('next_collection_at', { withTimezone: true }),
    nextPostAt: timestamp('next_post_at', { withTimezone: true }),
  },
  (t) => [
    check('capture_queue_singleton', sql`${t.id} = 1`),
    check('capture_queue_paused_valid', sql`${t.paused} IN (0,1)`),
  ],
)
export const captureJobs = pgTable(
  'capture_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    scope: text('scope').notNull(),
    retryOf: uuid('retry_of'),
    name: text('name').notNull(),
    status: text('status').notNull().default('queued'),
    pacingEnabled: boolean('pacing_enabled').notNull().default(true),
    forceRefresh: boolean('force_refresh').notNull().default(false),
    videoOnly: boolean('video_only').notNull().default(false),
    cooldownMinutes: integer('cooldown_minutes').notNull().default(20),
    createdAt: createdAt(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [
    check(
      'capture_job_status_valid',
      sql`${t.status} IN ('queued','active','completed','cancelled')`,
    ),
    check(
      'capture_cooldown_valid',
      sql`${t.cooldownMinutes} BETWEEN 10 AND 1440`,
    ),
    uniqueIndex('capture_single_active')
      .on(sql`(1)`)
      .where(sql`${t.status} = 'active'`),
    uniqueIndex('capture_scope_open_unique')
      .on(t.scope)
      .where(sql`${t.status} IN ('queued','active')`),
  ],
)
export const captureJobItems = pgTable(
  'capture_job_items',
  {
    jobId: uuid('job_id')
      .notNull()
      .references(() => captureJobs.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => savedItems.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    issue: jsonb('issue').$type<{
      category: string
      reason: string
      recovery: 'images' | 'video' | 'review'
      recordedAt: string
      resolvedAt?: string
    }>(),
    status: text('status').notNull().default('queued'),
  },
  (t) => [
    primaryKey({ columns: [t.jobId, t.itemId] }),
    check(
      'capture_item_status_valid',
      sql`${t.status} IN ('queued','awaiting_capture','captured','skipped')`,
    ),
  ],
)

export const colorSets = pgTable('color_sets', {
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  favorite: boolean('favorite').notNull().default(false),
  pinned: boolean('pinned').notNull().default(false),
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  brand: text('brand').notNull().default(''),
  sourceUrl: text('source_url'),
  createdAt: createdAt(),
})
export const colorSwatches = pgTable(
  'color_swatches',
  {
    favorite: boolean('favorite').notNull().default(false),
    pinned: boolean('pinned').notNull().default(false),
    workflow: text('workflow').notNull().default('new'),
    notes: text('notes').notNull().default(''),
    hashtags: jsonb('hashtags').$type<string[]>().notNull().default([]),
    altText: text('alt_text'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    id: uuid('id').primaryKey().defaultRandom(),
    colorSetId: uuid('color_set_id').references(() => colorSets.id),
    imageUrl: text('image_url'),
    brand: text('brand').notNull().default(''),
    name: text('name').notNull(),
    hex: text('hex').notNull(),
    productUrl: text('product_url'),
    source: text('source').notNull().default('user'),
    originalValue: text('original_value').notNull(),
    imageItemId: uuid('image_item_id').references(() => savedItems.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('swatch_identity').on(t.brand, t.name, t.hex),
    check('swatch_hex_valid', sql`${t.hex} ~ '^#[A-F0-9]{6}$'`),
  ],
)
export const colorSetSwatches = pgTable(
  'color_set_swatches',
  {
    setId: uuid('set_id')
      .notNull()
      .references(() => colorSets.id, { onDelete: 'cascade' }),
    swatchId: uuid('swatch_id')
      .notNull()
      .references(() => colorSwatches.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.setId, t.swatchId] })],
)
export const appSettings = pgTable(
  'app_settings',
  {
    metadataDefaultType: text('metadata_default_type')
      .$type<PropertyType>()
      .notNull()
      .default('string'),
    id: integer('id').primaryKey().default(1),
    ownerName: text('owner_name').notNull().default('Owner'),
    preferences: jsonb('preferences')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ai: jsonb('ai').$type<Record<string, unknown>>().notNull().default({}),
    featureFlags: jsonb('feature_flags')
      .$type<Record<string, boolean>>()
      .notNull()
      .default({}),
  },
  (t) => [check('settings_singleton', sql`${t.id}=1`)],
)
export const auditEvents = pgTable('audit_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').notNull(),
  actor: text('actor'),
  detail: text('detail'),
  createdAt: createdAt(),
})
export const aiRequests = pgTable(
  'ai_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    task: text('task').notNull(),
    status: text('status').notNull(),
    reservedTokens: integer('reserved_tokens').notNull().default(0),
    reservedMicroUsd: bigint('reserved_micro_usd', {
      mode: 'number',
    }).notNull(),
    actualMicroUsd: bigint('actual_micro_usd', { mode: 'number' }),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    prompt: text('prompt').notNull(),
    response: text('response'),
    actor: text('actor').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'ai_cost_nonnegative',
      sql`${t.reservedMicroUsd}>=0 AND (${t.actualMicroUsd} IS NULL OR ${t.actualMicroUsd}>=0)`,
    ),
    check(
      'ai_status_valid',
      sql`${t.status} IN ('reserved','completed','failed')`,
    ),
  ],
)

export const colorAnalyses = pgTable('color_analyses', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetId: uuid('asset_id')
    .notNull()
    .references(() => archivedAssets.id, { onDelete: 'cascade' }),
  method: text('method').notNull().default('local-kmeans'),
  region: jsonb('region')
    .$type<{ x: number; y: number; w: number; h: number }>()
    .notNull(),
  palette: jsonb('palette').$type<{ hex: string; share: number }[]>().notNull(),
  matches: jsonb('matches')
    .$type<{ hex: string; swatchId: string; distance: number }[]>()
    .notNull(),
  createdAt: createdAt(),
})

export const catalogImports = pgTable(
  'catalog_imports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    brand: text('brand').notNull(),
    rootUrl: text('root_url').notNull(),
    options: jsonb('options')
      .$type<import('../../domain/colors/catalog-import').CatalogOptions>()
      .notNull(),
    status: text('status').notNull().default('queued'),
    actor: text('actor').notNull(),
    discovered: boolean('discovered').notNull().default(false),
    error: text('error'),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'catalog_import_status',
      sql`${t.status} IN ('queued','running','paused','complete','cancelled')`,
    ),
  ],
)
export const catalogImportTasks = pgTable(
  'catalog_import_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    importId: uuid('import_id')
      .notNull()
      .references(() => catalogImports.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    setId: uuid('set_id')
      .notNull()
      .references(() => colorSets.id),
    url: text('url').notNull(),
    payload: jsonb('payload')
      .$type<import('../../domain/colors/catalog-import').CatalogTaskPayload>()
      .notNull(),
    status: text('status').notNull().default('pending'),
    error: text('error'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('catalog_task_identity').on(t.importId, t.kind, t.url, t.setId),
    check('catalog_task_kind', sql`${t.kind} IN ('page','product')`),
    check(
      'catalog_task_status',
      sql`${t.status} IN ('pending','running','complete','skipped','failed')`,
    ),
  ],
)

export const browserCapturePairs = pgTable('browser_capture_pairs', {
  tokenHash: text('token_hash').primaryKey(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => savedItems.id, { onDelete: 'cascade' }),
  actor: text('actor').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  createdAt: createdAt(),
})

export const collectionTypes = pgTable(
  'collection_types',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
  },
  (t) => [uniqueIndex('collection_type_name_unique').on(sql`lower(${t.name})`)],
)
export const collectionTypeMemberships = pgTable(
  'collection_type_memberships',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    collectionTypeId: uuid('collection_type_id')
      .notNull()
      .references(() => collectionTypes.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.collectionTypeId] })],
)

export const metadataProperties = pgTable(
  'metadata_properties',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    collectionId: uuid('collection_id').references(() => collections.id, {
      onDelete: 'cascade',
    }),
    collectionTypeId: uuid('collection_type_id').references(
      () => collectionTypes.id,
      { onDelete: 'cascade' },
    ),
    key: text('key').notNull(),
    type: text('type').$type<PropertyType>().notNull(),
  },
  (t) => [
    check(
      'metadata_property_type_valid',
      sql`${t.type} IN ('string','integer','number','boolean')`,
    ),
    uniqueIndex('metadata_global_key_unique')
      .on(t.key)
      .where(sql`${t.collectionId} IS NULL AND ${t.collectionTypeId} IS NULL`),
    check(
      'metadata_scope_exclusive',
      sql`${t.collectionId} IS NULL OR ${t.collectionTypeId} IS NULL`,
    ),
    uniqueIndex('metadata_collection_type_key_unique').on(
      t.collectionTypeId,
      t.key,
    ),
    uniqueIndex('metadata_collection_key_unique').on(t.collectionId, t.key),
  ],
)
export const collectionPalettes = pgTable(
  'collection_palettes',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    paletteId: uuid('palette_id')
      .notNull()
      .references(() => colorSets.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.paletteId] })],
)

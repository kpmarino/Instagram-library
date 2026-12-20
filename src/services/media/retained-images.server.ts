import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { MAX_FILE_BYTES } from '../../domain/media/files'
import { isUncroppedInstagramMediaUrl } from '../../domain/media/source-info'
import type { archivedAssets } from '../../db/schema'
import type { MediaStore } from './storage.server'

// Stored bytes, provenance and visibility determine reuse, never capture dates
// or CDN signature expiry. A preview alone is not evidence of a full image.
export async function retainedImageCount(
  assets: (typeof archivedAssets.$inferSelect)[],
  store: MediaStore,
) {
  let valid = 0
  for (const asset of assets) {
    if (
      asset.disabledAt ||
      asset.role !== 'source-image' ||
      !isUncroppedInstagramMediaUrl(asset.originalUrl ?? '')
    )
      continue
    if (await inspectStoredImage(asset, store)) valid++
  }
  return valid
}

// Also used by the local audit: missing/corrupt files are repair candidates;
// storage outages throw and must never turn the entire library into retries.
export async function inspectStoredImage(
  asset: typeof archivedAssets.$inferSelect,
  store: MediaStore,
) {
  if (
    !asset.mimeType.startsWith('image/') ||
    asset.byteSize <= 0 ||
    asset.byteSize > MAX_FILE_BYTES
  )
    return undefined
  let stored
  try {
    stored = await store.get(asset.bucket, asset.objectKey)
  } catch (error) {
    // Missing objects can be reacquired; storage outages remain local failures.
    const failure = error as {
      name?: string
      $metadata?: { httpStatusCode?: number }
    }
    if (
      failure.name === 'NoSuchKey' ||
      failure.$metadata?.httpStatusCode === 404
    )
      return undefined
    throw error
  }
  const reader = stored.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > asset.byteSize) break
      chunks.push(part.value)
    }
  } finally {
    await reader.cancel()
    reader.releaseLock()
  }
  if (size !== asset.byteSize) return undefined
  const bytes = Buffer.concat(chunks)
  if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256)
    return undefined
  try {
    const image = await sharp(bytes).metadata()
    if (image.width && image.height)
      return { width: image.width, height: image.height }
  } catch {
    /* Invalid image bytes must be reacquired. */
  }
}

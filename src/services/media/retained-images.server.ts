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
      !asset.mimeType.startsWith('image/') ||
      !isUncroppedInstagramMediaUrl(asset.originalUrl ?? '') ||
      asset.byteSize <= 0 ||
      asset.byteSize > MAX_FILE_BYTES
    )
      continue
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
        continue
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
    if (size !== asset.byteSize) continue
    const bytes = Buffer.concat(chunks)
    if (createHash('sha256').update(bytes).digest('hex') !== asset.sha256)
      continue
    try {
      const image = await sharp(bytes).metadata()
      if (image.width && image.height) valid++
    } catch {
      /* Invalid image bytes must be reacquired. */
    }
  }
  return valid
}

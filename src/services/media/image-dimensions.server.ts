import sharp from 'sharp'
// Pixel dimensions describe stored image bytes, never CSS display dimensions.
export async function imageDimensions(bytes: Uint8Array, mime: string) {
  if (!mime.startsWith('image/')) return {}
  try {
    const image = await sharp(bytes).metadata()
    return image.width && image.height
      ? { width: image.width, height: image.height }
      : {}
  } catch {
    return {}
  }
}

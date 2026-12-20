export const MAX_FILE_BYTES = 64 * 1024 * 1024
export const MAX_CAPTURE_BYTES = 128 * 1024 * 1024
export const MAX_ASSETS = 20
export function mediaType(bytes: Uint8Array): string {
  const b = Buffer.from(bytes)
  if (b.length < 12)
    throw new Error('The file is empty or not supported media.')
  if (b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (['GIF87a', 'GIF89a'].includes(b.toString('ascii', 0, 6)))
    return 'image/gif'
  if (
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP'
  )
    return 'image/webp'
  if (
    b.toString('ascii', 4, 8) === 'ftyp' &&
    ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ', 'qt  '].includes(
      b.toString('ascii', 8, 12),
    )
  )
    return 'video/mp4'
  if (
    b.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex')) &&
    b.subarray(0, 4096).includes(Buffer.from('webm'))
  )
    return 'video/webm'
  throw new Error(
    'Use JPEG, PNG, GIF, WebP, MP4 or WebM files. File contents must match the format.',
  )
}

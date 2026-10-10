import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3'
export type MediaStore = {
  bucket: string
  put: (
    key: string,
    bytes: Uint8Array,
    mime: string,
    signal?: AbortSignal,
  ) => Promise<void>
  remove: (key: string) => Promise<void>
  get: (
    bucket: string,
    key: string,
    range?: string,
  ) => Promise<{ body: ReadableStream; length?: number; range?: string }>
}
export function mediaStore(): MediaStore {
  const bucket = process.env.MEDIA_S3_BUCKET
  const endpoint = process.env.MEDIA_S3_ENDPOINT
  const accessKeyId = process.env.MEDIA_S3_ACCESS_KEY_ID
  const secretAccessKey = process.env.MEDIA_S3_SECRET_ACCESS_KEY
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey)
    throw new Error('Media storage is not configured.')
  const client = new S3Client({
    endpoint,
    region: process.env.MEDIA_S3_REGION || 'us-east-1',
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
  })
  return {
    bucket,
    async put(key, bytes, mime, signal) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: bytes,
          ContentType: mime,
        }),
        {
          abortSignal: signal
            ? AbortSignal.any([signal, AbortSignal.timeout(60000)])
            : AbortSignal.timeout(60000),
        },
      )
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), {
        abortSignal: AbortSignal.timeout(10000),
      })
    },
    async get(assetBucket, key, range) {
      const data = await client.send(
        new GetObjectCommand({ Bucket: assetBucket, Key: key, Range: range }),
        { abortSignal: AbortSignal.timeout(60000) },
      )
      if (!data.Body) throw new Error('Media unavailable.')
      return {
        body: data.Body.transformToWebStream(),
        length: data.ContentLength,
        range: data.ContentRange,
      }
    },
  }
}

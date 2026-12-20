import type { Page } from 'playwright'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { MAX_FILE_BYTES, mediaType } from '../../domain/media/files'
import { captureTiming } from '../../domain/media/capture-timing'
import { CaptureStopped } from '../../domain/media/capture-issue'
import type { TraceRecorder } from '../../domain/media/capture-trace'

type RecordingWindow = typeof globalThis & {
  personalLibraryPlayback: {
    start: (options: {
      remainingMs: number
      byteLimit: number
    }) => Promise<string | null>
    poll: () => {
      done: boolean
      complete: boolean
      reason: string
      duration: number
      audio: boolean
      seconds: number
    }
    result: () => Promise<{ data: string; mime: string }>
    stop: () => void
  }
}
export type RecordedFile = {
  bytes: Buffer
  mime: string
  originalUrl: string
  role: 'recorded-playback'
}

// Records only the selected DOM media element in the isolated capture browser.
// No desktop capture, source endpoint extraction, account state or manifests.
export async function recordPlayback(
  page: Page,
  url: string,
  signal: AbortSignal,
  check: () => Promise<void>,
  deadline: number,
  trace?: TraceRecorder,
  byteLimit = MAX_FILE_BYTES,
): Promise<{
  file?: RecordedFile
  duration?: number
  audio?: boolean
  reason?: string
}> {
  const remainingMs = deadline - Date.now() - 5000
  if (byteLimit <= 0)
    return { reason: 'This post has reached the recording byte limit.' }
  if (remainingMs < 1000)
    return { reason: 'Not enough capture time remains to record this video.' }
  await page.evaluate(
    await readFile(
      new URL(
        '../../../extensions/instagram-capture/recording.js',
        import.meta.url,
      ),
      'utf8',
    ),
  )
  const started = await page.evaluate(
    (options) =>
      (globalThis as RecordingWindow).personalLibraryPlayback.start(options),
    { remainingMs, byteLimit: Math.min(MAX_FILE_BYTES, byteLimit) },
  )
  if (started) return { reason: started }
  trace?.('recording', 'started', 'record-playback.server.ts:recordPlayback')
  let reportedAt = Date.now()
  try {
    while (true) {
      signal.throwIfAborted()
      await check()
      const state = await page.evaluate(() =>
        (globalThis as RecordingWindow).personalLibraryPlayback.poll(),
      )
      if (Date.now() - reportedAt >= 30000) {
        trace?.(
          'recording',
          'progress',
          'record-playback.server.ts:recordPlayback',
          { seconds: state.seconds, duration: state.duration },
        )
        reportedAt = Date.now()
      }
      if (state.done) {
        if (!state.complete)
          return {
            reason:
              state.reason || 'Playback recording stopped before completion.',
          }
        const result = await page.evaluate(() =>
          (globalThis as RecordingWindow).personalLibraryPlayback.result(),
        )
        const bytes = Buffer.from(result.data, 'base64')
        if (!bytes.length || bytes.length > byteLimit)
          return { reason: 'Playback recording was empty or too large.' }
        if (mediaType(bytes) !== result.mime)
          return {
            reason: 'Playback recording returned an unsupported video file.',
          }
        trace?.(
          'recording',
          'completed',
          'record-playback.server.ts:recordPlayback',
          { bytes: bytes.length, duration: state.duration, audio: state.audio },
        )
        return {
          file: {
            bytes,
            mime: result.mime,
            originalUrl: url,
            role: 'recorded-playback',
          },
          duration: state.duration,
          audio: state.audio,
        }
      }
      if (Date.now() >= deadline)
        return { reason: 'Playback recording reached its operation deadline.' }
      await delay(captureTiming.pollMs, undefined, { signal })
    }
  } catch (error) {
    if (signal.aborted || error instanceof CaptureStopped) throw error
    return {
      reason:
        'Playback recording was interrupted; use manual recording for this post.',
    }
  } finally {
    await page
      .evaluate(() =>
        (globalThis as RecordingWindow).personalLibraryPlayback.stop(),
      )
      .catch(() => {})
  }
}

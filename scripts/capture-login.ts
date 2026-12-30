import { runCaptureLogin } from '../src/services/media/capture-profile.server'
import { getDb } from '../src/db/client.server'
import { mutateCaptureQueue } from '../src/services/library/capture-queue.server'
import type { BrowserContext } from 'playwright'
let active: BrowserContext | undefined
let stopping = false
const close = () => {
  stopping = true
  void active?.close()
}
process.once('SIGINT', close)
process.once('SIGTERM', close)
try {
  await mutateCaptureQueue(getDb(), 'queue-pause', {})
  console.log(
    'Sign in to Instagram in the dedicated browser. Complete any verification yourself, then close that browser to save the profile. Resume the queue from the library when ready.',
  )
  await runCaptureLogin({
    onReady: async (context) => {
      active = context
      if (stopping) await context.close()
    },
  })
  console.log(
    'Dedicated profile saved. Account eligibility is checked when each queued post opens.',
  )
} catch {
  console.error(
    'The dedicated browser could not open or finish setup. Close other capture-browser windows and check Chrome, then try again. The queue remains paused.',
  )
  process.exitCode = 1
} finally {
  process.off('SIGINT', close)
  process.off('SIGTERM', close)
  // getDb's pool is process-owned; this one-shot helper has no further work.
  process.exit(process.exitCode ?? 0)
}

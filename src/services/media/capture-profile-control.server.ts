import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  captureProfileStatus,
  setCaptureProfileEnabled,
  CaptureProfileError,
} from './capture-profile.server'
import { FeatureDisabled } from '../settings/features.server'
import { LibraryInputError } from '../../domain/items/errors'
let opening: Promise<void> | undefined
let child: ChildProcess | undefined
let launchFailed = false
export function assertLocalCaptureSetup(requestUrl: string) {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(
    new URL(requestUrl).hostname,
  )
  const development =
    process.env.NODE_ENV === 'development' ||
    process.env.NODE_ENV === 'test' ||
    process.env.LIBRARY_ENV === 'local'
  if (!local || !development || process.env.NODE_ENV === 'production')
    throw new FeatureDisabled(
      'Dedicated browser setup is available only in the local app.',
    )
}
export async function readCaptureBrowserControl(requestUrl: string) {
  assertLocalCaptureSetup(requestUrl)
  return {
    ...(await captureProfileStatus()),
    opening: !!opening || !!child,
    launchFailed,
    canFinish: !!child,
  }
}
export async function finishCaptureBrowserControl(requestUrl: string) {
  assertLocalCaptureSetup(requestUrl)
  if (!child)
    throw new LibraryInputError(
      'This server does not own a sign-in window. Close the dedicated browser manually.',
    )
  child.kill('SIGTERM')
  return readCaptureBrowserControl(requestUrl)
}
export async function openCaptureBrowserControl(
  requestUrl: string,
  pause: () => Promise<unknown>,
) {
  assertLocalCaptureSetup(requestUrl)
  const status = await captureProfileStatus()
  if (opening || child || status.loginOpen)
    return readCaptureBrowserControl(requestUrl)
  opening = (async () => {
    await pause()
    launchFailed = false
    const launched = spawn(
      process.execPath,
      [
        '--import',
        'tsx',
        fileURLToPath(
          new URL('../../../scripts/capture-login.ts', import.meta.url),
        ),
      ],
      {
        cwd: fileURLToPath(new URL('../../../', import.meta.url)),
        env: process.env,
        stdio: 'ignore',
      },
    )
    child = launched
    launched.once('error', () => {
      if (child === launched) {
        launchFailed = true
        child = undefined
      }
    })
    launched.once('exit', (code) => {
      if (child === launched) {
        launchFailed = !!code
        child = undefined
      }
    })
  })()
  try {
    await opening
  } finally {
    opening = undefined
  }
  return readCaptureBrowserControl(requestUrl)
}
export async function changeCaptureBrowserMode(
  requestUrl: string,
  enabled: boolean,
) {
  assertLocalCaptureSetup(requestUrl)
  if (opening || child)
    throw new LibraryInputError(
      'Close the Instagram sign-in browser before changing capture mode.',
    )
  try {
    await setCaptureProfileEnabled(enabled)
    return readCaptureBrowserControl(requestUrl)
  } catch (error) {
    throw new LibraryInputError(
      error instanceof CaptureProfileError
        ? error.message
        : 'The dedicated profile could not be updated. Check local storage permissions.',
    )
  }
}

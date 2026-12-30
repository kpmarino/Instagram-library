import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  mkdtemp,
  readFile,
  writeFile,
  rm,
  stat,
  symlink,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { chromium, type BrowserContext } from 'playwright'
import {
  captureProfileStatus,
  setCaptureProfileEnabled,
  createCaptureBrowser,
  runCaptureLogin,
} from '../src/services/media/capture-profile.server'
import { assertLocalCaptureSetup } from '../src/services/media/capture-profile-control.server'
let root: string
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'capture-profile-'))
  vi.stubEnv('CAPTURE_BROWSER_STATE_DIR', root)
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})
it('starts signed out without creating credential storage and only returns public status', async () => {
  expect(await captureProfileStatus()).toEqual({
    saved: false,
    enabled: false,
    loginOpen: false,
  })
  await expect(readFile(join(root, 'config.json'))).rejects.toMatchObject({
    code: 'ENOENT',
  })
})
it('requires explicit setup and protects the dedicated storage directory', async () => {
  await setCaptureProfileEnabled(false)
  await expect(setCaptureProfileEnabled(true)).rejects.toThrow('finish sign-in')
  expect((await stat(root)).mode & 0o777).toBe(0o700)
  expect((await stat(join(root, 'config.json'))).mode & 0o777).toBe(0o600)
  const config = JSON.parse(await readFile(join(root, 'config.json'), 'utf8'))
  expect(Object.keys(config).sort()).toEqual([
    'enabled',
    'kind',
    'saved',
    'version',
  ])
})
it('refuses existing unrelated profile data and symbolic links', async () => {
  await writeFile(join(root, 'unrelated-data'), 'preserve this')
  await expect(setCaptureProfileEnabled(false)).rejects.toThrow(
    'empty directory',
  )
  expect(await readFile(join(root, 'unrelated-data'), 'utf8')).toBe(
    'preserve this',
  )
  const link = root + '-link'
  await symlink(root, link)
  try {
    await expect(setCaptureProfileEnabled(false, link)).rejects.toThrow(
      'dedicated local directory',
    )
  } finally {
    await rm(link)
  }
})
it('fails closed for invalid configuration and while manual sign-in is in progress', async () => {
  await writeFile(join(root, 'config.json'), '{}')
  await expect(createCaptureBrowser()).rejects.toThrow(
    'configuration is invalid',
  )
  await rm(join(root, 'config.json'))
  await setCaptureProfileEnabled(false)
  await writeFile(
    join(root, 'login.json'),
    JSON.stringify({ pid: process.pid, token: 'test-only' }),
  )
  expect((await captureProfileStatus()).loginOpen).toBe(true)
  await expect(createCaptureBrowser()).rejects.toMatchObject({
    category: 'local-failure',
  })
  await expect(setCaptureProfileEnabled(false)).rejects.toThrow(
    'Close the Instagram',
  )
})
it('does not silently use public capture when a stored profile loses its configuration', async () => {
  await setCaptureProfileEnabled(false)
  await rm(join(root, 'config.json'))
  await expect(createCaptureBrowser()).rejects.toThrow(
    'configuration is missing',
  )
})
it('saves only profile configuration after the dedicated browser closes', async () => {
  const context = new EventEmitter() as EventEmitter & {
    pages: () => unknown[]
    close: () => Promise<void>
  }
  const goto = vi.fn(async () => {})
  context.pages = () => [{ goto }]
  context.close = async () => {
    context.emit('close')
  }
  const launch = vi
    .spyOn(chromium, 'launchPersistentContext')
    .mockResolvedValue(context as unknown as BrowserContext)
  await runCaptureLogin({
    onReady: async (ctx) => {
      expect((await captureProfileStatus()).loginOpen).toBe(true)
      await ctx.close()
    },
  })
  expect(launch).toHaveBeenCalledWith(
    join(root, 'instagram-profile'),
    expect.objectContaining({
      headless: false,
      chromiumSandbox: true,
      acceptDownloads: false,
    }),
  )
  expect(goto).toHaveBeenCalledWith(
    'https://www.instagram.com/accounts/login/',
    expect.any(Object),
  )
  expect(await captureProfileStatus()).toEqual({
    saved: true,
    enabled: true,
    loginOpen: false,
  })
  await setCaptureProfileEnabled(false)
  expect((await captureProfileStatus()).enabled).toBe(false)
})
it('does not mark a failed browser setup as a saved sign-in', async () => {
  vi.spyOn(chromium, 'launchPersistentContext').mockRejectedValue(
    new Error('fixture startup failure'),
  )
  await expect(runCaptureLogin()).rejects.toThrow('fixture startup failure')
  expect(await captureProfileStatus()).toEqual({
    saved: false,
    enabled: false,
    loginOpen: false,
  })
})
it('denies remote and production setup even when a caller knows the action', () => {
  vi.stubEnv('NODE_ENV', 'development')
  expect(() => assertLocalCaptureSetup('http://127.0.0.1:3000')).not.toThrow()
  expect(() => assertLocalCaptureSetup('https://library.example')).toThrow(
    'only in the local app',
  )
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('LIBRARY_ENV', 'local')
  expect(() => assertLocalCaptureSetup('http://127.0.0.1:3000')).toThrow(
    'only in the local app',
  )
})

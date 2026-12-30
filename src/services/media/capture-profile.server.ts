import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import {
  chmod,
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { chromium, type Browser, type BrowserContext } from 'playwright'
import { z } from 'zod'
import { CaptureStopped } from '../../domain/media/capture-issue'

const configSchema = z
  .object({
    kind: z.literal('instagram-library-capture'),
    version: z.literal(1),
    saved: z.boolean(),
    enabled: z.boolean(),
  })
  .strict()
export class CaptureProfileError extends Error {}
const initial = {
  kind: 'instagram-library-capture',
  version: 1,
  saved: false,
  enabled: false,
} as const
export function captureProfileRoot() {
  if (process.env.CAPTURE_BROWSER_STATE_DIR)
    return resolve(process.env.CAPTURE_BROWSER_STATE_DIR)
  let root = process.cwd()
  try {
    root = dirname(
      execFileSync(
        'git',
        ['rev-parse', '--path-format=absolute', '--git-common-dir'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ).trim(),
    )
  } catch {
    /* Packaged/local installations use their working directory. */
  }
  return join(root, '.local-tools', 'capture-browser')
}
async function readConfig(root: string) {
  try {
    const entry = await lstat(root)
    if (!entry.isDirectory() || entry.isSymbolicLink())
      throw new CaptureProfileError(
        'Capture browser storage must be a dedicated local directory.',
      )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
  try {
    return configSchema.parse(
      JSON.parse(await readFile(join(root, 'config.json'), 'utf8')),
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      if ((await readdir(root)).length)
        throw new CaptureProfileError(
          'The dedicated capture configuration is missing. Choose an empty directory; existing browser profiles cannot be imported.',
        )
      return undefined
    }
    throw new CaptureProfileError(
      'The dedicated capture profile configuration is invalid. Review local setup.',
    )
  }
}
async function atomicJson(root: string, name: string, value: unknown) {
  const temporary = join(root, `.${name}.${randomUUID()}`)
  try {
    await writeFile(temporary, JSON.stringify(value), {
      mode: 0o600,
      flag: 'wx',
    })
    await rename(temporary, join(root, name))
  } finally {
    await rm(temporary, { force: true })
  }
}
async function prepareRoot(root: string) {
  await mkdir(root, { recursive: true, mode: 0o700 })
  const stat = await lstat(root)
  if (!stat.isDirectory() || stat.isSymbolicLink())
    throw new CaptureProfileError(
      'Capture browser storage must be a dedicated local directory.',
    )
  let config = await readConfig(root)
  if (!config) {
    if ((await readdir(root)).length)
      throw new CaptureProfileError(
        'Choose an empty directory for the dedicated capture browser. Existing browser profiles cannot be imported.',
      )
    await writeFile(join(root, 'config.json'), JSON.stringify(initial), {
      mode: 0o600,
      flag: 'wx',
    })
    config = initial
  }
  await chmod(root, 0o700)
  const profile = join(root, 'instagram-profile')
  await mkdir(profile, { mode: 0o700, recursive: true })
  const profileStat = await lstat(profile)
  if (!profileStat.isDirectory() || profileStat.isSymbolicLink())
    throw new CaptureProfileError(
      'Capture profile storage cannot be a symbolic link.',
    )
  await chmod(profile, 0o700)
  return { config, profile }
}
async function loginOpen(root: string) {
  try {
    const { pid } = JSON.parse(await readFile(join(root, 'login.json'), 'utf8'))
    if (!Number.isSafeInteger(pid) || pid <= 0) return false
    try {
      process.kill(pid, 0)
      return true
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'EPERM'
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw new CaptureProfileError(
      'Capture browser setup status could not be read.',
    )
  }
}
export async function captureProfileStatus(root = captureProfileRoot()) {
  const config = await readConfig(root)
  return {
    saved: config?.saved ?? false,
    enabled: config?.enabled ?? false,
    loginOpen: await loginOpen(root),
  }
}
export async function setCaptureProfileEnabled(
  enabled: boolean,
  root = captureProfileRoot(),
) {
  if (await loginOpen(root))
    throw new CaptureProfileError(
      'Close the Instagram sign-in browser before changing capture mode.',
    )
  const { config } = await prepareRoot(root)
  if (enabled && !config.saved)
    throw new CaptureProfileError(
      'Open the dedicated browser and finish sign-in first.',
    )
  await atomicJson(root, 'config.json', { ...config, enabled })
  return captureProfileStatus(root)
}
const contextOptions = {
  acceptDownloads: false,
  serviceWorkers: 'block' as const,
  viewport: { width: 1440, height: 1000 },
}
const launchOptions = () => ({
  channel: process.env.CAPTURE_BROWSER_CHANNEL || 'chrome',
  headless: true,
  chromiumSandbox: true,
  timeout: 15000,
})
export type CaptureBrowser = {
  context: BrowserContext
  mode: 'isolated' | 'dedicated'
  close: () => Promise<void>
  connected: () => boolean
}
export async function createCaptureBrowser(
  options: { launch?: () => Promise<Browser>; root?: string } = {},
): Promise<CaptureBrowser> {
  const root = options.root ?? captureProfileRoot()
  const status = options.launch
    ? { enabled: false, loginOpen: false }
    : await captureProfileStatus(root)
  if (status.loginOpen)
    throw new CaptureStopped(
      'Close the dedicated Instagram sign-in browser, then resume the queue.',
      'local-failure',
    )
  if (status.enabled) {
    const { profile } = await prepareRoot(root)
    let context: BrowserContext
    try {
      context = await chromium.launchPersistentContext(profile, {
        ...launchOptions(),
        ...contextOptions,
      })
    } catch {
      throw new CaptureStopped(
        'The dedicated capture browser could not open. Close its sign-in window or review local Chrome setup, then resume.',
        'local-failure',
      )
    }
    let closed = false
    context.on('close', () => {
      closed = true
    })
    return {
      context,
      mode: 'dedicated',
      close: async () => {
        await context.close().catch(() => {})
      },
      connected: () => !closed,
    }
  }
  const browser = await (options.launch
    ? options.launch()
    : chromium.launch(launchOptions()))
  try {
    const context = await browser.newContext(contextOptions)
    return {
      context,
      mode: 'isolated',
      close: async () => {
        await context.close().catch(() => {})
        await browser.close().catch(() => {})
      },
      connected: () => browser.isConnected(),
    }
  } catch (error) {
    await browser.close().catch(() => {})
    throw error
  }
}

// Only this fresh, app-owned profile is opened. No cookies or credentials are exported.
export async function runCaptureLogin(
  options: {
    root?: string
    headless?: boolean
    url?: string
    onReady?: (context: BrowserContext) => Promise<void>
  } = {},
) {
  const root = options.root ?? captureProfileRoot()
  if (await loginOpen(root))
    throw new CaptureProfileError(
      'The dedicated sign-in browser is already open.',
    )
  const { config, profile } = await prepareRoot(root)
  const token = randomUUID()
  await atomicJson(root, 'login.json', { pid: process.pid, token })
  let context: BrowserContext | undefined
  try {
    context = await chromium.launchPersistentContext(profile, {
      ...launchOptions(),
      ...contextOptions,
      headless: options.headless ?? false,
    })
    let closed = false
    const finished = new Promise<void>((resolve) =>
      context!.once('close', () => {
        closed = true
        resolve()
      }),
    )
    const page = context.pages()[0] ?? (await context.newPage())
    await page.goto(
      options.url ?? 'https://www.instagram.com/accounts/login/',
      { waitUntil: 'domcontentloaded', timeout: 30000 },
    )
    await options.onReady?.(context)
    if (!closed) await finished
    await atomicJson(root, 'config.json', {
      ...config,
      saved: true,
      enabled: true,
    })
  } finally {
    await context?.close().catch(() => {})
    try {
      const current = JSON.parse(
        await readFile(join(root, 'login.json'), 'utf8'),
      )
      if (current.token === token)
        await rm(join(root, 'login.json'), { force: true })
    } catch {
      /* A failed setup remains disabled; native Chrome owns profile locking. */
    }
  }
}

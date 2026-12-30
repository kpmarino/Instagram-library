import assert from 'node:assert/strict'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { renderInstagramPost } from '../src/services/media/rendered-instagram.server'
import { recordPlayback } from '../src/services/media/record-playback.server'
import { installPostDom } from '../src/services/media/rendered-carousel.server'
import { downloadPostMedia } from '../src/services/media/public-instagram.server'
import { CaptureStopped } from '../src/domain/media/capture-issue'
const fixture = await readFile(
  new URL('../tests/fixtures/short-playback.webm', import.meta.url),
)
const url = 'https://www.instagram.com/reel/RECORDTEST/'
const browser = await chromium.launch({
  channel: process.env.CAPTURE_BROWSER_CHANNEL || 'chrome',
  headless: true,
  chromiumSandbox: true,
})
const output = await mkdtemp(join(tmpdir(), 'playback-test-'))
let contexts = 0
async function context(html: string) {
  const context = await browser.newContext({
    viewport: { width: 1000, height: 800 },
  })
  contexts++
  await context.route('**/*', (route) => {
    if (route.request().url() === url)
      return route.fulfill({
        contentType: 'text/html',
        body: `<meta property="og:url" content="${url}"><style>video{width:300px;height:300px}</style>${html}`,
      })
    if (route.request().url() === 'https://a.cdninstagram.com/fixture.webm')
      return route.fulfill({
        contentType: 'video/webm',
        headers: { 'access-control-allow-origin': '*' },
        body: fixture,
      })
    throw Error('Unexpected fixture request')
  })
  return context
}
const media =
  '<main><video muted crossorigin="anonymous" src="https://a.cdninstagram.com/fixture.webm"></video></main>'
try {
  const restarting = await context(
    media +
      `<script>document.querySelector('video').addEventListener('ended', () => { document.querySelector('video').currentTime = 0 })</script>`,
  )
  const restartingPage = await restarting.newPage()
  await restartingPage.goto(url, { waitUntil: 'load' })
  await installPostDom(restartingPage)
  const restartedRecording = await recordPlayback(
    restartingPage,
    url,
    AbortSignal.timeout(30000),
    async () => {},
    Date.now() + 25000,
  )
  assert(
    restartedRecording.file,
    restartedRecording.reason ||
      'A page rewind after ended must not invalidate complete playback',
  )
  await restarting.close()

  const premature = await context(
    media +
      `<script>document.querySelector('video').addEventListener('play', () => { setTimeout(() => document.querySelector('video').dispatchEvent(new Event('ended')), 200) }, {once:true})</script>`,
  )
  const prematurePage = await premature.newPage()
  await prematurePage.goto(url, { waitUntil: 'load' })
  await installPostDom(prematurePage)
  const earlyRecording = await recordPlayback(
    prematurePage,
    url,
    AbortSignal.timeout(30000),
    async () => {},
    Date.now() + 25000,
  )
  assert(!earlyRecording.file)
  assert.match(earlyRecording.reason || '', /before the expected end/)
  await premature.close()

  // The signed-in reel layout layers an unlabelled video and cover in separate
  // wrappers. Equal visible bounds belong to one frame, despite different parents.
  const layered = await context(
    `<main><div style="position:relative;width:300px;height:300px"><div><video style="position:absolute;inset:0" muted crossorigin="anonymous" src="https://a.cdninstagram.com/fixture.webm"></video></div><div><img style="position:absolute;inset:0" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3C/svg%3E"></div></div></main>`,
  )
  const layeredPage = await layered.newPage()
  await layeredPage.goto(url, { waitUntil: 'load' })
  await installPostDom(layeredPage)
  assert.equal(
    await layeredPage.evaluate(
      () => (globalThis as any).personalLibraryCapture.snapshot().videoPresent,
    ),
    true,
    'A layered cover must not hide the video in the same visual frame',
  )
  const layeredRecording = await recordPlayback(
    layeredPage,
    url,
    AbortSignal.timeout(30000),
    async () => {},
    Date.now() + 25000,
  )
  assert(
    layeredRecording.file,
    layeredRecording.reason || 'Layered recording failed',
  )
  assert(layeredRecording.file.bytes.length > 1000)
  await layered.close()

  const distinct = await context(
    `<main><ul style="position:relative;width:300px;height:300px;list-style:none;padding:0"><li><img style="position:absolute;inset:0" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3C/svg%3E"></li><li><video style="position:absolute;inset:0" muted src="https://a.cdninstagram.com/fixture.webm"></video></li></ul></main>`,
  )
  const distinctPage = await distinct.newPage()
  await distinctPage.goto(url, { waitUntil: 'load' })
  await installPostDom(distinctPage)
  assert.equal(
    await distinctPage.evaluate(
      () => (globalThis as any).personalLibraryCapture.snapshot().videoPresent,
    ),
    false,
    'Overlapping elements in different carousel slides must stay separate',
  )
  await distinct.close()

  const ctx = await context(media)
  const page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'load' })
  await installPostDom(page)
  const signal = AbortSignal.timeout(60000)
  const recorded = await recordPlayback(
    page,
    url,
    signal,
    async () => {},
    Date.now() + 30000,
  )
  assert(!recorded.reason, recorded.reason || 'Recording should succeed')
  assert(recorded.file && recorded.file.bytes.length > 1000)
  assert.equal(recorded.file.role, 'recorded-playback')
  assert.equal(recorded.file.mime, 'video/webm')
  assert.equal(recorded.audio, true, 'fixture audio must be retained')
  const saved = join(output, 'recorded.webm')
  await writeFile(saved, recorded.file.bytes)
  await page.setContent('<video id="review" muted></video>')
  const decoded = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const video = document.querySelector('video')!
    video.src = URL.createObjectURL(new Blob([bytes], { type: 'video/webm' }))
    await video.play()
    return { width: video.videoWidth, height: video.videoHeight }
  }, recorded.file.bytes.toString('base64'))
  assert.deepEqual(decoded, { width: 160, height: 120 })
  await ctx.close()

  const over = await context(media),
    overPage = await over.newPage()
  await overPage.goto(url, { waitUntil: 'load' })
  await installPostDom(overPage)
  const limited = await recordPlayback(
    overPage,
    url,
    signal,
    async () => {},
    Date.now() + 30000,
    undefined,
    128,
  )
  assert(!limited.file)
  assert.match(limited.reason || '', /byte limit/)
  const cleanup = await overPage.evaluate(() => ({
    state: (globalThis as any).personalLibraryRecording,
    paused: document.querySelector('video')!.paused,
  }))
  assert.equal(cleanup.state, undefined)
  assert.equal(cleanup.paused, true)
  await over.close()

  const blocked = await context(
      media +
        '<script>HTMLVideoElement.prototype.captureStream=function(){throw new DOMException("blocked","SecurityError")}</script>',
    ),
    blockedPage = await blocked.newPage()
  await blockedPage.goto(url, { waitUntil: 'load' })
  await installPostDom(blockedPage)
  const denied = await recordPlayback(
    blockedPage,
    url,
    signal,
    async () => {},
    Date.now() + 30000,
  )
  assert(!denied.file)
  assert.match(denied.reason || '', /blocked/)
  await blocked.close()

  const changed = await context(media),
    changedPage = await changed.newPage()
  await changedPage.goto(url, { waitUntil: 'load' })
  await installPostDom(changedPage)
  const switched = await recordPlayback(
    changedPage,
    url,
    signal,
    async () => {
      await changedPage.evaluate(() =>
        document.querySelector('video')?.remove(),
      )
    },
    Date.now() + 30000,
  )
  assert(!switched.file)
  assert.match(switched.reason || '', /changed/)
  await changed.close()

  const cancelled = await context(media),
    cancelledPage = await cancelled.newPage()
  await cancelledPage.goto(url, { waitUntil: 'load' })
  await installPostDom(cancelledPage)
  await assert.rejects(
    recordPlayback(
      cancelledPage,
      url,
      signal,
      async () => {
        throw new CaptureStopped('Fixture access stop', 'restriction')
      },
      Date.now() + 30000,
    ),
    { category: 'restriction' },
  )
  await cancelledPage.waitForFunction(
    () => document.querySelector('video')!.paused,
  )
  assert.equal(
    await cancelledPage.evaluate(
      () => (globalThis as any).personalLibraryRecording,
    ),
    undefined,
  )
  await cancelled.close()

  const integrated = await context(media)
  const proxy = Object.create(browser)
  proxy.newContext = async () => integrated
  proxy.close = async () => integrated.close()
  const result = await renderInstagramPost(url, signal, undefined, {
    launch: async () => proxy,
    recordVideos: true,
  })
  assert.equal(
    result.recordedFiles.length,
    1,
    result.recordingIssue || 'Video should be recorded',
  )
  assert.equal(result.metadata.playbackRecording?.complete, true)
  assert.equal(result.metadata.carouselWalk.reachedEnd, true)
  const downloaded = await downloadPostMedia(
    result,
    async () => {
      throw Error('No cover URL exists; no file should be downloaded')
    },
    signal,
  )
  assert.equal(downloaded.files[0].role, 'recorded-playback')
  assert.equal(downloaded.files[0].originalUrl, url)
  console.log(
    `${contexts} sandboxed browser scenarios passed: decoded playback with audio, byte-limit cleanup, blocked-stream fallback, changed-player rejection, access-stop cleanup and integrated video-only recording/download.`,
  )
} finally {
  await browser.close()
  await rm(output, { recursive: true, force: true })
}

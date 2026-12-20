import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium } from 'playwright'

const app = process.argv[2] ?? 'http://127.0.0.1:3000/'
const output = resolve(
  process.argv[3] ?? resolve(tmpdir(), 'library-slider-captures'),
)
const origin = new URL(app).origin
const savedAt = '2026-11-21T15:00:00Z'
const assets = [
  { id: 'shelf', mimeType: 'image/svg+xml', altText: 'Studio shelf' },
  { id: 'walkthrough', mimeType: 'video/webm', altText: 'Studio walkthrough' },
  { id: 'detail', mimeType: 'image/svg+xml', altText: 'Pottery detail' },
].map((asset, position) => ({
  ...asset,
  position,
  workflow: 'new',
  disabledAt: null,
}))
const hidden = { ...assets[2], id: 'hidden', disabledAt: savedAt }
const collection = { id: 'studio', name: 'Studio references', count: 2 }
const studio = {
  id: '10000000-0000-4000-8000-000000000001',
  title: 'A quiet studio corner',
  creator: 'studio_archive',
  canonicalUrl: 'https://www.instagram.com/p/demo-studio/',
  caption:
    'Afternoon light, a few handmade vessels, and the shelf that holds them.',
  notes: 'Save the muted clay and olive colors for the next project.',
  collections: [collection],
  manualHashtags: ['ceramics'],
  hashtags: ['ceramics', 'studio'],
  savedAt,
  archiveStatus: 'archived',
  mediaClassification: 'mixed',
  previewAssetId: assets[0].id,
  mediaSlides: assets,
  assetCount: 3,
  videoCount: 1,
}
const photo = {
  ...studio,
  id: '10000000-0000-4000-8000-000000000002',
  title: 'Glaze detail',
  previewAssetId: 'detail',
  mediaSlides: [assets[2]],
  assetCount: 1,
  videoCount: 0,
}
const link = {
  ...studio,
  id: '10000000-0000-4000-8000-000000000003',
  title: 'Weekend reading',
  canonicalUrl: 'https://example.com/reading',
  creator: null,
  previewAssetId: null,
  mediaSlides: [],
  assetCount: 0,
  videoCount: 0,
}
function photoFixture(detail) {
  const wall = detail ? '#b2a37e' : '#ded2b7'
  const vase = detail ? '#595b47' : '#ad664c'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 560">
    <defs><linearGradient id="wall" x2="1" y2="1"><stop stop-color="#efe6d2"/><stop offset="1" stop-color="${wall}"/></linearGradient></defs>
    <path d="M0 0h720v560H0z" fill="url(#wall)"/>
    <path d="M330 0h250l-90 410H195z" fill="#fff9ea" opacity=".46"/>
    <path d="M0 420h720v140H0z" fill="#8e6955"/><path d="M0 445h720v115H0z" fill="#70513f"/>
    <ellipse cx="375" cy="421" rx="196" ry="22" fill="#261609" opacity=".17"/>
    <path d="M200 418c-48-46-42-122 18-160v-43h52v43c62 38 67 113 19 160z" fill="${vase}"/>
    <ellipse cx="244" cy="215" rx="26" ry="6" fill="#503c31"/>
    <path d="M360 418c-32-30-47-58-38-110h121c10 53-7 80-39 110z" fill="#d6bd93"/>
    <ellipse cx="382" cy="308" rx="60" ry="11" fill="#7c6751"/>
    <path d="M455 418h65l15-90h-100z" fill="#756f55"/>
    <path d="M485 331q-6-103 43-169M481 322q-17-97-51-119" fill="none" stroke="#4d5137" stroke-width="5"/>
    <path d="M510 199q-12-46 33-56-2 35-33 56m-72 11q-46 4-51-46 42 8 51 46" fill="#657153"/>
  </svg>`
}
async function videoFixture(context) {
  const page = await context.newPage()
  try {
    const bytes = await page.evaluate(async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 480
      canvas.height = 360
      const drawing = canvas.getContext('2d')
      const stream = canvas.captureStream(12)
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' })
      const chunks = []
      recorder.ondataavailable = (event) => chunks.push(event.data)
      const recording = new Promise((done) => {
        recorder.onstop = () => done(new Blob(chunks))
      })
      recorder.start()
      for (let frame = 0; frame < 12; frame++) {
        drawing.fillStyle = '#d9c6a6'
        drawing.fillRect(0, 0, 480, 360)
        drawing.fillStyle = '#856550'
        drawing.fillRect(0, 268, 480, 92)
        drawing.fillStyle = '#a7634b'
        drawing.beginPath()
        drawing.ellipse(230 + frame * 2, 209, 72, 60, 0, 0, 2 * Math.PI)
        drawing.fill()
        drawing.fillRect(209 + frame * 2, 124, 42, 54)
        await new Promise((done) => setTimeout(done, 85))
      }
      recorder.stop()
      stream.getTracks().forEach((track) => track.stop())
      return Array.from(new Uint8Array(await (await recording).arrayBuffer()))
    })
    return Buffer.from(bytes)
  } finally {
    await page.close()
  }
}

async function prepare(context, video) {
  const items = [structuredClone(studio), photo, link]
  const post = items[0]
  let edits = 0
  await context.route(`${origin}/api/library**`, async (route) => {
    const request = route.request()
    const view = new URL(request.url()).searchParams.get('view')
    if (view === 'settings')
      return route.fulfill({
        json: {
          ownerName: 'Demo owner',
          preferences: { mode: 'light', palette: 'sage', custom: false },
        },
      })
    if (view === 'queue')
      return route.fulfill({
        json: {
          jobs: [],
          history: [],
          report: [],
          current: null,
          cooldownMinutes: 20,
          control: { paused: 0, nextPostAt: null, nextCollectionAt: null },
        },
      })
    if (request.method() === 'POST') {
      const { action, input } = request.postDataJSON()
      if (action === 'items-bulk') {
        edits++
        Object.assign(post, input.patch, { hashtags: studio.hashtags })
        return route.fulfill({ json: { saved: true } })
      }
      if (action === 'items-read') {
        return route.fulfill({
          json: { items: items.filter((item) => input.ids.includes(item.id)) },
        })
      }
      throw new Error(`Unexpected library mutation: ${action}`)
    }
    return route.fulfill({
      json: {
        items,
        collections: [collection],
        hashtags: [{ tag: 'ceramics', count: 2 }],
        totals: { all: 3, unfiled: 1 },
        total: 3,
        totalPages: 1,
        hasMore: false,
      },
    })
  })
  await context.route(`${origin}/api/media**`, async (route) => {
    assert.equal(route.request().method(), 'GET')
    const params = new URL(route.request().url()).searchParams
    const id = params.get('asset')
    if (id === 'walkthrough')
      return route.fulfill({ contentType: 'video/webm', body: video })
    if (id)
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: photoFixture(id !== 'shelf'),
      })
    const item = items.find(({ id }) => id === params.get('item'))
    const files = item?.mediaSlides ?? []
    return route.fulfill({
      json: {
        status: files.length ? 'archived' : 'pending',
        assets:
          params.has('includeDisabled') && item === post
            ? [...files, hidden]
            : files,
      },
    })
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto(app)
  assert.equal(await page.title(), 'Personal Library')
  await page
    .getByRole('article', { name: `Saved item: ${studio.title}` })
    .waitFor()
  return { page, errors, editCount: () => edits }
}

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHANNEL }
    : {},
)
try {
  await mkdir(output, { recursive: true })
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  })
  const video = await videoFixture(desktop)
  const { page, errors, editCount } = await prepare(desktop, video)
  const card = page.getByRole('article', {
    name: `Saved item: ${studio.title}`,
  })
  await card.getByText('Video 1 / 3', { exact: true }).waitFor()
  assert.equal(await card.locator('video[controls]').count(), 1)
  await page
    .getByRole('article', { name: 'Saved item: Weekend reading' })
    .getByText('Link only')
    .waitFor()
  assert.equal(
    await page
      .getByRole('article', { name: 'Saved item: Glaze detail' })
      .getByRole('button', { name: 'Next media' })
      .count(),
    0,
  )
  await page.screenshot({
    path: resolve(output, 'gallery-desktop.png'),
    animations: 'disabled',
  })
  await card.getByRole('button', { name: 'Next media' }).click()
  await card.getByRole('img', { name: 'Studio shelf' }).waitFor()
  await card.getByRole('button', { name: 'Next media' }).press('ArrowRight')
  await card.getByRole('img', { name: 'Pottery detail' }).waitFor()
  await card
    .getByRole('button', { name: `Open video for ${studio.title}` })
    .click()
  const dialog = page.getByRole('dialog', { name: 'Post details' })
  await dialog.getByText('2 / 3', { exact: true }).waitFor()
  assert.equal(await dialog.getByRole('textbox').count(), 0)
  await page.screenshot({
    path: resolve(output, 'post-video-desktop.png'),
    animations: 'disabled',
  })
  await dialog.locator('video').evaluate((element) => {
    element.muted = true
    return element.play()
  })
  await page.waitForFunction(
    () => document.querySelector('[role="dialog"] video')?.currentTime > 0,
  )
  await dialog.getByRole('button', { name: 'Previous slide' }).click()
  await dialog.getByRole('img', { name: 'Studio shelf' }).waitFor()
  await page.screenshot({
    path: resolve(output, 'post-image-desktop.png'),
    animations: 'disabled',
  })
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click()
  const editor = dialog.getByRole('region', { name: 'Post metadata' })
  await editor
    .getByRole('textbox', { name: 'Notes (optional)' })
    .fill('Cancel this draft.')
  await page.screenshot({
    path: resolve(output, 'post-edit-desktop.png'),
    animations: 'disabled',
  })
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click()
  await dialog.getByRole('img', { name: 'Studio shelf' }).waitFor()
  assert.equal(editCount(), 0)
  await dialog.getByRole('button', { name: 'Edit', exact: true }).click()
  await editor
    .getByRole('textbox', { name: 'Notes (optional)' })
    .fill('Reviewed studio colors.')
  await editor.getByRole('button', { name: 'Save changes' }).click()
  await dialog.getByText('Reviewed studio colors.').waitFor()
  assert.equal(editCount(), 1)
  await dialog.getByText('Capture & uploads', { exact: true }).click()
  await dialog.getByText('Manage hidden and archived captures').click()
  await dialog.getByText(/^[1-4] \/ 4$/, { exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const mobileRun = await prepare(mobile, video)
  const mobileCard = mobileRun.page.getByRole('article', {
    name: `Saved item: ${studio.title}`,
  })
  await mobileCard
    .getByRole('button', { name: `Open video for ${studio.title}` })
    .tap()
  const mobileDialog = mobileRun.page.getByRole('dialog', {
    name: 'Post details',
  })
  const videoSlider = mobileDialog.locator('video')
  await videoSlider.waitFor()
  await mobileRun.page.screenshot({
    path: resolve(output, 'post-video-mobile.png'),
    animations: 'disabled',
  })
  const box = await videoSlider.boundingBox()
  assert.ok(box)
  const x = Math.round(box.x + box.width * 0.2)
  const y = Math.round(box.y + box.height * 0.42)
  const session = await mobile.newCDPSession(mobileRun.page)
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y }],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: x + 100, y }],
  })
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await mobileDialog.getByRole('img', { name: 'Studio shelf' }).waitFor()
  assert.deepEqual(mobileRun.errors, [])
  console.log(`Library slider checks passed. PNG captures saved to ${output}`)
} finally {
  await browser.close()
}

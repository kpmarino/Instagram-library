import assert from 'node:assert/strict'
import { chromium, type Browser } from 'playwright'
import sharp from 'sharp'
import { renderInstagramPost } from '../src/services/media/rendered-instagram.server'
import { downloadPostMedia } from '../src/services/media/public-instagram.server'
const postUrl = 'https://www.instagram.com/p/RENDERTEST/'
const full = 'https://a.cdninstagram.com/full.png?oh=exact-signature'
const cropped = full + '&stp=c0.0.100.100a_s640x640'
const head = `<meta property="og:url" content="${postUrl}"><meta property="og:image" content="${cropped}">`
const bytes = await sharp({
  create: { width: 64, height: 96, channels: 3, background: '#abcabc' },
})
  .png()
  .toBuffer()
let scenarios = 0
async function render(
  html: string,
  status = 200,
  timeoutMs = 2000,
  signal = AbortSignal.timeout(10000),
) {
  let closed = false
  const requests: string[] = []
  const launch = async () => {
    const browser = await chromium.launch({
      channel: process.env.CAPTURE_BROWSER_CHANNEL || 'chrome',
      headless: true,
      chromiumSandbox: true,
    })
    browser.on('disconnected', () => {
      closed = true
    })
    const context = await browser.newContext()
    await context.route('**/*', async (route) => {
      requests.push(route.request().url())
      if (route.request().url() === postUrl)
        return route.fulfill({ status, contentType: 'text/html', body: html })
      if (route.request().resourceType() === 'image')
        return route.fulfill({ contentType: 'image/png', body: bytes })
      throw Error('Unexpected request escaped render policy')
    })
    browser.newContext = async () => context
    return browser as Browser
  }
  try {
    return {
      post: await renderInstagramPost(postUrl, signal, undefined, {
        launch,
        timeoutMs,
      }),
      requests,
    }
  } finally {
    assert.equal(closed, true, 'browser and temporary context must close')
    scenarios++
  }
}
const delayed =
  head +
  `<main id="media"></main><script>setTimeout(()=>{document.querySelector('main').innerHTML='<img src="${cropped}" srcset="${full} 1440w">'},700)</script>`
const started = Date.now()
const result = await render(delayed)
assert(Date.now() - started >= 700)
assert.deepEqual(result.post.urls, [full])
assert.equal(result.post.metadata.renderedBrowser, true)
const requests: string[] = []
const downloaded = await downloadPostMedia(result.post, async (input, init) => {
  requests.push(String(input))
  assert.equal(init?.credentials, 'omit')
  assert.equal(init?.cache, 'no-store')
  return new Response(bytes, { headers: { 'content-type': 'image/png' } })
})
assert.deepEqual(requests, [full])
assert.deepEqual(downloaded.files[0].bytes, bytes)
await assert.rejects(render(head + '<main>Loading</main>', 200, 100), {
  category: 'missing-media',
})
await assert.rejects(render("<body>Sorry, this page isn't available.</body>"), {
  category: 'source-deleted',
})
await assert.rejects(render('', 404), { category: 'source-deleted' })
await assert.rejects(render('', 429), { category: 'restriction' })
await assert.rejects(render('<form action="/login/"></form>'), {
  category: 'restriction',
})
await assert.rejects(
  render(
    head +
      '<script>location.href="https://www.instagram.com/p/OTHER/"</script>',
  ),
  { category: 'restriction' },
)
await assert.rejects(
  render(head + '<main>Loading</main>', 200, 2000, AbortSignal.timeout(100)),
  { category: 'source-unavailable' },
)
console.log(
  `${scenarios} real-browser rendering scenarios passed; delayed signed-image bytes verified; all requests fixture-served and browsers closed.`,
)

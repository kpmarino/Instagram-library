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
  signal = AbortSignal.timeout(30000),
  realPacing = false,
  selectedUrl = postUrl,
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
      if (route.request().url() === selectedUrl)
        return route.fulfill({
          status,
          contentType: 'text/html',
          body:
            '<style>main img,main video{width:300px;height:300px;object-fit:contain}</style>' +
            html,
        })
      if (route.request().url() === 'https://www.instagram.com/diagnostic-429')
        return route.fulfill({ status: 429, body: 'throttled' })
      if (route.request().url() === 'https://www.instagram.com/late-load.js') {
        await new Promise((resolve) => setTimeout(resolve, 2500))
        return route.fulfill({ contentType: 'text/javascript', body: '' })
      }
      if (route.request().resourceType() === 'image')
        return route.fulfill({ contentType: 'image/png', body: bytes })
      throw Error('Unexpected request escaped render policy')
    })
    browser.newContext = async () => context
    return browser as Browser
  }
  try {
    return {
      post: await renderInstagramPost(selectedUrl, signal, undefined, {
        launch,
        timeoutMs,
        stepTimeoutMs: 2000,
        walkTimeoutMs: realPacing ? 30000 : 10000,
        navigationPause: realPacing
          ? undefined
          : async (milliseconds) => {
              assert(milliseconds >= 6000 && milliseconds <= 10000)
            },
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
await assert.rejects(render(head + '<main>Loading</main>', 429, 100), {
  category: 'missing-media',
})
const usable429 = await render(
  head +
    `<main><article><img src="${full}"></article></main><script>fetch('/diagnostic-429')</script>`,
)
assert.deepEqual(usable429.post.urls, [full])
assert(usable429.requests.includes('https://www.instagram.com/diagnostic-429'))
const loadedFull = 'https://a.cdninstagram.com/after-load.png?oh=unchanged'
const afterLoad = await render(
  head +
    `<main><article><img id="post-image" src="${full}"></article></main><script>addEventListener('load',()=>document.getElementById('post-image').src='${loadedFull}')</script><script defer src="/late-load.js"></script>`,
)
assert.deepEqual(afterLoad.post.urls, [loadedFull])
await assert.rejects(render('<form action="/login/"></form>'), {
  category: 'restriction',
})
await assert.rejects(
  render(
    head +
      '<main><h1>Age-restricted content</h1><p>This content is age-restricted based on your age or account settings. Log in to continue.</p></main>',
  ),
  { category: 'restriction', message: /eligible signed-in account/ },
)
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

function carousel({
  stall = false,
  video = false,
  start = 0,
  fallback = false,
} = {}) {
  const links = [0, 1, 2].map(
    (index) =>
      `https://a.cdninstagram.com/slide-${index}.png?oh=signed-${index}`,
  )
  const slides = links
    .map(
      (link, index) =>
        `<li style="flex:0 0 300px;width:300px;height:300px">${video && index === 1 ? `<div aria-label="Video player" style="position:relative"><img src="${link}"><video poster="${link}" style="position:absolute;top:0;left:0"></video></div>` : `<div aria-label="Video player"><img src="${link}"></div>`}</li>`,
    )
    .join('')
  return {
    links,
    html:
      head +
      `<main><article><div style="width:300px;height:300px;overflow:hidden"><ul id="slides" style="display:flex;width:900px;margin:0;padding:0;list-style:none;transform:translateX(-${start * 300}px)">${slides}</ul></div><button id="left" aria-label="Go back">back</button>${fallback ? '<button id="right"><div class="_9zm2" style="width:30px;height:30px">next</div></button>' : '<button id="right" aria-label="Next">next</button>'}</article><button aria-label="Next" onclick="location.href=\'https://www.instagram.com/p/OTHER/\'">unrelated</button></main><script>let index=${start}; const left=document.getElementById('left'),right=document.getElementById('right');function draw(){document.getElementById('slides').style.transform='translateX(-'+index*300+'px)';left.disabled=index===0;right.disabled=index===2;right.style.display=index===2?'${fallback ? '' : 'none'}':'';}left.onclick=()=>{index--;draw()};right.onclick=()=>{${stall ? '' : 'index++;draw()'}};draw();</script>`,
  }
}
const rewind = carousel({ start: 2 })
const walked = await render(rewind.html)
assert.deepEqual(walked.post.urls, rewind.links)
assert.equal(walked.post.metadata.carouselWalk.reachedEnd, true)
assert.equal(walked.post.metadata.carouselWalk.visitedSlides, 3)
assert.equal(walked.post.metadata.carouselNeedsBrowser, false)
assert.equal(walked.post.metadata.mediaClassification, 'image-only')
const stalled = await render(carousel({ stall: true }).html)
assert.equal(stalled.post.metadata.carouselWalk.reachedEnd, false)
assert.match(stalled.post.metadata.carouselWalk.reason, /Next did not change/)
assert.equal(stalled.post.metadata.carouselNeedsBrowser, true)
const fallback = carousel({ fallback: true })
assert.deepEqual((await render(fallback.html)).post.urls, fallback.links)
const lazy =
  head +
  `<main><article><img id="image" src="${full}"><button aria-label="Next" onclick="this.disabled=true;setTimeout(()=>{document.getElementById('image').src='https://a.cdninstagram.com/lazy.png?oh=unchanged';this.remove()},450)">next</button></article></main>`
const lazyResult = await render(lazy)
assert.deepEqual(lazyResult.post.urls, [
  full,
  'https://a.cdninstagram.com/lazy.png?oh=unchanged',
])
assert.equal(lazyResult.post.metadata.carouselWalk.visitedSlides, 2)
assert.equal(lazyResult.post.metadata.carouselWalk.reachedEnd, true)
console.log(
  `${scenarios} total browser scenarios passed, including rewind, clipped slides, lazy Next, stalled navigation, fallback control and unrelated-button exclusion.`,
)

const mixed = await render(carousel({ video: true }).html)
assert.equal(mixed.post.metadata.carouselWalk.reachedEnd, true)
assert.deepEqual(
  mixed.post.metadata.carouselWalk.assets.map((asset) => asset.kind),
  ['image', 'video-cover', 'image'],
)
assert.equal(mixed.post.contentType, 'mixed')
assert.equal(mixed.post.metadata.mediaClassification, 'mixed')
const known = carousel()
const knownJson = JSON.stringify({
  code: 'RENDERTEST',
  carousel_media: known.links.map((link) => ({ display_url: link })),
})
const noControls = await render(
  head +
    `<script type="application/json">${knownJson}</script><main><article><img src="${known.links[0]}"></article></main>`,
)
assert.equal(noControls.post.metadata.carouselWalk.reachedEnd, false)
assert.match(noControls.post.metadata.carouselWalk.reason, /all known slides/)
await assert.rejects(
  render(
    head +
      `<main><article><img src="${full}"><button aria-label="Next">next</button></article></main><script>document.querySelector('button').onclick=()=>{const form=document.createElement('form');form.action='/login/';document.body.replaceChildren(form)}</script>`,
  ),
  { category: 'restriction' },
)
console.log(
  `${scenarios} total browser scenarios passed, including mixed video covers, known-count terminal checks and restriction after navigation.`,
)
const delayedControls =
  head +
  `<main><article><img id="image" src="${full}"><button id="next" aria-label="Next" style="display:none" onclick="document.getElementById('image').src='https://a.cdninstagram.com/late-controls.png?oh=signed';this.remove()">next</button></article></main><script>setTimeout(()=>document.getElementById('next').style.display='',1800)</script>`
const late = await render(delayedControls)
assert.equal(late.post.metadata.carouselWalk.visitedSlides, 2)
assert.equal(late.post.metadata.carouselWalk.reachedEnd, true)
assert.deepEqual(late.post.urls, [
  full,
  'https://a.cdninstagram.com/late-controls.png?oh=signed',
])
console.log(
  `${scenarios} total browser scenarios passed, including delayed navigation-control readiness.`,
)

const realPauseStarted = Date.now()
const realPaced = await render(
  head +
    `<main><article><img id="image" src="${full}"><button aria-label="Next" onclick="document.getElementById('image').src='https://a.cdninstagram.com/paced.png?oh=unchanged';this.remove()">next</button></article></main>`,
  200,
  2000,
  AbortSignal.timeout(45000),
  true,
)
assert.equal(realPaced.post.metadata.carouselWalk.reachedEnd, true)
assert.equal(realPaced.post.metadata.carouselWalk.visitedSlides, 2)
assert(Date.now() - realPauseStarted >= 6000)
console.log(
  `${scenarios} total browser scenarios passed, including a real 6-10 second navigation pause.`,
)

const videoHead = `<meta property="og:url" content="${postUrl}"><meta property="og:image" content="${full}">`
const playingNoPoster = await render(
  videoHead +
    '<main><div aria-label="Video player"><video src="blob:https://www.instagram.com/local"></video></div></main>',
)
assert.equal(playingNoPoster.post.contentType, 'video')
assert.equal(playingNoPoster.post.metadata.retrieval.videoMethod, 'recording')
assert.deepEqual(playingNoPoster.post.metadata.carouselWalk.videoSlides, [0])
const noCover = await render(
  `<meta property="og:url" content="${postUrl}"><main><div aria-label="Video player"><video src="blob:https://www.instagram.com/local"></video></div></main>`,
)
assert.deepEqual(noCover.post.urls, [])
assert.equal(noCover.post.metadata.retrieval.objectType, 'video')
const videoFirst = await render(
  videoHead +
    `<main><article id="active"><div aria-label="Video player"><video src="blob:https://www.instagram.com/local"></video></div><button aria-label="Next">next</button></article></main><script>document.querySelector('button').onclick=()=>{const image=document.createElement('img');image.src='https://a.cdninstagram.com/after-video.png?oh=exact';document.getElementById('active').replaceChildren(image)}</script>`,
)
assert.equal(
  videoFirst.post.metadata.carouselWalk.reachedEnd,
  true,
  JSON.stringify(videoFirst.post.metadata.carouselWalk),
)
assert.equal(videoFirst.post.contentType, 'mixed')
assert.equal(videoFirst.post.metadata.carouselWalk.reachedEnd, true)
assert.deepEqual(videoFirst.post.metadata.carouselWalk.videoSlides, [0])
assert.deepEqual(videoFirst.post.urls, [
  'https://a.cdninstagram.com/after-video.png?oh=exact',
])
const unrelatedVideo = await render(
  head +
    `<main><article><img src="${full}"></article><video src="blob:https://www.instagram.com/unrelated"></video></main>`,
)
assert.equal(unrelatedVideo.post.contentType, 'image')
assert.deepEqual(unrelatedVideo.post.metadata.carouselWalk.videoSlides, [])
console.log(
  `${scenarios} total browser scenarios passed, including posterless video, video-only retrieval, video-first traversal and unrelated-video exclusion.`,
)

const reelUrl = 'https://www.instagram.com/reels/TWOSTEP/'
const staged = await render(
  `<meta property="og:url" content="${reelUrl}"><meta property="og:image" content="${full}"><main><article><div aria-label="Video player"><img id="cover" src="${full}"></div><span>Recipe<br><br>Ingredients<br>Rice and beans<br><br>Method<br>Cook and serve.</span></article></main><script>
  document.querySelector('#cover').onclick = () => {
    const video = document.createElement('video');
    let playing = false;
    Object.defineProperty(video, 'paused', {get: () => !playing});
    const play = document.createElement('div');
    play.setAttribute('role','button'); play.setAttribute('aria-label','Press to play');
    play.onclick = () => { playing = true; document.querySelector('#cover').remove(); play.remove(); };
    document.querySelector('[aria-label="Video player"]').append(video, play);
  };</script>`,
  200,
  10000,
  AbortSignal.timeout(30000),
  false,
  reelUrl,
)
assert.equal(staged.post.contentType, 'video')
assert(staged.post.caption.startsWith('Recipe'))
assert(staged.post.caption.includes('Rice and beans'))
assert(staged.post.caption.includes('Cook and serve.'))
assert.equal(staged.post.metadata.retrieval.objectType, 'video')
console.log(
  `${scenarios} browser scenarios passed, including two-stage playback activation and split DOM captions.`,
)

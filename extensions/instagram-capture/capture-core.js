export function postId(value) {
  const u = new URL(value)
  if (
    u.protocol !== 'https:' ||
    !['www.instagram.com', 'instagram.com', 'm.instagram.com'].includes(
      u.hostname,
    ) ||
    u.username ||
    u.password ||
    u.port
  )
    throw Error('Open an Instagram post in the current tab.')
  const id = u.pathname.match(
    /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reels?|tv)\/([A-Za-z0-9_-]+)\/?$/,
  )?.[1]
  if (!id)
    throw Error('Open a single Instagram post, not a feed or collection.')
  return id
}
export function cdnUrl(value) {
  try {
    const u = new URL(value)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      ['cdninstagram.com', 'fbcdn.net'].some((h) =>
        u.hostname.endsWith(`.${h}`),
      )
    )
  } catch {
    return false
  }
}
export function uncroppedCdnUrl(value) {
  if (!cdnUrl(value)) return false
  return new URL(value).searchParams.getAll('stp').every((transform) => {
    const crop = /(?:^|_)c\d+(?:[._x]|$)/i
    const size = /(?:^|_)[sp]\d+x\d+(?:_|$)/i
    return !crop.test(transform) && !size.test(transform)
  })
}
export function bestImage(src, srcset = '', currentSrc = '') {
  const candidates = srcset
    .split(',')
    .map((x) => {
      const [url, descriptor] = x.trim().split(/\s+/)
      return { url, size: parseFloat(descriptor) || 0 }
    })
    .filter((x) => uncroppedCdnUrl(x.url))
    .sort((a, b) => b.size - a.size)
  return candidates[0]?.url || [src, currentSrc].find(uncroppedCdnUrl) || null
}
export function imageIdentity(url) {
  const u = new URL(url)
  return u.pathname
} // Signed queries can rotate while the file is unchanged.
export async function walkPost(adapter, expectedUrl) {
  const expected = postId(expectedUrl),
    assets = [],
    seen = new Set()
  let visitedSlides = 0,
    reachedEnd = false,
    reason = ''
  const check = (s) => {
    if (postId(s.postUrl) !== expected)
      throw Error('The tab left the paired post. Capture stopped.')
    if (s.restriction)
      throw Error('Instagram shows an access restriction. Capture stopped.')
    return s
  }
  async function readSlide() {
    let current = check(await adapter.snapshot())
    const awaitingPlayback = (s) =>
      s.videoPresent === true && s.videoPlaying === true && !s.hasNext
    const pausedWithoutNavigation = (s) =>
      s.videoPresent === true &&
      s.videoPlaying === false &&
      s.videoEnded === false &&
      !s.hasNext
    // Static images (including a labelled wrapper with no video element) never
    // enter playback waits. A ready cover plus Next is also ready to advance.
    if (!current.videoPresent) return current
    if (current.asset && pausedWithoutNavigation(current))
      return { ...current, videoPaused: true }
    if (current.asset && !awaitingPlayback(current)) return current
    const initial = current
    const waitMs =
      current.videoPlaying === false
        ? 60000
        : Math.min(
            30 * 60000,
            Math.max(
              60000,
              (Number.isFinite(current.videoDuration)
                ? current.videoDuration * 1000
                : 30 * 60000) + 40000,
            ),
          )
    const deadline = Date.now() + waitMs
    let playbackStopped = false
    adapter.waitingForCover?.()
    // Inspect the existing DOM every 20 seconds; never reload or start playback.
    for (
      let poll = 0;
      poll < Math.ceil(waitMs / 20000) && Date.now() < deadline;
      poll++
    ) {
      await adapter.pause(20000)
      current = check(await adapter.snapshot())
      // Controls may appear only after playback. Their appearance is not a slide change.
      if (
        initial.slideKey != null &&
        current.slideKey != null &&
        current.slideKey !== initial.slideKey
      )
        throw Error(
          'The slide changed while waiting for its video cover. Capture stopped.',
        )
      if (current.asset && pausedWithoutNavigation(current))
        return { ...current, videoPaused: true }
      if (current.asset && !awaitingPlayback(current)) {
        if (awaitingPlayback(initial) && !playbackStopped) {
          playbackStopped = true
          continue // Recheck Next/Go back after the playback transition settles.
        }
        return { ...current, asset: { ...current.asset, kind: 'video-cover' } }
      }
    }
    return { ...current, coverTimedOut: !current.asset, videoTimedOut: true }
  }
  let s = await readSlide()
  // Begin at slide one, including when the user invoked the helper from a later slide.
  for (let n = 0; s.hasPrevious; n++) {
    if (n >= 19)
      throw Error('Could not reach the first slide within the 20-slide limit.')
    const signature = s.signature
    await adapter.previous()
    await adapter.pause()
    s = await readSlide()
    if (s.signature === signature)
      throw Error(
        'Previous did not change the slide. Review the post before retrying.',
      )
  }
  for (let slide = 0; slide < 20; slide++) {
    visitedSlides++
    if (!s.asset) {
      reason = s.coverTimedOut
        ? 'The video cover did not appear within the playback wait limit. Finish playback in Instagram, then retry capture.'
        : 'A slide has no supported CDN image or video cover.'
      break
    }
    if (!uncroppedCdnUrl(s.asset.url))
      throw Error('Unsupported or cropped image source. Capture stopped.')
    const identity = imageIdentity(s.asset.url)
    if (!seen.has(identity)) {
      seen.add(identity)
      assets.push({ ...s.asset, slide })
    }
    if (s.videoPaused) {
      reason =
        'Video is paused. Its cover is retained; finish playback to confirm remaining slides, then retry.'
      break
    }
    if (s.videoTimedOut) {
      reason =
        'Video playback did not finish within the playback wait limit. Carousel navigation remains unconfirmed; finish playback and retry.'
      break
    }
    if (!s.hasNext) {
      reachedEnd = true
      break
    }
    if (slide === 19) {
      reason = 'The 20-slide limit was reached before the end.'
      break
    }
    const signature = s.signature
    await adapter.next()
    await adapter.pause()
    s = await readSlide()
    if (s.signature === signature) {
      reason =
        'Next did not change the slide. Captured files are retained for review.'
      break
    }
  }
  if (!assets.length)
    throw Error(reason || 'No image could be captured from this post.')
  return { assets, visitedSlides, reachedEnd, reason }
}

// Shared by the manual helper's Next/Previous pauses. Other explicit waits
// (file gaps and video-cover checks) retain their longer existing values.
export function navigationPauseMs(random = Math.random) {
  return Math.min(10000, 6000 + Math.floor(random() * 4001))
}

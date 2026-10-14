// Runs only in the invoked tab's isolated extension world. No page scripts or private state are read.
;(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    return (
      r.width > 0 &&
      r.height > 0 &&
      r.right > 0 &&
      r.bottom > 0 &&
      r.left < innerWidth &&
      r.top < innerHeight &&
      css.display !== 'none' &&
      css.visibility !== 'hidden'
    )
  }
  function context() {
    const candidates = [...document.querySelectorAll('article')].filter(visible)
    if (candidates.length === 1) return candidates[0]
    const player = [
      ...document.querySelectorAll('[aria-label="Video player"],video'),
    ].find(visible)
    const main = document.querySelector('main')
    if (!main) throw Error('Post media container is unavailable.')
    const media = [...main.querySelectorAll('img')]
      .filter(
        (el) =>
          visible(el) &&
          el.getBoundingClientRect().width > 180 &&
          el.getBoundingClientRect().height > 180 &&
          !el.closest('a[href*="/p/"],a[href*="/reel/"]'),
      )
      .sort(
        (a, b) =>
          b.getBoundingClientRect().width * b.getBoundingClientRect().height -
          a.getBoundingClientRect().width * a.getBoundingClientRect().height,
      )
    if (!player && !media[0])
      throw Error(
        'No visible post media found. Scroll the post image into view.',
      )
    // Keep carousel controls, but stop before a container that includes unrelated post links.
    let root = (player || media[0]).parentElement
    for (
      let n = 0;
      n < 20 && root.parentElement && root.parentElement !== main;
      n++
    ) {
      if (
        root.querySelector('._9zm2,[aria-label="Next"],[aria-label="Go back"]')
      )
        break
      if (
        root.parentElement.querySelectorAll('a[href*="/p/"],a[href*="/reel/"]')
          .length > 1
      )
        break
      root = root.parentElement
    }
    return root
  }
  function navigation(root, direction) {
    const names =
      direction === 'next'
        ? ['Next', 'Next image', 'Right chevron']
        : ['Previous', 'Previous image', 'Go back', 'Left chevron']
    for (const el of root.querySelectorAll(
      'button,[role="button"],[aria-label]',
    ))
      if (
        names.includes(el.getAttribute('aria-label')) &&
        visible(el) &&
        el.getAttribute('aria-disabled') !== 'true' &&
        !el.disabled
      )
        return el.closest('button,[role="button"]') || el
    if (direction === 'next')
      return (
        [...root.querySelectorAll('._9zm2')].find(
          (el) => visible(el) && el.getAttribute('aria-disabled') !== 'true',
        ) || null
      )
    return null
  }
  function active(el, root) {
    if (!visible(el)) return false
    const r = el.getBoundingClientRect(),
      x = (r.left + r.right) / 2,
      y = (r.top + r.bottom) / 2,
      frame = root.getBoundingClientRect()
    if (x < frame.left || x > frame.right || y < frame.top || y > frame.bottom)
      return false
    for (
      let n = el.parentElement, count = 0;
      n && count < 25;
      n = n.parentElement, count++
    ) {
      const css = getComputedStyle(n),
        clip = n.getBoundingClientRect()
      if (
        ['hidden', 'clip', 'scroll', 'auto'].includes(css.overflowX) &&
        (x < clip.left || x > clip.right)
      )
        return false
      if (
        ['hidden', 'clip', 'scroll', 'auto'].includes(css.overflowY) &&
        (y < clip.top || y > clip.bottom)
      )
        return false
    }
    return true
  }
  function snapshot() {
    const root = context(),
      player =
        [...root.querySelectorAll('[aria-label="Video player"]')].find((el) =>
          active(el, root),
        ) || (root.matches('[aria-label="Video player"]') ? root : null)
    const video =
      player ||
      [...root.querySelectorAll('video')].find((el) => active(el, root))
    // Instagram can insert the cover alongside the player, within the same slide.
    const target =
      player?.closest?.('li') || player?.parentElement || player || root
    const images = [...target.querySelectorAll('img')]
      .filter((el) => (player ? true : active(el, root)))
      .filter(
        (el) => el.naturalWidth > 180 || el.getBoundingClientRect().width > 180,
      )
      .sort(
        (a, b) =>
          b.getBoundingClientRect().width * b.getBoundingClientRect().height -
          a.getBoundingClientRect().width * a.getBoundingClientRect().height,
      )
    // Prefer the immediate player child: covers may be inserted only after playback.
    const image =
      [...(player?.children || [])].find(
        (el) =>
          el.tagName === 'IMG' &&
          (el.naturalWidth > 180 || el.getBoundingClientRect().width > 180),
      ) || images[0]
    const videoElement = video?.matches?.('video')
      ? video
      : player?.querySelector('video')
    const poster = videoElement?.getAttribute('poster')
    const meta = (key) =>
      document
        .querySelector(`meta[property="${key}"]`)
        ?.getAttribute('content') || ''
    const restriction =
      !!document.querySelector(
        'form[action*="login"], [role="dialog"] input[name="username"]',
      ) ||
      /challenge_required|temporarily blocked|try again later/i.test(
        document.querySelector('main')?.innerText?.slice(0, 3000) || '',
      )
    return {
      postUrl: location.href,
      restriction,
      videoPresent: !!video,
      videoPlaying:
        !!videoElement && !videoElement.paused && !videoElement.ended,
      videoDuration: Number.isFinite(videoElement?.duration)
        ? videoElement.duration
        : null,
      videoEnded: videoElement ? !!videoElement.ended : undefined,
      slideKey: (() => {
        const slide = (video || image)?.closest('li')
        return slide && root.contains(slide)
          ? [...root.querySelectorAll('li')].indexOf(slide)
          : null
      })(),
      hasNext: !!navigation(root, 'next'),
      hasPrevious: !!navigation(root, 'previous'),
      image: image
        ? {
            src: image.getAttribute('src'),
            srcset: image.getAttribute('srcset') || '',
            currentSrc: image.currentSrc,
            kind: video ? 'video-cover' : 'image',
          }
        : poster
          ? {
              src: poster,
              srcset: '',
              kind: 'video-cover',
            }
          : null,
      signature: [
        image?.getAttribute('src'),
        image?.getAttribute('srcset'),
        poster,
      ].join('|'),
      description: meta('og:description'),
      title: meta('og:title'),
      sourceUrl: meta('og:url') || location.href,
    }
  }
  globalThis.personalLibraryCapture = {
    snapshot,
    step(direction) {
      const control = navigation(context(), direction)
      if (!control)
        throw Error('Carousel control disappeared. Capture stopped.')
      control.click()
    },
  }
})()

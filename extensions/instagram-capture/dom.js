// Runs only in the invoked tab's isolated extension world. No page scripts or private state are read.
;(() => {
  let selectedVideo = null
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
    )) {
      const control = el.closest('button,[role="button"]') || el
      if (
        names.includes(el.getAttribute('aria-label')) &&
        visible(el) &&
        control.getAttribute('aria-disabled') !== 'true' &&
        !control.disabled
      )
        return control
    }
    if (direction === 'next')
      return (
        [...root.querySelectorAll('._9zm2')].find((el) => {
          const control = el.closest('button,[role="button"]') || el
          return (
            visible(el) &&
            control.getAttribute('aria-disabled') !== 'true' &&
            !control.disabled
          )
        }) || null
      )
    return null
  }
  function active(el, root) {
    if (!visible(el)) return false
    const r = el.getBoundingClientRect(),
      x = (r.left + r.right) / 2,
      y = (r.top + r.bottom) / 2,
      frame = root.getBoundingClientRect()
    if (
      x < 0 ||
      x > innerWidth ||
      y < 0 ||
      y > innerHeight ||
      x < frame.left ||
      x > frame.right ||
      y < frame.top ||
      y > frame.bottom
    )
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
  function details(root) {
    // Captions may be split by BRs and hashtag links. Stay inside the selected
    // post, never flatten the feed or the comments into the saved description.
    let scope = root
    for (
      let depth = 0;
      scope && depth < 16;
      depth++, scope = scope.parentElement
    ) {
      if (scope.querySelectorAll('[aria-label="Video player"]').length > 1)
        break
      const candidates = [
        ...scope.querySelectorAll('h1, [role="button"] [dir="auto"], span'),
      ]
      const readable = candidates.filter(
        (el) => visible(el) && !el.querySelector?.('video,img'),
      )
      const caption =
        readable.find((el) => el.tagName === 'H1') ||
        readable.find(
          (el) =>
            el.getAttribute('dir') === 'auto' &&
            el.closest?.('[role="button"]') &&
            (el.innerText || '').trim().length > 30,
        ) ||
        readable.find(
          (el) =>
            el.tagName === 'SPAN' &&
            el.querySelector?.('br') &&
            ![...el.querySelectorAll('span')].some((child) =>
              child.querySelector?.('br'),
            ),
        )
      if (caption) {
        const creator = [...scope.querySelectorAll('a[href]')]
          .map((el) => {
            try {
              return new URL(
                el.getAttribute('href'),
                location.href,
              ).pathname.match(/^\/([A-Za-z0-9._]+)\/(?:reels\/)?$/)?.[1]
            } catch {
              return undefined
            }
          })
          .find(
            (name) =>
              name &&
              !['explore', 'accounts', 'reels', 'stories'].includes(name),
          )
        return {
          caption: (caption.innerText || caption.textContent || '')
            .trim()
            .slice(0, 20000),
          creator,
        }
      }
      if (scope.tagName === 'MAIN' || scope.tagName === 'BODY') break
    }
    return {}
  }
  function activate() {
    const root = context()
    const video = [...root.querySelectorAll('video')].find((el) =>
      active(el, root),
    )
    if (video && !video.paused && !video.ended) return null
    const play = [
      ...root.querySelectorAll(
        '[aria-label="Press to play"], [aria-label="Play button icon"]',
      ),
    ]
      .map((el) => el.closest('button,[role="button"]') || el)
      .find(
        (el) => visible(el) && Number(getComputedStyle(el).opacity || 1) > 0,
      )
    if (play) {
      play.click()
      return 'play'
    }
    const media =
      video ||
      [...root.querySelectorAll('img')].find(
        (el) =>
          active(el, root) &&
          el.getBoundingClientRect().width > 180 &&
          !el.closest('a'),
      )
    if (media) {
      media.click()
      return 'reveal'
    }
    return null
  }
  function snapshot() {
    selectedVideo = null
    const root = context()
    const sizeable = (el) =>
      el.naturalWidth > 180 || el.getBoundingClientRect().width > 180
    const frameOf = (el) => {
      if (!el) return null
      const slide = el.closest('li')
      if (slide && root.contains(slide)) return slide
      const player = el.closest('[aria-label="Video player"]')
      const frame = player?.parentElement || el.parentElement
      return frame === root || root.contains?.(frame) ? frame : root
    }
    const sameFrame = (a, b) => {
      if (frameOf(a) === frameOf(b)) return true
      // Signed-in reels can layer their video and cover in separate, unlabelled
      // wrappers. Match their visible media bounds without crossing slide or
      // explicitly labelled player ownership.
      if (
        a.closest('li') !== b.closest('li') ||
        a.closest('[aria-label="Video player"]') !==
          b.closest('[aria-label="Video player"]')
      )
        return false
      const x = a.getBoundingClientRect(),
        y = b.getBoundingClientRect(),
        width = Math.max(
          0,
          Math.min(x.right, y.right) - Math.max(x.left, y.left),
        ),
        height = Math.max(
          0,
          Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top),
        ),
        area = Math.min(x.width * x.height, y.width * y.height)
      const containsCenter = (outer, inner) =>
        (inner.left + inner.right) / 2 >= outer.left &&
        (inner.left + inner.right) / 2 <= outer.right &&
        (inner.top + inner.bottom) / 2 >= outer.top &&
        (inner.top + inner.bottom) / 2 <= outer.bottom
      return (
        area > 0 &&
        (width * height) / area >= 0.9 &&
        containsCenter(x, y) &&
        containsCenter(y, x)
      )
    }
    const videos = [...root.querySelectorAll('video')].filter((el) =>
      active(el, root),
    )
    const visibleImages = [...root.querySelectorAll('img')].filter(
      (el) =>
        active(el, root) &&
        sizeable(el) &&
        !el.closest('a[href*="/p/"],a[href*="/reel/"]'),
    )
    const anchor = [...visibleImages, ...videos].sort((a, b) => {
      const area = (el) => {
        const r = el.getBoundingClientRect()
        return r.width * r.height
      }
      return area(b) - area(a)
    })[0]
    const players = [
      ...root.querySelectorAll('[aria-label="Video player"]'),
    ].filter((el) => active(el, root))
    if (root.matches('[aria-label="Video player"]')) players.unshift(root)
    // A labelled wrapper is not evidence that playback is happening. Bind all
    // video checks to the same slide/frame as the selected media, not the article.
    const player =
      players.find(
        (el) =>
          !anchor || el.contains?.(anchor) || frameOf(el) === frameOf(anchor),
      ) || null
    const playerVideo = player?.querySelector('video')
    const videoElement =
      videos.find(
        (el) => !anchor || sameFrame(el, anchor) || player?.contains?.(el),
      ) || (playerVideo && active(playerVideo, root) ? playerVideo : null)
    const target = player
      ? frameOf(player) || player
      : anchor
        ? frameOf(anchor) || root
        : root
    const images = [...target.querySelectorAll('img')]
      .filter((el) => sizeable(el) && (player ? true : active(el, root)))
      .sort((a, b) => {
        const area = (el) => {
          const r = el.getBoundingClientRect()
          return r.width * r.height
        }
        return area(b) - area(a)
      })
    const image =
      [...(player?.children || [])].find(
        (el) => el.tagName === 'IMG' && sizeable(el),
      ) || images[0]
    const video = videoElement
    selectedVideo = videoElement || null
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
      videoControlPresent: [
        ...target.querySelectorAll(
          '[aria-label="Press to play"], [aria-label="Play button icon"]',
        ),
      ].some(visible),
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
      ...details(root),
      description: meta('og:description'),
      title: meta('og:title'),
      sourceUrl: meta('og:url') || location.href,
    }
  }
  globalThis.personalLibraryCapture = {
    snapshot,
    video() {
      snapshot()
      return selectedVideo
    },
    activate,
    step(direction) {
      const control = navigation(context(), direction)
      if (!control)
        throw Error('Carousel control disappeared. Capture stopped.')
      control.click()
    },
  }
})()

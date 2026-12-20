import { isInstagramMediaUrl } from './source-info'

type Json = Record<string, unknown>
const object = (x: unknown): x is Json => !!x && typeof x === 'object'

// Only the exact post's published JSON and its carousel children can supply files.
export function postVideoLinks(scripts: string[], code: string) {
  const links: { url: string; slide: number; hasAudio: boolean }[] = []
  const add = (media: Json, slide: number) => {
    if (!Array.isArray(media.video_versions)) return
    const versions = media.video_versions.filter(object)
    const version = versions.find((v) => v.type === 101) ?? versions[0]
    if (typeof version?.url !== 'string' || !isInstagramMediaUrl(version.url))
      throw new Error('The post video link is not a supported HTTPS CDN file.')
    const u = new URL(version.url)
    if (u.searchParams.has('bytestart') || u.searchParams.has('byteend'))
      throw new Error('A playback segment cannot be saved as a complete video.')
    if (!links.some((v) => v.slide === slide))
      links.push({
        url: version.url,
        slide,
        hasAudio: media.has_audio === true,
      })
  }
  const visit = (value: unknown, depth = 0) => {
    if (depth > 100 || !object(value)) return
    if (value.code === code) {
      add(value, 0)
      if (Array.isArray(value.carousel_media)) {
        if (value.carousel_media.length > 20)
          throw new Error('The post exceeds the 20-slide capture limit.')
        value.carousel_media.forEach((child, i) => {
          if (object(child)) add(child, i)
        })
      }
    }
    for (const child of Object.values(value)) visit(child, depth + 1)
  }
  for (const script of scripts) {
    let value: unknown
    try {
      value = JSON.parse(script)
    } catch {
      continue
    }
    visit(value)
  }
  return links.sort((a, b) => a.slide - b.slide)
}

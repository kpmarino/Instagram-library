export type RGB = [number, number, number]
const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n))
export function parseColor(value: string): RGB {
  const text = value.trim().toLowerCase()
  const hex = text.match(/^#?([a-f\d]{6}|[a-f\d]{3})$/i)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((x) => x + x).join('') : hex
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as RGB
  }
  const m = text.match(/^(rgb|hsv|cmyk)\(\s*([\d.,%\s]+)\s*\)$/)
  if (!m)
    throw new Error(
      'Use #RRGGBB, rgb(0,0,0), hsv(0,0%,0%) or cmyk(0%,0%,0%,0%).',
    )
  const tokens = m[2].split(',').map((x) => x.trim())
  const ns = tokens.map((x) => Number(x.replace('%', '')))
  const maxes =
    m[1] === 'rgb'
      ? [255, 255, 255]
      : m[1] === 'hsv'
        ? [360, 100, 100]
        : [100, 100, 100, 100]
  if (
    tokens.some((x) => !/^\d+(?:\.\d+)?%?$/.test(x)) ||
    ns.length !== maxes.length ||
    ns.some((n, i) => !Number.isFinite(n) || n < 0 || n > maxes[i]) ||
    (m[1] === 'rgb' && tokens.some((x) => x.includes('%')))
  )
    throw new Error('Color channels are outside their valid range.')
  if (m[1] === 'rgb') return ns.map(Math.round) as RGB
  if (m[1] === 'cmyk') {
    const [c, m, y, k] = ns.map((x) => x / 100)
    return [c, m, y].map((x) => Math.round(255 * (1 - x) * (1 - k))) as RGB
  }
  const [h, s, v] = [ns[0] % 360, ns[1] / 100, ns[2] / 100]
  const c = v * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    b = v - c
  const rgb =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  return rgb.map((n) => Math.round((n + b) * 255)) as RGB
}
export function hexColor(rgb: RGB) {
  return (
    '#' +
    rgb
      .map((n) => clamp(Math.round(n), 255).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}
export function colorValues(rgb: RGB) {
  const [r, g, b] = rgb.map((x) => x / 255)
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    k = 1 - max
  const h =
    d === 0
      ? 0
      : max === r
        ? 60 * (((g - b) / d) % 6)
        : max === g
          ? 60 * ((b - r) / d + 2)
          : 60 * ((r - g) / d + 4)
  return {
    hex: hexColor(rgb),
    rgb: `rgb(${rgb.join(', ')})`,
    hsv: `hsv(${Math.round((h + 360) % 360)}, ${Math.round(max === 0 ? 0 : (d / max) * 100)}%, ${Math.round(max * 100)}%)`,
    cmyk: `cmyk(${[r, g, b].map((x) => Math.round(k === 1 ? 0 : ((1 - x - k) / (1 - k)) * 100)).join('%, ')}%, ${Math.round(k * 100)}%)`,
  }
}
export function lab(rgb: RGB): RGB {
  const [r, g, b] = rgb.map((n) => {
    const s = n / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  const f = (t: number) =>
    t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116
  const x = f((r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047),
    y = f(r * 0.2126729 + g * 0.7151522 + b * 0.072175),
    z = f((r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
export function colorDistance(a: RGB, b: RGB) {
  const x = lab(a),
    y = lab(b)
  return Math.hypot(...x.map((n, i) => n - y[i]))
}
export function contrast(a: string, b: string) {
  const l = (s: string) =>
    parseColor(s)
      .map((n) => {
        const x = n / 255
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
      })
      .reduce((v, n, i) => v + n * [0.2126, 0.7152, 0.0722][i], 0)
  const x = l(a),
    y = l(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
// Bounded deterministic Lloyd clustering. A user-selected region defines the object.
export function extractPalette(
  pixels: Uint8ClampedArray,
  count = 5,
): { hex: string; share: number }[] {
  const samples: RGB[] = []
  const step = Math.max(1, Math.ceil(pixels.length / 4 / 4096))
  for (let i = 0; i < pixels.length; i += 4 * step)
    if (pixels[i + 3] >= 128)
      samples.push([pixels[i], pixels[i + 1], pixels[i + 2]])
  if (!samples.length)
    throw new Error('The selected region contains no visible pixels.')
  const sorted = [...samples].sort(
    (a, b) => a.reduce((x, n) => x + n, 0) - b.reduce((x, n) => x + n, 0),
  )
  let centers = Array.from(
    { length: Math.min(count, samples.length) },
    (_, i) =>
      sorted[
        Math.floor(
          ((i + 0.5) * sorted.length) / Math.min(count, samples.length),
        )
      ],
  )
  let weights: number[] = []
  for (let pass = 0; pass < 12; pass++) {
    const sums = centers.map(() => [0, 0, 0])
    weights = centers.map(() => 0)
    for (const p of samples) {
      let best = 0,
        dist = Infinity
      centers.forEach((c, i) => {
        const d = p.reduce((s, n, j) => s + (n - c[j]) ** 2, 0)
        if (d < dist) {
          best = i
          dist = d
        }
      })
      weights[best]++
      p.forEach((n, j) => (sums[best][j] += n))
    }
    centers = centers.map((c, i) =>
      weights[i] ? (sums[i].map((n) => n / weights[i]) as RGB) : c,
    )
  }
  const merged = new Map<string, number>()
  centers.forEach((c, i) => {
    if (weights[i])
      merged.set(hexColor(c), (merged.get(hexColor(c)) ?? 0) + weights[i])
  })
  return [...merged]
    .map(([hex, n]) => ({ hex, share: n / samples.length }))
    .sort((a, b) => b.share - a.share)
}

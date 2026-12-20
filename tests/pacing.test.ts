import { it, expect } from 'vitest'
import {
  postDelayInput,
  swatchDelayInput,
  delaySeconds,
} from '../src/domain/settings/pacing'
import { defaultPreferences } from '../src/domain/settings/preferences'
it('defaults posts to 30 seconds and keeps swatch pacing independent', () => {
  expect(delaySeconds(defaultPreferences.postDelay)).toBe(30)
  expect(delaySeconds(defaultPreferences.swatchDelay)).toBe(2)
  expect(delaySeconds(swatchDelayInput.parse({ mode: 'off' }))).toBe(0)
  expect(postDelayInput.safeParse({ mode: 'off' }).success).toBe(false)
})
it('samples inclusive random bounds and rejects invalid durations/ranges', () => {
  const value = postDelayInput.parse({
    mode: 'random',
    minSeconds: 10,
    maxSeconds: 60,
  })
  expect(delaySeconds(value, () => 0)).toBe(10)
  expect(delaySeconds(value, () => 0.99999)).toBe(60)
  expect(delaySeconds(value, () => 0.5)).toBe(35)
  for (const invalid of [
    { seconds: 0 },
    { seconds: 3601 },
    { seconds: 1.5 },
    { minSeconds: 60, maxSeconds: 10 },
  ])
    expect(postDelayInput.safeParse(invalid).success).toBe(false)
})

it('defaults swatch import pacing on and accepts a per-import override', async () => {
  const { catalogOptions } = await import('../src/domain/colors/catalog-import')
  expect(catalogOptions.parse({}).pacingEnabled).toBe(true)
  expect(catalogOptions.parse({ pacingEnabled: false }).pacingEnabled).toBe(
    false,
  )
})

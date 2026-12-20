import { runInNewContext } from 'node:vm'
import { afterEach, expect, it, vi } from 'vitest'
import {
  appearanceScript,
  appearanceCacheKey,
} from '../src/components/library/appearance-bootstrap'
import { applyPreferences } from '../src/components/library/theme'
import { defaultPreferences } from '../src/domain/settings/preferences'

function environment(cached: string | null = null, systemDark = false) {
  const styles = new Map<string, string>()
  const classes = new Set<string>()
  const root = {
    dataset: {} as Record<string, string>,
    classList: {
      toggle: (key: string, value: boolean) =>
        value ? classes.add(key) : classes.delete(key),
    },
    style: {
      setProperty: (key: string, value: string) => styles.set(key, value),
      removeProperty: (key: string) => styles.delete(key),
      colorScheme: '',
    },
  }
  const localStorage = { getItem: vi.fn(() => cached), setItem: vi.fn() }
  return {
    document: { documentElement: root },
    matchMedia: () => ({ matches: systemDark }),
    localStorage,
    root,
    styles,
    classes,
  }
}
afterEach(() => vi.unstubAllGlobals())
it('applies system appearance before hydration when no saved appearance exists', () => {
  const env = environment(null, true)
  runInNewContext(appearanceScript, env)
  expect(env.classes.has('dark')).toBe(true)
  expect(env.root.style.colorScheme).toBe('dark')
})
it('persists appearance only and restores custom colors and accessibility before hydration', () => {
  const env = environment()
  vi.stubGlobal('document', env.document)
  vi.stubGlobal('matchMedia', env.matchMedia)
  vi.stubGlobal('localStorage', env.localStorage)
  applyPreferences(
    {
      ...defaultPreferences,
      mode: 'light',
      custom: true,
      background: '#FFFFFF',
      text: '#222222',
      accent: '#42665B',
      largeText: true,
      highContrast: true,
    },
    true,
  )
  expect(env.localStorage.setItem).toHaveBeenCalledOnce()
  const [key, value] = env.localStorage.setItem.mock.calls[0] as unknown as [
    string,
    string,
  ]
  expect(key).toBe(appearanceCacheKey)
  expect(Object.keys(JSON.parse(value)).sort()).toEqual([
    'highContrast',
    'largeText',
    'lightStyles',
    'mode',
    'palette',
    'reduceMotion',
  ])
  const restored = environment(value, true)
  runInNewContext(appearanceScript, restored)
  expect(restored.classes.has('dark')).toBe(false)
  expect(restored.styles.get('--background')).toBe('#FFFFFF')
  expect(restored.styles.get('--card')).toBe('#FFFFFF')
  expect(restored.root.dataset.largeText).toBe('true')
  expect(restored.root.dataset.highContrast).toBe('true')
})
it('uses current system dark mode rather than cached light colors', () => {
  const env = environment(
    JSON.stringify({ mode: 'system', lightStyles: { background: '#FFFFFF' } }),
    true,
  )
  runInNewContext(appearanceScript, env)
  expect(env.classes.has('dark')).toBe(true)
  expect(env.styles.has('--background')).toBe(false)
})
it.each(['{', 'null'])(
  'tolerates invalid or missing cached appearance: %s',
  (cached) => {
    const env = environment(cached, true)
    expect(() => runInNewContext(appearanceScript, env)).not.toThrow()
    expect(env.classes.has('dark')).toBe(true)
  },
)
it('still applies system appearance when browser storage is blocked', () => {
  const env = environment(null, true)
  env.localStorage.getItem.mockImplementation(() => {
    throw new Error('Storage blocked')
  })
  expect(() => runInNewContext(appearanceScript, env)).not.toThrow()
  expect(env.classes.has('dark')).toBe(true)
})
it('ignores unexpected cached CSS values', () => {
  const env = environment(
    JSON.stringify({
      mode: 'light',
      lightStyles: {
        background: 'url(https://example.com)',
        foreground: '#27332E',
      },
    }),
  )
  runInNewContext(appearanceScript, env)
  expect(env.styles.has('--background')).toBe(false)
  expect(env.styles.get('--foreground')).toBe('#27332E')
})
it('does not persist unsaved settings previews', () => {
  const env = environment()
  vi.stubGlobal('document', env.document)
  vi.stubGlobal('matchMedia', env.matchMedia)
  vi.stubGlobal('localStorage', env.localStorage)
  applyPreferences(defaultPreferences)
  expect(env.localStorage.setItem).not.toHaveBeenCalled()
})

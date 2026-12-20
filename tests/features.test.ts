import { it, expect } from 'vitest'
import {
  featureOverridesInput,
  resolveFeatures,
} from '../src/domain/settings/features'
const local = 'http://127.0.0.1:3000/api/library'
it('bypasses login only on loopback development/local requests and supports full authentication testing', () => {
  expect(resolveFeatures({ NODE_ENV: 'development' }, local).authRequired).toBe(
    false,
  )
  expect(resolveFeatures({ LIBRARY_ENV: 'local' }, local).authRequired).toBe(
    false,
  )
  expect(
    resolveFeatures(
      { NODE_ENV: 'development', LIBRARY_AUTH_REQUIRED: 'true' },
      local,
    ).authRequired,
  ).toBe(true)
  expect(resolveFeatures({ NODE_ENV: 'test' }, local).authRequired).toBe(true)
  expect(
    resolveFeatures({ NODE_ENV: 'test', LIBRARY_AUTH_REQUIRED: 'false' }, local)
      .authRequired,
  ).toBe(false)
  expect(resolveFeatures({}, local).authRequired).toBe(true)
})
it('never disables production or nonloopback authentication even with explicit bypass overrides', () => {
  for (const url of [local, 'https://library.example/api/library'])
    expect(
      resolveFeatures(
        {
          NODE_ENV: 'production',
          LIBRARY_ENV: 'local',
          LIBRARY_AUTH_REQUIRED: 'false',
        },
        url,
      ).authRequired,
    ).toBe(true)
  expect(
    resolveFeatures(
      { NODE_ENV: 'development', LIBRARY_AUTH_REQUIRED: 'false' },
      'https://library.example/api/library',
    ).authRequired,
  ).toBe(true)
  expect(() => featureOverridesInput.parse({ authRequired: false })).toThrow()
})
it('resolves defaults then admin overrides then environment locks and rejects invalid flag values', () => {
  const policy = resolveFeatures(
    { NODE_ENV: 'development', LIBRARY_FEATURE_CAPTURE: '0' },
    local,
    { capture: true, uploads: false },
  )
  expect(policy.flags.capture).toBe(false)
  expect(policy.flags.uploads).toBe(false)
  expect(policy.locked).toEqual(['capture'])
  expect(
    resolveFeatures({ NODE_ENV: 'production' }, local).flags.debugTools,
  ).toBe(false)
  expect(() =>
    resolveFeatures(
      { NODE_ENV: 'development', LIBRARY_FEATURE_CAPTURE: 'maybe' },
      local,
    ),
  ).toThrow()
  expect(() => featureOverridesInput.parse({ capture: 'false' })).toThrow()
})

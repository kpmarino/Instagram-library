import { z } from 'zod'
export const featureDefinitions = {
  readOnly: {
    label: 'Read-only library',
    description:
      'Keep browsing available while blocking content changes, uploads and background capture.',
    default: false,
    env: 'LIBRARY_FEATURE_READ_ONLY',
  },
  capture: {
    label: 'Instagram capture and retries',
    description: 'Allow public-post capture, retries and worker processing.',
    default: true,
    env: 'LIBRARY_FEATURE_CAPTURE',
  },
  uploads: {
    label: 'Media uploads',
    description:
      'Allow manual uploads, paired browser captures and recordings.',
    default: true,
    env: 'LIBRARY_FEATURE_UPLOADS',
  },
  editing: {
    label: 'Library editing',
    description:
      'Allow saved links, annotations, collections and Trash changes.',
    default: true,
    env: 'LIBRARY_FEATURE_EDITING',
  },
  colors: {
    label: 'Color workspace',
    description: 'Allow color tools, swatches and product catalog operations.',
    default: true,
    env: 'LIBRARY_FEATURE_COLORS',
  },
  debugTools: {
    label: 'Debug tools',
    description:
      'Show detailed capture traces and allow the local debug retry command.',
    default: true,
    env: 'LIBRARY_FEATURE_DEBUG_TOOLS',
  },
} as const
export type FeatureName = keyof typeof featureDefinitions
export const featureOverridesInput = z
  .object({
    readOnly: z.boolean().optional(),
    capture: z.boolean().optional(),
    uploads: z.boolean().optional(),
    editing: z.boolean().optional(),
    colors: z.boolean().optional(),
    debugTools: z.boolean().optional(),
  })
  .strict()
export type FeatureOverrides = z.infer<typeof featureOverridesInput>
export type FeaturePolicy = {
  environment: string
  authRequired: boolean
  flags: Record<FeatureName, boolean>
  overrides: FeatureOverrides
  locked: FeatureName[]
}
function booleanValue(value: string | undefined) {
  if (value === undefined || value === '') return undefined
  if (value === 'true' || value === '1') return true
  if (value === 'false' || value === '0') return false
  throw new Error('Feature environment values must be true, false, 1 or 0.')
}
export function resolveFeatures(
  env: Record<string, string | undefined>,
  requestUrl?: string,
  rawOverrides: unknown = {},
): FeaturePolicy {
  const environment =
    env.NODE_ENV === 'production'
      ? 'production'
      : (env.LIBRARY_ENV ?? env.NODE_ENV ?? 'production')
  const production =
    environment === 'production' ||
    !['local', 'development', 'test'].includes(environment)
  let loopback = false
  try {
    loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(
      new URL(requestUrl ?? '').hostname,
    )
  } catch {}
  const authRequired =
    production ||
    !loopback ||
    (booleanValue(env.LIBRARY_AUTH_REQUIRED) ?? environment === 'test')
  const overrides = featureOverridesInput.parse(rawOverrides)
  const flags = {} as Record<FeatureName, boolean>,
    locked: FeatureName[] = []
  for (const key of Object.keys(featureDefinitions) as FeatureName[]) {
    const definition = featureDefinitions[key],
      override = booleanValue(env[definition.env])
    if (override !== undefined) locked.push(key)
    flags[key] =
      override ??
      overrides[key] ??
      (key === 'debugTools' ? !production : definition.default)
  }
  return { environment, authRequired, flags, overrides, locked }
}

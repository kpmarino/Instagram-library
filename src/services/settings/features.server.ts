import { eq } from 'drizzle-orm'
import type { getDb } from '../../db/client.server'
import { appSettings, auditEvents } from '../../db/schema'
import {
  featureDefinitions,
  featureOverridesInput,
  resolveFeatures,
  type FeatureName,
  type FeaturePolicy,
} from '../../domain/settings/features'
export class FeatureDisabled extends Error {}
export async function readFeaturePolicy(
  db: Pick<ReturnType<typeof getDb>, 'select'>,
  requestUrl?: string,
) {
  const [settings] = await db
    .select({ flags: appSettings.featureFlags })
    .from(appSettings)
    .where(eq(appSettings.id, 1))
  return resolveFeatures(process.env, requestUrl, settings?.flags ?? {})
}
export function assertFeaturePolicy(
  policy: FeaturePolicy,
  key: FeatureName,
  changesContent = true,
) {
  if (!policy.flags[key])
    throw new FeatureDisabled(
      `${featureDefinitions[key].label} is disabled by the administrator.`,
    )
  if (changesContent && policy.flags.readOnly)
    throw new FeatureDisabled(
      'The administrator has made this library read-only.',
    )
}
export async function requireFeature(
  db: ReturnType<typeof getDb>,
  key: FeatureName,
  changesContent = true,
) {
  assertFeaturePolicy(await readFeaturePolicy(db), key, changesContent)
}
export async function saveFeatureOverrides(
  db: ReturnType<typeof getDb>,
  raw: unknown,
  actor: string,
  requestUrl: string,
) {
  const flags = featureOverridesInput.parse(raw)
  await db.transaction(async (tx) => {
    await tx
      .insert(appSettings)
      .values({ id: 1, featureFlags: flags })
      .onConflictDoUpdate({
        target: appSettings.id,
        set: { featureFlags: flags },
      })
    await tx.insert(auditEvents).values({
      kind: 'feature_flags_saved',
      actor,
      detail: JSON.stringify(flags),
    })
  })
  return readFeaturePolicy(db, requestUrl)
}
export function featureForAction(action: string): FeatureName | undefined {
  if (
    [
      'login',
      'logout',
      'settings-save',
      'feature-flags-save',
      'items-read',
      'queue-pause',
      'queue-cancel',
      'queue-block',
      'queue-finish-post',
      'catalog-import-control',
      'capture-browser-finish',
    ].includes(action)
  )
    return undefined
  if (action.startsWith('queue-')) return 'capture'
  if (
    action === 'browser-pair' ||
    action === 'swatch-image' ||
    action === 'site-swatch-image'
  )
    return 'uploads'
  if (/^(catalog-|site-|color-|swatch)/.test(action)) return 'colors'
  return 'editing'
}

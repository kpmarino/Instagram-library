import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import {
  featureDefinitions,
  type FeatureName,
  type FeatureOverrides,
  type FeaturePolicy,
} from '@/domain/settings/features'
import { libraryRequest } from './api'
export function FeatureControls({ onSaved }: { onSaved?: () => void }) {
  const [policy, setPolicy] = useState<FeaturePolicy | null>(null)
  const [overrides, setOverrides] = useState<FeatureOverrides>({})
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('')
  useEffect(() => {
    libraryRequest('?view=features')
      .then(({ featurePolicy }) => {
        setPolicy(featurePolicy)
        setOverrides(featurePolicy.overrides)
      })
      .catch((e) => setError(e.message))
  }, [])
  async function save() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { featurePolicy } = await libraryRequest('', {
        action: 'feature-flags-save',
        input: overrides,
      })
      setPolicy(featurePolicy)
      setOverrides(featurePolicy.overrides)
      setMessage('Global feature settings saved.')
      window.dispatchEvent(new Event('library-settings-saved'))
      onSaved?.()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section
      aria-label="Global feature settings"
      className="flex min-w-0 flex-col gap-4"
    >
      <div>
        <h3 className="font-medium">Global features and user capabilities</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          These controls apply to this library and are enforced by the server.
          This installation has one owner account.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
      {policy ? (
        <>
          <p className="rounded-lg border p-3 text-sm">
            Environment: {policy.environment}. Login{' '}
            {policy.authRequired
              ? 'required'
              : 'bypass enabled for local development'}
            . Use LIBRARY_AUTH_REQUIRED=true when testing sign-in.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {(Object.keys(featureDefinitions) as FeatureName[]).map((key) => {
              const definition = featureDefinitions[key],
                locked = policy.locked.includes(key)
              return (
                <Field key={key}>
                  <FieldLabel htmlFor={`feature-${key}`}>
                    {definition.label}
                  </FieldLabel>
                  <NativeSelect
                    id={`feature-${key}`}
                    className="w-full"
                    disabled={busy || locked}
                    value={
                      overrides[key] === undefined
                        ? 'default'
                        : String(overrides[key])
                    }
                    onChange={(e) => {
                      const next = { ...overrides }
                      if (e.target.value === 'default') delete next[key]
                      else next[key] = e.target.value === 'true'
                      setOverrides(next)
                      setMessage('')
                    }}
                  >
                    <NativeSelectOption value="default">
                      Environment default
                    </NativeSelectOption>
                    <NativeSelectOption value="true">
                      Enabled
                    </NativeSelectOption>
                    <NativeSelectOption value="false">
                      Disabled
                    </NativeSelectOption>
                  </NativeSelect>
                  <FieldDescription>
                    {definition.description} Currently{' '}
                    {policy.flags[key] ? 'enabled' : 'disabled'}.
                    {locked && ` Controlled by ${definition.env}.`}
                  </FieldDescription>
                </Field>
              )
            })}
          </div>
          <Button className="self-start" disabled={busy} onClick={save}>
            {busy ? 'Saving…' : 'Save global features'}
          </Button>
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
        </>
      ) : (
        !error && <p role="status">Loading feature settings…</p>
      )}
    </section>
  )
}

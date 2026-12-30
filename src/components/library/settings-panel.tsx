import { CollectionTypeSettings } from './collection-type-settings'
import { MetadataSettings } from './metadata-settings'
import { BrowserHelperGuide } from './browser-helper-guide'
import { CaptureBrowserSettings } from './capture-browser-settings'
import { CaptureActivity } from './capture-activity'
import { PacingField } from './pacing-field'
import { CapturePauseField } from './capture-pause-field'
import { AdminOverview } from './admin-overview'
import { FeatureControls } from './feature-controls'
import { useEffect, useState, useRef } from 'react'
import { Link, useSearch } from '@tanstack/react-router'
import { AccountNavigation } from './account-navigation'
import { BuildBranch } from './build-branch'
import { ColorPanel } from './color-panel'
import { Login } from './login'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'

import {
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
} from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import {
  defaultPreferences,
  preferencesInput,
  type Preferences,
} from '@/domain/settings/preferences'
import { contrast } from '@/domain/colors/color'
import { libraryRequest } from './api'
import { applyPreferences } from './theme'
export function SettingsPage() {
  const { section, collectionId, collectionTypeId } = useSearch({
    from: '/settings',
  })
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [ownerName, setOwnerName] = useState('')
  const [saved, setSaved] = useState('')
  const persisted = useRef(defaultPreferences)
  const persistedPolicy = useRef<Record<string, any>>({})
  const [p, setP] = useState(defaultPreferences),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [admin, setAdmin] = useState<any>(null),
    [trash, setTrash] = useState<
      { id: string; title: string | null; canonicalUrl: string }[]
    >([]),
    [policy, setPolicy] = useState<Record<string, any>>({})
  useEffect(() => {
    libraryRequest('?view=settings')
      .then((x) => {
        setAuthenticated(true)
        setOwnerName(x.ownerName)
        persisted.current = x.preferences
        persistedPolicy.current = x.ai
        applyPreferences(x.preferences, true)
        setP(x.preferences)
        setPolicy(x.ai)
      })
      .catch(() => setAuthenticated(false))
  }, [])
  useEffect(() => {
    if (!authenticated) return
    applyPreferences(p)
    const m = matchMedia('(prefers-color-scheme: dark)')
    const update = () => applyPreferences(p)
    m.addEventListener('change', update)
    return () => m.removeEventListener('change', update)
  }, [p, authenticated])
  useEffect(() => {
    if (!authenticated) return
    setError('')
    setSaved('')
    if (section === 'admin')
      libraryRequest('?view=admin')
        .then(setAdmin)
        .catch((e) => setError(e.message))
    if (section === 'trash')
      libraryRequest('?view=trash')
        .then((x) => setTrash(x.items))
        .catch((e) => setError(e.message))
  }, [section, authenticated])
  const set = (k: keyof Preferences, v: unknown) => setP({ ...p, [k]: v })
  async function save() {
    setBusy(true)
    setError('')
    try {
      preferencesInput.parse(p)
      await libraryRequest('', {
        action: 'settings-save',
        input: { preferences: p, ai: policy, ownerName },
      })
      applyPreferences(p, true)
      persisted.current = p
      persistedPolicy.current = policy
      setSaved('Settings saved.')
      window.dispatchEvent(new Event('library-settings-saved'))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (authenticated === false)
    return (
      <main className="mx-auto max-w-lg px-5 py-10">
        <Login onSignedIn={() => location.reload()} />
      </main>
    )
  const sections = [
    { id: 'metadata', label: 'Metadata' },
    { id: 'collection-types', label: 'Collection types' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'accessibility', label: 'Accessibility' },
    { id: 'capture', label: 'Media capture' },
    { id: 'activity', label: 'Activity log' },
    { id: 'colors', label: 'Colors & sets' },
    { id: 'account', label: 'Account' },
    { id: 'admin', label: 'Administration' },
    { id: 'ai', label: 'AI & usage limits' },
    { id: 'trash', label: 'Trash' },
  ] as const
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-8 sm:px-10">
      <header className="flex flex-nowrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Link to="/" className="text-xl font-semibold tracking-tight">
            Personal Library
          </Link>
          <BuildBranch />
        </div>
        <AccountNavigation
          onSignOut={async () => {
            await libraryRequest('', { action: 'logout' })
            location.href = '/'
          }}
        />
      </header>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          {['metadata', 'collection-general'].includes(section) && collectionId
            ? 'Collection settings'
            : 'Settings'}
        </h1>
        <p className="text-muted-foreground">
          {['metadata', 'collection-general'].includes(section) && collectionId
            ? 'Organize this collection and define its metadata.'
            : 'Personal preferences and owner administration.'}
        </p>
      </div>
      <div className="grid items-start gap-6 md:grid-cols-[12rem_minmax(0,1fr)]">
        <nav
          aria-label="Settings sections"
          className="flex gap-1 overflow-x-auto md:flex-col"
        >
          {['metadata', 'collection-general'].includes(section) &&
          collectionId ? (
            <>
              <Button
                nativeButton={false}
                role="link"
                variant="outline"
                render={<Link to="/" />}
              >
                Back to library
              </Button>
              {(['collection-general', 'metadata'] as const).map((page) => (
                <Button
                  key={page}
                  nativeButton={false}
                  role="link"
                  variant={section === page ? 'secondary' : 'ghost'}
                  className="justify-start"
                  render={
                    <Link
                      to="/settings"
                      search={{ section: page, collectionId }}
                      aria-current={section === page ? 'page' : undefined}
                    />
                  }
                >
                  {page === 'collection-general' ? 'General' : 'Metadata'}
                </Button>
              ))}
            </>
          ) : (
            sections.map((x) => (
              <Button
                key={x.id}
                nativeButton={false}
                role="link"
                variant={section === x.id ? 'secondary' : 'ghost'}
                className="shrink-0 justify-start"
                render={
                  <Link
                    to="/settings"
                    search={{ section: x.id }}
                    aria-current={section === x.id ? 'page' : undefined}
                  />
                }
              >
                {x.label}
              </Button>
            ))
          )}
        </nav>
        <section
          className="min-w-0"
          aria-label={
            section === 'collection-general'
              ? 'General'
              : sections.find((x) => x.id === section)?.label
          }
        >
          {section === 'collection-types' ? (
            <CollectionTypeSettings collectionTypeId={collectionTypeId} />
          ) : section === 'metadata' || section === 'collection-general' ? (
            <MetadataSettings
              key={collectionId ?? 'global'}
              collectionId={collectionId}
              page={section === 'collection-general' ? 'general' : 'metadata'}
            />
          ) : section === 'colors' ? (
            <ColorPanel asPage onClose={() => {}} />
          ) : (
            <Card
              className={
                section === 'activity' ? 'overflow-visible' : undefined
              }
            >
              <CardHeader>
                <CardTitle>
                  {sections.find((x) => x.id === section)?.label}
                </CardTitle>
                <CardDescription>
                  {section === 'admin'
                    ? 'Login audit, local traffic and AI accounting.'
                    : section === 'activity'
                      ? 'Review past capture runs and their results.'
                      : 'Changes are saved for this library.'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup>
                  {section === 'activity' && <CaptureActivity />}
                  {section === 'capture' && (
                    <>
                      <CaptureBrowserSettings />
                      <PacingField
                        label="Pause between objects"
                        value={p.postDelay}
                        onChange={(value) => set('postDelay', value)}
                        disabled={busy || !authenticated}
                      />
                      <PacingField
                        label="Swatch website download pause"
                        value={p.swatchDelay}
                        onChange={(value) => set('swatchDelay', value)}
                        allowOff
                        disabled={busy || !authenticated}
                      />
                      <CapturePauseField
                        value={p.capturePauseMinutes}
                        onChange={(value) => set('capturePauseMinutes', value)}
                        disabled={busy || !authenticated}
                      />
                      <BrowserHelperGuide />
                    </>
                  )}
                  {section === 'account' && (
                    <>
                      <Field>
                        <FieldLabel htmlFor="owner-name">
                          Display name
                        </FieldLabel>
                        <Input
                          id="owner-name"
                          value={ownerName}
                          maxLength={80}
                          onChange={(e) => setOwnerName(e.target.value)}
                        />
                        <FieldDescription>
                          Shown in the signed-in account menu. This installation
                          has one owner; it does not use separate user/admin
                          roles.
                        </FieldDescription>
                      </Field>
                    </>
                  )}
                  {section === 'appearance' && (
                    <>
                      <Field>
                        <FieldLabel htmlFor="theme-mode">Mode</FieldLabel>
                        <NativeSelect
                          id="theme-mode"
                          value={p.mode}
                          onChange={(e) => set('mode', e.target.value)}
                        >
                          {['light', 'dark', 'system'].map((x) => (
                            <NativeSelectOption key={x} value={x}>
                              {x}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="theme-palette">Palette</FieldLabel>
                        <NativeSelect
                          id="theme-palette"
                          value={p.palette}
                          onChange={(e) => set('palette', e.target.value)}
                        >
                          {['sage', 'sand', 'slate'].map((x) => (
                            <NativeSelectOption key={x} value={x}>
                              {x}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </Field>
                      <Field>
                        <label className="flex gap-2">
                          <input
                            type="checkbox"
                            checked={p.custom}
                            onChange={(e) => set('custom', e.target.checked)}
                          />
                          Custom light palette
                        </label>
                        <FieldDescription>
                          Dark mode uses tested neutral colors. Custom
                          text/background must maintain readable contrast.
                        </FieldDescription>
                      </Field>
                      {p.custom &&
                        (['accent', 'background', 'text'] as const).map((k) => (
                          <Field key={k}>
                            <FieldLabel htmlFor={`theme-${k}`}>{k}</FieldLabel>
                            <Input
                              id={`theme-${k}`}
                              type="color"
                              value={p[k]}
                              onChange={(e) => set(k, e.target.value)}
                            />
                          </Field>
                        ))}
                    </>
                  )}
                  {section === 'accessibility' &&
                    (
                      ['largeText', 'reduceMotion', 'highContrast'] as const
                    ).map((k) => (
                      <Field key={k}>
                        <label className="flex gap-2">
                          <input
                            type="checkbox"
                            checked={p[k]}
                            onChange={(e) => set(k, e.target.checked)}
                          />
                          {k === 'largeText'
                            ? 'Larger interface text'
                            : k === 'reduceMotion'
                              ? 'Reduce motion'
                              : 'Higher contrast'}
                        </label>
                      </Field>
                    ))}
                  {section === 'ai' && (
                    <>
                      <p>
                        External AI is disabled until a server adapter,
                        credentials, pricing and limits are verified. Supports
                        provider-neutral vision/alt-text adapters, including
                        local models. No keys belong in this form.
                      </p>
                      <Field>
                        <FieldLabel htmlFor="ai-provider">
                          Provider identifier
                        </FieldLabel>
                        <Input
                          id="ai-provider"
                          value={policy.provider ?? ''}
                          onChange={(e) =>
                            setPolicy({ ...policy, provider: e.target.value })
                          }
                          placeholder="openai, xai, google, azure, anthropic, local"
                        />
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="ai-model">
                          Model identifier
                        </FieldLabel>
                        <Input
                          id="ai-model"
                          value={policy.model ?? ''}
                          onChange={(e) =>
                            setPolicy({ ...policy, model: e.target.value })
                          }
                        />
                      </Field>
                      {[
                        ['monthlyRequests', 'Monthly requests'],
                        ['monthlyTokens', 'Monthly tokens'],
                        ['maxInputTokens', 'Maximum input tokens per request'],
                        [
                          'maxOutputTokens',
                          'Maximum output tokens per request',
                        ],
                      ].map(([k, label]) => (
                        <Field key={k}>
                          <FieldLabel htmlFor={`ai-${k}`}>{label}</FieldLabel>
                          <Input
                            id={`ai-${k}`}
                            type="number"
                            min={k.startsWith('max') ? 1 : 0}
                            value={policy[k] ?? 0}
                            onChange={(e) =>
                              setPolicy({
                                ...policy,
                                [k]: Number(e.target.value),
                              })
                            }
                          />
                        </Field>
                      ))}
                      <Field>
                        <FieldLabel htmlFor="ai-budget">
                          Monthly budget (USD)
                        </FieldLabel>
                        <Input
                          id="ai-budget"
                          type="number"
                          min="0"
                          step="0.01"
                          value={(policy.monthlyMicroUsd ?? 0) / 1000000}
                          onChange={(e) =>
                            setPolicy({
                              ...policy,
                              monthlyMicroUsd: Math.round(
                                Number(e.target.value) * 1000000,
                              ),
                            })
                          }
                        />
                      </Field>
                      {['input', 'output'].map((k) => (
                        <Field key={k}>
                          <FieldLabel htmlFor={`ai-price-${k}`}>
                            {k} price (USD per million tokens)
                          </FieldLabel>
                          <Input
                            id={`ai-price-${k}`}
                            type="number"
                            min="0"
                            step="0.01"
                            value={policy[`${k}MicroUsdPerToken`] ?? 0}
                            onChange={(e) =>
                              setPolicy({
                                ...policy,
                                [`${k}MicroUsdPerToken`]: Number(
                                  e.target.value,
                                ),
                              })
                            }
                          />
                        </Field>
                      ))}
                      <p className="text-sm text-muted-foreground">
                        App limits reserve worst-case request usage.
                        Provider-side quotas must also be configured in the
                        chosen provider console; these are not set by the app.
                      </p>
                    </>
                  )}
                  {section === 'admin' &&
                    (admin ? (
                      <>
                        <FeatureControls
                          onSaved={() => {
                            libraryRequest('?view=admin')
                              .then(setAdmin)
                              .catch((e) => setError(e.message))
                          }}
                        />
                        <AdminOverview data={admin} />
                      </>
                    ) : (
                      <p>Loading administration…</p>
                    ))}
                  {section === 'trash' && (
                    <>
                      <p>
                        Archived files remain stored while items are in Trash.
                      </p>
                      {trash.map((x) => (
                        <div
                          key={x.id}
                          className="flex items-center justify-between gap-3"
                        >
                          <span className="break-all">
                            {x.title || x.canonicalUrl}
                          </span>
                          <Button
                            variant="outline"
                            onClick={async () => {
                              try {
                                await libraryRequest('', {
                                  action: 'items-bulk',
                                  input: { ids: [x.id], kind: 'restore' },
                                })
                                setTrash(trash.filter((t) => t.id !== x.id))
                              } catch (e) {
                                setError((e as Error).message)
                              }
                            }}
                          >
                            Restore
                          </Button>
                        </div>
                      ))}
                      {!trash.length && <p>Trash is empty.</p>}
                    </>
                  )}
                </FieldGroup>
                {error && (
                  <p role="alert" className="mt-4">
                    {error}
                  </p>
                )}
                {saved && (
                  <p
                    role="status"
                    className="mt-4 text-sm text-muted-foreground"
                  >
                    {saved}
                  </p>
                )}
                {!['admin', 'trash', 'activity'].includes(section) && (
                  <div className="mt-6 flex justify-end">
                    <Button onClick={save} disabled={busy || !authenticated}>
                      {busy ? 'Saving…' : 'Save settings'}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </section>
      </div>
    </main>
  )
}

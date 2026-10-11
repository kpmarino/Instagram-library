import { useEffect, useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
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
const palettes = {
  sage: ['#F4F6F2', '#27332E', '#42665B'],
  sand: ['#FAF6EE', '#3E352C', '#765B40'],
  slate: ['#F2F5F8', '#293541', '#4B6178'],
}
export function applyPreferences(p: Preferences) {
  const root = document.documentElement
  const media = matchMedia('(prefers-color-scheme: dark)')
  const dark = p.mode === 'dark' || (p.mode === 'system' && media.matches)
  root.classList.toggle('dark', dark)
  root.dataset.palette = p.palette
  root.dataset.largeText = String(p.largeText)
  root.dataset.reduceMotion = String(p.reduceMotion)
  root.dataset.highContrast = String(p.highContrast)
  ;[
    'background',
    'foreground',
    'card',
    'card-foreground',
    'popover',
    'popover-foreground',
    'primary',
    'primary-foreground',
  ].forEach((x) => root.style.removeProperty(`--${x}`))
  const colors = p.custom
    ? [p.background, p.text, p.accent]
    : palettes[p.palette]
  if (!dark) {
    root.style.setProperty('--background', colors[0])
    root.style.setProperty('--foreground', colors[1])
    root.style.setProperty('--primary', colors[2])
    root.style.setProperty(
      '--primary-foreground',
      contrast(colors[2], '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#17211D',
    )
    if (p.custom) {
      for (const x of ['card', 'popover'])
        root.style.setProperty(`--${x}`, colors[0])
      for (const x of ['card-foreground', 'popover-foreground'])
        root.style.setProperty(`--${x}`, colors[1])
    }
  }
}
export function SettingsPanel({ onRestored }: { onRestored: () => void }) {
  const persisted = useRef(defaultPreferences)
  const persistedPolicy = useRef<Record<string, any>>({})
  function close() {
    setP(persisted.current)
    setPolicy(persistedPolicy.current)
    setOpen(false)
  }
  const [p, setP] = useState(defaultPreferences),
    [open, setOpen] = useState(false),
    [section, setSection] = useState('appearance'),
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
        persisted.current = x.preferences
        persistedPolicy.current = x.ai
        setP(x.preferences)
        setPolicy(x.ai)
      })
      .catch(() => {})
  }, [])
  useEffect(() => {
    applyPreferences(p)
    const m = matchMedia('(prefers-color-scheme: dark)')
    const update = () => applyPreferences(p)
    m.addEventListener('change', update)
    return () => m.removeEventListener('change', update)
  }, [p])
  useEffect(() => {
    if (!open) return
    setError('')
    if (section === 'admin')
      libraryRequest('?view=admin')
        .then(setAdmin)
        .catch((e) => setError(e.message))
    if (section === 'trash')
      libraryRequest('?view=trash')
        .then((x) => setTrash(x.items))
        .catch((e) => setError(e.message))
  }, [section, open])
  const set = (k: keyof Preferences, v: unknown) => setP({ ...p, [k]: v })
  async function save() {
    setBusy(true)
    setError('')
    try {
      preferencesInput.parse(p)
      await libraryRequest('', {
        action: 'settings-save',
        input: { preferences: p, ai: policy },
      })
      persisted.current = p
      persistedPolicy.current = policy
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save settings.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button
        variant="ghost"
        onClick={async () => {
          const mode =
            p.mode === 'system'
              ? 'light'
              : p.mode === 'light'
                ? 'dark'
                : 'system'
          const next = { ...p, mode } as Preferences
          setP(next)
          try {
            await libraryRequest('', {
              action: 'settings-save',
              input: { preferences: next },
            })
            persisted.current = next
          } catch {
            setError('Theme could not be saved.')
            setOpen(true)
          }
        }}
      >
        Theme: {p.mode}
      </Button>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Settings
      </Button>
      {open && (
        <Dialog
          open
          onOpenChange={(x) => {
            if (!x && !busy) close()
          }}
        >
          <DialogContent className="sm:max-w-3xl max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Settings</DialogTitle>
              <DialogDescription>
                Personal appearance, accessibility and owner administration.
                This installation has one authenticated owner.
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="settings-section">Section</FieldLabel>
                <NativeSelect
                  id="settings-section"
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                >
                  {['appearance', 'accessibility', 'ai', 'admin', 'trash'].map(
                    (x) => (
                      <NativeSelectOption key={x} value={x}>
                        {x === 'admin' ? 'Owner admin' : x}
                      </NativeSelectOption>
                    ),
                  )}
                </NativeSelect>
              </Field>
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
                (['largeText', 'reduceMotion', 'highContrast'] as const).map(
                  (k) => (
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
                  ),
                )}
              {section === 'ai' && (
                <>
                  <p>
                    External AI is disabled until a server adapter, credentials,
                    pricing and limits are verified. Supports provider-neutral
                    vision/alt-text adapters, including local models. No keys
                    belong in this form.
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
                    <FieldLabel htmlFor="ai-model">Model identifier</FieldLabel>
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
                    ['maxOutputTokens', 'Maximum output tokens per request'],
                  ].map(([k, label]) => (
                    <Field key={k}>
                      <FieldLabel htmlFor={`ai-${k}`}>{label}</FieldLabel>
                      <Input
                        id={`ai-${k}`}
                        type="number"
                        min={k.startsWith('max') ? 1 : 0}
                        value={policy[k] ?? 0}
                        onChange={(e) =>
                          setPolicy({ ...policy, [k]: Number(e.target.value) })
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
                            [`${k}MicroUsdPerToken`]: Number(e.target.value),
                          })
                        }
                      />
                    </Field>
                  ))}
                  <p className="text-sm text-muted-foreground">
                    App limits reserve worst-case request usage. Provider-side
                    quotas must also be configured in the chosen provider
                    console; these are not set by the app.
                  </p>
                </>
              )}
              {section === 'admin' && admin && (
                <>
                  <h3 className="font-semibold">
                    Local traffic and login audit
                  </h3>
                  <ul>
                    {admin.traffic.map((x: any) => (
                      <li key={x.kind}>
                        {x.kind}: {x.count}
                      </li>
                    ))}
                  </ul>
                  <p>
                    AI requests: {admin.usage[0]?.requests ?? 0} · input tokens:{' '}
                    {admin.usage[0]?.inputTokens ?? 0} · output tokens:{' '}
                    {admin.usage[0]?.outputTokens ?? 0} · charged/reserved cost:
                    ${(Number(admin.usage[0]?.cost ?? 0) / 1000000).toFixed(4)}
                  </p>
                  <details>
                    <summary>Recent AI requests and conversations</summary>
                    <pre className="max-h-64 overflow-auto whitespace-pre-wrap">
                      {JSON.stringify(admin.requests, null, 2)}
                    </pre>
                  </details>
                  <ol className="max-h-64 overflow-y-auto">
                    {admin.events.map((x: any) => (
                      <li key={x.id}>
                        {new Date(x.createdAt).toLocaleString()} · {x.kind}{' '}
                        {x.detail}
                      </li>
                    ))}
                  </ol>
                  <p className="text-sm text-muted-foreground">
                    Local authenticated library views are counted. No
                    third-party analytics or tracking scripts are installed.
                  </p>
                </>
              )}
              {section === 'trash' && (
                <>
                  <p>Archived files remain stored while items are in Trash.</p>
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
                            onRestored()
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
            {error && <p role="alert">{error}</p>}
            <DialogFooter>
              <Button variant="outline" onClick={close} disabled={busy}>
                Close
              </Button>
              <Button onClick={save} disabled={busy}>
                {busy ? 'Saving…' : 'Save settings'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

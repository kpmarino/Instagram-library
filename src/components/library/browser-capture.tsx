import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { libraryRequest } from './api'
export function BrowserCapture({ itemId }: { itemId: string }) {
  const [code, setCode] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('')
  return (
    <section
      aria-label="Browser carousel capture"
      className="flex flex-col gap-3"
    >
      <h3 className="font-medium">Capture full carousel images</h3>
      <p className="text-sm text-muted-foreground">
        Use the Personal Library browser helper in Chrome or Edge on one
        Instagram post. It follows the post’s Next control, downloads CDN images
        and shows a preview before attaching. Video slides supply a cover;
        record their playback separately.
      </p>
      <p className="text-sm">
        <a
          className="underline underline-offset-4"
          href="/browser-helper.zip"
          download
        >
          Download browser helper
        </a>{' '}
        · Extract, then use Load unpacked on your browser’s extensions page.
      </p>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await libraryRequest('', {
              action: 'queue-capture',
              input: { scope: `item:${itemId}`, cooldownMinutes: 20 },
            })
            setNotice(
              'This post is queued for public preview capture. The library queue shows pacing or pause status. Use the browser helper to capture a full carousel.',
            )
          } catch (e) {
            setNotice((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        Queue public preview of this post
      </Button>
      <Button
        type="button"
        variant="outline"
        className="self-start"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setNotice('')
          try {
            const x = await libraryRequest('', {
              action: 'browser-pair',
              input: { itemId },
            })
            setCode(x.pairing)
            setNotice(
              'Valid for 10 minutes and one upload to this post. Generating a new code replaces the previous one.',
            )
          } catch (e) {
            setNotice((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        Generate one-post pairing code
      </Button>
      {code && (
        <Field>
          <FieldLabel htmlFor="browser-pairing-code">Pairing code</FieldLabel>
          <Textarea id="browser-pairing-code" value={code} readOnly rows={3} />
          <FieldDescription>
            Paste this only into your locally installed Personal Library helper.
          </FieldDescription>
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code)
                setNotice(
                  'Pairing code copied. Open this post in Chrome or Edge and invoke the helper.',
                )
              } catch {
                setNotice('Select and copy the code above.')
              }
            }}
          >
            Copy pairing code
          </Button>
        </Field>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  )
}

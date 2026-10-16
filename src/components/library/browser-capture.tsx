import { Separator } from '@/components/ui/separator'
import { Checkbox } from '@/components/ui/checkbox'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { libraryRequest } from './api'
export function BrowserCapture({
  itemId,
  fullRefreshOnly = false,
}: {
  itemId: string
  fullRefreshOnly?: boolean
}) {
  const [code, setCode] = useState(''),
    [busy, setBusy] = useState(false),
    [pacingEnabled, setPacingEnabled] = useState(true),
    [postUrl, setPostUrl] = useState(''),
    [notice, setNotice] = useState('')
  return (
    <section
      aria-label="Browser carousel capture"
      className="flex flex-col gap-3"
    >
      {!fullRefreshOnly && (
        <>
          <h3 className="font-medium">Normal image refresh</h3>
          <p className="text-sm text-muted-foreground">
            Validates previously saved full images first, then loads the post in
            an isolated browser when needed and waits for uncropped image links,
            including video covers, then navigates the carousel with paced
            clicks. Incomplete captures can still be reviewed with the helper.
          </p>
          <FieldLabel>
            <Checkbox
              checked={pacingEnabled}
              onCheckedChange={(checked) => setPacingEnabled(!!checked)}
              disabled={busy}
            />
            Use download pacing
          </FieldLabel>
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
                  input: {
                    scope: `item:${itemId}`,
                    refresh: true,
                    pacingEnabled,
                  },
                })
                setPacingEnabled(true)
                window.dispatchEvent(new Event('library-capture-queued'))
                setNotice(
                  'Images and video covers are queued for refresh. Previously saved full images will be validated first; other posts will be rendered before downloading. The queue shows pacing and pause status; use the helper for missing slides.',
                )
              } catch (e) {
                setNotice((e as Error).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            Refresh images
          </Button>
          <Separator />
        </>
      )}
      <h3 className="font-medium">Browser-assisted images &amp; slides</h3>
      <p className="text-sm text-muted-foreground">
        Use this when normal refresh misses a loaded image or later slides. The
        helper reads the rendered post, follows Next and Go back, and downloads
        exposed CDN images. It captures still images and video covers only; use
        Record video playback below for video files.
      </p>
      <a
        className="self-start text-sm underline underline-offset-4"
        href="/browser-helper.zip"
        download
      >
        Download image &amp; slide helper
      </a>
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
              input: { itemId, forceRefresh: true },
            })
            setCode(x.pairing)
            setPostUrl(JSON.parse(x.pairing).postUrl)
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
        Connect browser for images & slides
      </Button>
      {postUrl && (
        <a
          href={postUrl}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-4"
        >
          Open this Instagram post in your helper browser
        </a>
      )}
      {fullRefreshOnly && (
        <p className="text-sm text-muted-foreground">
          Generate a fresh code, copy it into the helper, capture all slides,
          review and attach. Each CDN file is fetched without cache and stored
          unchanged, including files already present. Known cropped CDN variants
          are rejected; earlier previews are hidden after full files arrive.
          Reload the helper in your browser’s extensions page after installing
          this update.
        </p>
      )}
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

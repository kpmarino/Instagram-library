import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { MAX_FILE_BYTES } from '@/domain/media/files'
import type { LinkItem } from './link-dialog'
export function RecordPost({
  item,
  onAttached,
  onBusy,
}: {
  item: LinkItem
  onAttached: () => void
  onBusy: (busy: boolean) => void
}) {
  const [recording, setRecording] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(''),
    [error, setError] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [uploading, setUploading] = useState(false),
    [seconds, setSeconds] = useState(0),
    [supported, setSupported] = useState(false)
  const recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    timer = useRef<ReturnType<typeof setInterval> | null>(null),
    capturedAt = useRef(''),
    disposed = useRef(false)
  useEffect(() => {
    disposed.current = false
    setSupported(
      !!navigator.mediaDevices?.getDisplayMedia &&
        typeof MediaRecorder !== 'undefined',
    )
    return () => {
      disposed.current = true
      recorder.current?.state === 'recording' && recorder.current.stop()
      stream.current?.getTracks().forEach((t) => t.stop())
      if (timer.current) clearInterval(timer.current)
      onBusy(false)
    }
  }, [])
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  async function start() {
    setError('')
    setFile(null)
    setPreview('')
    setConfirmed(false)
    setSeconds(0)
    onBusy(true)
    try {
      // Called directly from the user's button: the browser owns permission and tab selection.
      const captured = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      })
      if (disposed.current) {
        captured.getTracks().forEach((t) => t.stop())
        onBusy(false)
        return
      }
      stream.current = captured
      const video = captured.getVideoTracks()[0]
      if (video.getSettings().displaySurface !== 'browser') {
        captured.getTracks().forEach((t) => t.stop())
        throw Error(
          'Choose the Instagram browser tab rather than a screen or window.',
        )
      }
      const mime = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ].find((x) => MediaRecorder.isTypeSupported(x))
      if (!mime)
        throw Error(
          'This browser has no supported recording format. Use Chrome or Edge.',
        )
      const recording = new MediaRecorder(captured, {
          mimeType: mime,
          videoBitsPerSecond: 2500000,
        }),
        chunks: Blob[] = []
      let size = 0,
        overLimit = false
      recorder.current = recording
      capturedAt.current = new Date().toISOString()
      recording.ondataavailable = (e) => {
        if (!e.data.size) return
        size += e.data.size
        if (size > MAX_FILE_BYTES) {
          overLimit = true
          setError('Recording exceeded 64 MiB. Record a shorter clip.')
          if (recording.state === 'recording') recording.stop()
          return
        }
        chunks.push(e.data)
      }
      recording.onerror = () => {
        setError('The browser could not record this tab.')
        if (recording.state === 'recording') recording.stop()
      }
      recording.onstop = () => {
        captured.getTracks().forEach((t) => t.stop())
        if (timer.current) clearInterval(timer.current)
        onBusy(false)
        if (disposed.current) return
        setRecording(false)
        if (overLimit || !chunks.length) return
        const blob = new Blob(chunks, { type: recording.mimeType })
        const result = new File(
          [blob],
          `instagram-recording.${mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`,
          { type: blob.type },
        )
        setFile(result)
        setPreview(URL.createObjectURL(result))
      }
      video.onended = () => {
        if (recording.state === 'recording') recording.stop()
      }
      recording.start(1000)
      setRecording(true)
      let elapsed = 0
      timer.current = setInterval(() => {
        setSeconds(++elapsed)
        if (elapsed >= 600 && recording.state === 'recording') recording.stop()
      }, 1000)
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop())
      onBusy(false)
      setRecording(false)
      setError(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Tab selection was cancelled or recording permission was denied.'
          : (e as Error).message,
      )
    }
  }
  async function attach() {
    if (!file || !confirmed) return
    setUploading(true)
    onBusy(true)
    setError('')
    try {
      const body = new FormData()
      body.append('files', file)
      body.append(
        'sourceInfo',
        JSON.stringify({
          url: item.canonicalUrl,
          creator: item.creator || undefined,
          caption: item.caption || '',
          capturedAt: capturedAt.current,
          method: 'recorded-playback',
          completeness: 'visible-only',
          restriction: 'none',
        }),
      )
      const response = await fetch(`/api/media?item=${item.id}`, {
        method: 'POST',
        body,
      })
      const result = await response.json()
      if (!response.ok || result.failed)
        throw Error(
          result.error ||
            'Recording could not be stored. The local preview is retained for retry.',
        )
      setFile(null)
      setPreview('')
      setConfirmed(false)
      onAttached()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setUploading(false)
      onBusy(false)
    }
  }
  return (
    <section
      aria-label="Record Instagram playback"
      className="flex flex-col gap-3"
    >
      <h3 className="font-medium">Manual video recording</h3>
      <p className="text-sm text-muted-foreground">
        Use this if automatic capture cannot record the video. Open the post in
        Instagram. Choose its browser tab and enable tab audio in the browser
        picker, click Share to start recording, play the video, then stop and
        review. The Share button grants this app access to the selected tab; it
        does not publish or send the video to anyone. Recording re-encodes
        playback and may include player controls. Up to 10 minutes or 64 MiB.
      </p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!supported && (
        <p className="text-sm text-muted-foreground">
          Tab recording is unavailable in this browser. Open the local library
          in Chrome or Edge, or attach a recording you already have.
        </p>
      )}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => void start()}
          disabled={!supported || recording || uploading}
        >
          Start recording
        </Button>
        {recording && (
          <>
            <Button type="button" onClick={() => recorder.current?.stop()}>
              Stop recording
            </Button>
            <p role="status">Recording · {seconds}s</p>
          </>
        )}
      </div>
      {preview && file && (
        <>
          <video
            src={preview}
            controls
            className="max-h-72 w-full rounded-lg"
          />
          <Field>
            <FieldLabel>
              <Checkbox
                checked={confirmed}
                onCheckedChange={(checked) => setConfirmed(!!checked)}
              />
              This recording shows the selected Instagram post
            </FieldLabel>
            <FieldDescription>
              {(file.size / 1024 / 1024).toFixed(1)} MiB · Recorded playback;
              completeness unconfirmed
            </FieldDescription>
          </Field>
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={!confirmed || uploading}
              onClick={() => void attach()}
            >
              Attach recording
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={uploading}
              onClick={() => {
                setFile(null)
                setPreview('')
                setConfirmed(false)
              }}
            >
              Discard recording
            </Button>
          </div>
        </>
      )}
    </section>
  )
}

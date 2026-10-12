import { createFileRoute } from '@tanstack/react-router'
import { getDb } from '../db/client.server'
import { mediaStore } from '../services/media/storage.server'
import { handleBrowserCapture } from '../services/media/browser-capture.server'
const handle = ({ request }: { request: Request }) =>
  handleBrowserCapture(request, getDb(), mediaStore)
export const Route = createFileRoute('/api/browser-capture')({
  server: { handlers: { POST: handle, OPTIONS: handle } },
})

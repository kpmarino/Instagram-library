import { createFileRoute } from '@tanstack/react-router'
import { getDb } from '../db/client.server'
import { mediaStore } from '../services/media/storage.server'
import { handleMedia } from '../services/media/http.server'
const handle = ({ request }: { request: Request }) =>
  handleMedia(request, getDb(), mediaStore)
export const Route = createFileRoute('/api/media')({
  server: { handlers: { GET: handle, POST: handle } },
})

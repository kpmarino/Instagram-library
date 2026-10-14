import { CaptureReport, type CaptureReportRow } from './capture-report'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table'
import { libraryRequest } from './api'
type Activity = {
  id: string
  name: string
  status: string
  captured: number
  attention: number
  skipped: number
  pending: number
  done: number
  total: number
  createdAt: string
}
export function CaptureActivity() {
  const [report, setReport] = useState<CaptureReportRow[]>([])
  const [rows, setRows] = useState<Activity[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    libraryRequest('?view=queue', undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setRows(result.history)
          setReport(result.report ?? [])
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [revision])
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          The 100 most recent completed or cancelled captures. Older records
          remain stored.
        </p>
        <Button
          variant="outline"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          Refresh activity
        </Button>
      </div>
      {loading ? (
        <p role="status">Loading capture activity…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : rows.length ? (
        <div
          aria-label="Capture activity history"
          className="max-h-[60dvh] overflow-y-auto overscroll-contain rounded-lg border"
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Capture</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Outcomes</TableHead>
                <TableHead>Report</TableHead>
                <TableHead>Queued</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((job) => (
                <TableRow key={job.id}>
                  <TableCell className="max-w-64 truncate" title={job.name}>
                    {job.name}
                  </TableCell>
                  <TableCell>{job.status}</TableCell>
                  <TableCell className="max-w-48 whitespace-normal align-top">
                    {job.captured} captured · {job.attention} need attention ·{' '}
                    {job.pending} pending
                  </TableCell>
                  <TableCell className="w-80 min-w-64 max-w-80 whitespace-normal align-top">
                    <CaptureReport jobId={job.id} rows={report} finished />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <time dateTime={job.createdAt}>
                      {new Date(job.createdAt).toLocaleString()}
                    </time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p>No past captures.</p>
      )}
    </div>
  )
}

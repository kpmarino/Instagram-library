import { CaptureReport, type CaptureReportRow } from './capture-report'
import { Fragment, useEffect, useState } from 'react'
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
          className="min-w-0 rounded-lg border"
        >
          <Table className="table-fixed" containerClassName="overflow-visible">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[30%]">Capture</TableHead>
                <TableHead className="w-[20%]">Result</TableHead>
                <TableHead className="w-[30%]">Outcomes</TableHead>
                <TableHead className="w-[20%]">Queued</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((job) => (
                <Fragment key={job.id}>
                  <TableRow>
                    <TableCell
                      className="whitespace-normal break-words align-top"
                      title={job.name}
                    >
                      <span className="line-clamp-3">{job.name}</span>
                    </TableCell>
                    <TableCell className="whitespace-normal break-words align-top">
                      {job.status}
                    </TableCell>
                    <TableCell className="max-w-48 whitespace-normal align-top">
                      {job.captured} captured · {job.attention} need attention ·{' '}
                      {job.pending} pending
                    </TableCell>
                    <TableCell className="whitespace-normal break-words align-top">
                      <time dateTime={job.createdAt}>
                        {new Date(job.createdAt).toLocaleString()}
                      </time>
                    </TableCell>
                  </TableRow>
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={4} className="whitespace-normal p-2">
                      <CaptureReport jobId={job.id} rows={report} finished />
                    </TableCell>
                  </TableRow>
                </Fragment>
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

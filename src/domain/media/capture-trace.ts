export type CaptureTraceEvent = {
  elapsedMs: number
  stage: string
  outcome: string
  code: string
  details: Record<string, string | number | boolean>
}
export type CaptureTrace = {
  version: 1
  jobId: string
  itemId: string
  outcome: string
  events: CaptureTraceEvent[]
  truncated: boolean
}
export type TraceRecorder = (
  stage: string,
  outcome: string,
  code: string,
  details?: CaptureTraceEvent['details'],
) => void
// URLs retain only host/path: signed query strings, credentials and fragments never enter logs.
export function traceUrl(value: string) {
  try {
    const u = new URL(value)
    return `${u.protocol}//${u.host}${u.pathname}`.slice(0, 500)
  } catch {
    return '[invalid URL]'
  }
}
export function createCaptureTrace(jobId: string, itemId: string) {
  const started = Date.now()
  const trace: CaptureTrace = {
    version: 1,
    jobId,
    itemId,
    outcome: 'started',
    events: [],
    truncated: false,
  }
  const record: TraceRecorder = (stage, outcome, code, details = {}) => {
    if (trace.events.length >= 100) {
      trace.truncated = true
      if (stage !== 'capture') return
      trace.events.pop()
    }
    trace.events.push({
      elapsedMs: Date.now() - started,
      stage,
      outcome,
      code,
      details,
    })
  }
  return { trace, record }
}

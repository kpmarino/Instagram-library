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
export function traceBrowserMessage(value: string) {
  return value
    .slice(0, 5000)
    .replace(/https?:\/\/[^\s"'<>]+/g, (url) => traceUrl(url))
    .replace(
      /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+\/-]+=*(?=$|[\s,"';])/gi,
      '[redacted]',
    )
    .replace(
      /\b(authorization|access_token|cookie|token|password)["']?\s*[:=]\s*["']?[^\s,"';]+/gi,
      '$1=[redacted]',
    )
    .replace(
      /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
      '[redacted]',
    )
    .slice(0, 500)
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
      const essential = (event: Pick<CaptureTraceEvent, 'stage' | 'details'>) =>
        event.stage === 'capture' ||
        (event.stage === 'browser response' &&
          Number(event.details.httpStatus) >= 400)
      if (!essential({ stage, details })) return
      const index = trace.events.findIndex((event) => !essential(event))
      trace.events.splice(index < 0 ? 0 : index, 1)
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

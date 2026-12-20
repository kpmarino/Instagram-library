export type CaptureIssueCategory =
  | 'missing-media'
  | 'source-unavailable'
  | 'source-deleted'
  | 'incomplete'
  | 'video-needed'
  | 'restriction'
  | 'local-failure'
export class CaptureStopped extends Error {
  constructor(
    message: string,
    public readonly category: CaptureIssueCategory = 'source-unavailable',
  ) {
    super(message)
    this.name = 'CaptureStopped'
  }
}
export const stopsQueue = (category: CaptureIssueCategory) =>
  category === 'restriction' || category === 'local-failure'
export function captureIssue(error: unknown) {
  const category: CaptureIssueCategory =
    error instanceof CaptureStopped ? error.category : 'local-failure'
  return {
    category,
    reason:
      error instanceof CaptureStopped
        ? error.message.slice(0, 240)
        : 'Unexpected local capture failure. Review admin diagnostics before resuming.',
    recovery: (category === 'video-needed'
      ? 'video'
      : stopsQueue(category)
        ? 'review'
        : 'images') as 'video' | 'review' | 'images',
    recordedAt: new Date().toISOString(),
  }
}

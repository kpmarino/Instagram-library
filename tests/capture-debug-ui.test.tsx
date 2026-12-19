import { it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { CaptureDebugLog } from '../src/components/library/capture-debug-log'
it('renders inspectable source steps and identifies missing historical traces', () => {
  const html = renderToStaticMarkup(
    <CaptureDebugLog
      initial={{
        captureQueue: {
          control: { paused: 1, stopReason: 'No uncropped public media' },
          jobs: [],
        },
        captureTraces: [
          {
            id: 'trace',
            createdAt: '2026-10-12T12:00:00Z',
            detail: JSON.stringify({
              version: 1,
              jobId: 'job',
              itemId: 'item',
              outcome: 'blocked',
              truncated: false,
              events: [
                {
                  elapsedMs: 10,
                  stage: 'selection',
                  outcome: 'empty',
                  code: 'public-instagram.server.ts:parsePublicPost',
                  details: { selectedFiles: 0 },
                },
              ],
            }),
          },
        ],
      }}
    />,
  )
  expect(html).toContain(
    'src/services/media/public-instagram.server.ts:parsePublicPost',
  )
  expect(html).toContain('selectedFiles')
  expect(html).toContain('Older attempts have only a stop reason')
  expect(html).toContain('<details')
  expect(html).toContain('Refresh log')
})

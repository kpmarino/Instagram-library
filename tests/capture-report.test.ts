import { it, expect } from 'vitest'
import {
  filterReportRows,
  reportMediaType,
  reportRetryIds,
} from '../src/domain/media/capture-report'
const row = (
  itemId: string,
  contentType: string | null,
  recovery = 'images',
  status = 'skipped',
) => ({ itemId, contentType, status, issue: { recovery } })
it('classifies videos by source, recording recovery or retained video evidence without calling unknown objects images', () => {
  expect(reportMediaType(row('image', 'image'))).toBe('image')
  expect(reportMediaType(row('video', 'image', 'video'))).toBe('video')
  expect(reportMediaType({ ...row('recording', null), hasVideo: true })).toBe(
    'video',
  )
  expect(reportMediaType(row('unknown', null))).toBe('unknown')
})
it('includes mixed posts in both image and video filters and keeps report order', () => {
  const rows = [
    row('one', 'image'),
    row('two', 'mixed'),
    row('three', 'video'),
    row('four', null),
  ]
  expect(filterReportRows(rows, 'image').map((r) => r.itemId)).toEqual([
    'one',
    'two',
  ])
  expect(filterReportRows(rows, 'video').map((r) => r.itemId)).toEqual([
    'two',
    'three',
  ])
  expect(filterReportRows(rows, 'unknown').map((r) => r.itemId)).toEqual([
    'four',
  ])
})
it('selects only unresolved retryable rows in the visible filter', () => {
  const rows = [
    row('one', 'image'),
    row('captured', 'image', 'images', 'captured'),
    {
      ...row('resolved', 'image'),
      issue: { recovery: 'images', resolvedAt: '2026-10-16' },
    },
    row('video', 'video'),
  ]
  expect(reportRetryIds(filterReportRows(rows, 'image'))).toEqual(['one'])
})

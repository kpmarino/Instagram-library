import { vi, it, expect, beforeEach } from 'vitest'
import { EventEmitter } from 'node:events'
const mocks = vi.hoisted(() => ({ lookup: vi.fn(), request: vi.fn() }))
vi.mock('node:dns/promises', () => ({ lookup: mocks.lookup }))
vi.mock('node:https', () => ({ request: mocks.request }))
import { readCatalogResource } from '../src/services/colors/site-catalog.server'
beforeEach(() => {
  mocks.lookup.mockReset()
  mocks.request.mockReset()
})
it('does not connect when DNS resolves to a private or mixed-public/private address', async () => {
  for (const addresses of [
    [{ address: '127.0.0.1', family: 4 }],
    [
      { address: '1.1.1.1', family: 4 },
      { address: '10.0.0.1', family: 4 },
    ],
  ]) {
    mocks.lookup.mockResolvedValue(addresses)
    await expect(
      readCatalogResource('https://catalog.example/colors'),
    ).rejects.toThrow('public IPv4')
  }
  expect(mocks.request).not.toHaveBeenCalled()
})
function respond(status: number, headers: Record<string, string>, body = '') {
  mocks.request.mockImplementation((_url, options, callback) => {
    const response = Object.assign(new EventEmitter(), {
      statusCode: status,
      headers,
      resume: vi.fn(),
      destroy: vi.fn(),
    })
    const request = {
      on: vi.fn(),
      end: () =>
        queueMicrotask(() => {
          callback(response)
          response.emit('data', Buffer.from(body))
          response.emit('end')
        }),
    }
    expect(options.headers['User-Agent']).toContain('catalog-import')
    expect(options.signal).toBeInstanceOf(AbortSignal)
    return request
  })
}
it('pins the checked DNS address in TLS lookup and bounds response bytes', async () => {
  mocks.lookup.mockResolvedValue([{ address: '1.1.1.1', family: 4 }])
  respond(200, { 'content-type': 'text/html' }, 'hello')
  const result = await readCatalogResource('https://catalog.example/colors', 10)
  expect(result.bytes.toString()).toBe('hello')
  const options = mocks.request.mock.calls[0][1]
  const callback = vi.fn()
  options.lookup('catalog.example', { all: true }, callback)
  expect(callback).toHaveBeenCalledWith(null, [
    { address: '1.1.1.1', family: 4 },
  ])
  await expect(
    readCatalogResource('https://catalog.example/colors', 2),
  ).rejects.toThrow('too large')
})
it('validates redirect destinations and does not retry access denial', async () => {
  mocks.lookup.mockResolvedValue([{ address: '1.1.1.1', family: 4 }])
  respond(302, { location: 'https://127.0.0.1/private' })
  await expect(
    readCatalogResource('https://catalog.example/colors'),
  ).rejects.toThrow('public HTTPS')
  expect(mocks.request).toHaveBeenCalledTimes(1)
  mocks.request.mockReset()
  respond(429, {})
  await expect(
    readCatalogResource('https://catalog.example/colors'),
  ).rejects.toThrow('HTTP 429')
  expect(mocks.request).toHaveBeenCalledTimes(1)
})

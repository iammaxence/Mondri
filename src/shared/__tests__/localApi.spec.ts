import { afterEach, expect, it, vi } from 'vitest'
import { request } from '../localApi'

afterEach(() => vi.unstubAllGlobals())

it('should use GET and return parsed JSON when given only a path', async () => {
  // Given
  const body = { name: 'Design' }
  const fetch = vi.fn().mockResolvedValue(Response.json(body))
  vi.stubGlobal('fetch', fetch)

  // When
  const result = await request<typeof body>('/workspaces/design')

  // Then
  expect(result).toEqual(body)
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/workspaces/design', {
    method: 'GET', headers: undefined, body: undefined,
  })
})

it('should send a JSON body when given an update payload', async () => {
  // Given
  const fetch = vi.fn().mockResolvedValue(Response.json({}))
  vi.stubGlobal('fetch', fetch)
  const body = { name: 'Design' }

  // When
  await request('/workspaces/design', 'PATCH', body)

  // Then
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/workspaces/design', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
})

it('should report the API message when a JSON error is returned', async () => {
  // Given
  const response = Response.json({ message: 'Board not found.' }, { status: 404 })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))

  // When
  const result = request('/boards/missing')

  // Then
  await expect(result).rejects.toThrow('Board not found.')
})

it.each([
  ['a non-JSON body', () => new Response('Bad Gateway', { status: 502 })],
  ['JSON without a message', () => Response.json({}, { status: 500 })],
] as const)('should report a storage error when the API fails with %s', async (_format, makeResponse) => {
  // Given
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(makeResponse()))

  // When
  const result = request('/boards')

  // Then
  await expect(result).rejects.toThrow('Could not reach Mondri’s local storage.')
})

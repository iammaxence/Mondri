import { afterEach, expect, it, vi } from 'vitest'
import { elementTypeApi } from '../elementTypeApi'

afterEach(() => vi.unstubAllGlobals())

it.each([
  { id: undefined, path: '/api/element-types', method: 'POST' },
  { id: 'db', path: '/api/element-types/db', method: 'PUT' },
])('should send a $method request when saving an element type', async ({ id, path, method }) => {
  // Given
  const draft = { name: 'Database', fields: [] }
  const fetch = vi.fn().mockResolvedValue(Response.json({ ...draft, id: 'db' }))
  vi.stubGlobal('fetch', fetch)

  // When
  const type = await elementTypeApi.save(draft, id)

  // Then
  expect(fetch).toHaveBeenCalledExactlyOnceWith(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(draft),
  })
  expect(type).toEqual({ ...draft, id: 'db' })
})

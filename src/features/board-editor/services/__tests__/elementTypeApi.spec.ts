import { afterEach, expect, it, vi } from 'vitest'
import { elementTypeApi } from '../elementTypeApi'

afterEach(() => vi.unstubAllGlobals())

it.each([
  { run: () => elementTypeApi.list(), response: [{ id: 'db', name: 'Database', fields: [{ id: 'size', name: 'Size', kind: 'integer' }] }] },
  { run: () => elementTypeApi.save({ name: 'Database', fields: [] }), response: { name: 'Database', fields: [] } },
])('should reject the response when element type data is invalid', async ({ run, response }) => {
  // Given
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(response)))

  // When
  const result = run()

  // Then
  await expect(result).rejects.toThrow('invalid element type data')
})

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

import { afterEach, expect, it, vi } from 'vitest'
import { importBoardImage } from '../boardImages'

afterEach(() => vi.unstubAllGlobals())

function stubImageUpload(response: object) {
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:example')
    static revokeObjectURL = vi.fn()
  })
  vi.stubGlobal('Image', class {
    naturalWidth = 120
    naturalHeight = 80
    decode = vi.fn().mockResolvedValue(undefined)
  })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(response)))
  return new File(['image'], 'example.png', { type: 'image/png' })
}

it('should return the imported image dimensions and ID when the upload succeeds', async () => {
  // Given
  const file = stubImageUpload({ id: 'asset' })

  // When
  const image = await importBoardImage(file, new AbortController().signal)

  // Then
  expect(image).toEqual({ assetId: 'asset', width: 120, height: 80 })
})

it('should reject the upload response when the image ID is missing', async () => {
  // Given
  const file = stubImageUpload({})

  // When
  const image = importBoardImage(file, new AbortController().signal)

  // Then
  await expect(image).rejects.toThrow('invalid image ID')
})

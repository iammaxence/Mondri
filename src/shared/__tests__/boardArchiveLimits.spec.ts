import { expect, it } from 'vitest'
import { validArchiveBitmap } from '../boardArchiveLimits'

function bitmap() {
  const bytes = new Uint8Array(58)
  const header = new DataView(bytes.buffer)
  bytes.set([0x42, 0x4d])
  header.setUint32(2, bytes.length, true)
  header.setUint32(10, 54, true)
  header.setUint32(14, 40, true)
  header.setInt32(18, 1, true)
  header.setInt32(22, 1, true)
  header.setUint16(26, 1, true)
  header.setUint16(28, 24, true)
  return bytes
}

it('should accept a bitmap when its raster contains a complete scanline', () => {
  // Given
  const bytes = bitmap()

  // When
  const valid = validArchiveBitmap(bytes)

  // Then
  expect(valid).toBe(true)
})

it('should reject a bitmap when the scanline is truncated', () => {
  // Given
  const bytes = bitmap().subarray(0, 56)
  new DataView(bytes.buffer).setUint32(2, bytes.length, true)

  // When
  const valid = validArchiveBitmap(bytes)

  // Then
  expect(valid).toBe(false)
})

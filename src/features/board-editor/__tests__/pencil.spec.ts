import { describe, expect, it } from 'vitest'
import { relativePoint } from '../pencil'

describe('Pencil coordinates', () => {
  it('should preserve the direction of a point when converting it to stroke-local coordinates', () => {
    // Given
    const point = Object.freeze({ x: -47, y: 18 })
    const origin = Object.freeze({ x: -20, y: -5 })

    // When
    const local = relativePoint(point, origin)

    // Then
    expect(local).toEqual({ x: -27, y: 23 })
  })
})

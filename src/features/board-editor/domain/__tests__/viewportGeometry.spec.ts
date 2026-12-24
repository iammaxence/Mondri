import { describe, expect, it } from 'vitest'
import { boardPointAt, zoomAround } from '../viewportGeometry'

describe('Viewport coordinates', () => {
  it('should recover the board coordinates when the view is scaled and translated', () => {
    // Given
    const point = { x: 50, y: 80 }

    // When
    const boardPoint = boardPointAt(point, { x: 10, y: -20 }, 2)

    // Then
    expect(boardPoint).toEqual({ x: 20, y: 50 })
  })

  it('should preserve the anchored board point when zoom changes', () => {
    // Given
    const anchor = { x: 110, y: 80 }
    const offset = { x: 10, y: -20 }

    // When
    const next = zoomAround(anchor, offset, 1, 0.5)

    // Then
    expect(next).toEqual({ x: 60, y: 30 })
    expect(boardPointAt(anchor, next, 0.5)).toEqual(boardPointAt(anchor, offset, 1))
  })
})

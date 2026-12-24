import { describe, expect, it } from 'vitest'
import { elementBounds, fitMinimap, fromMinimap, sceneBounds, toMinimap } from '../minimapGeometry'
import type { BoardShape, BoardStroke } from '../../../../shared/boardScene'

describe('Minimap geometry', () => {
  it('should include the origin when all shapes lie on one side of it', () => {
    // Given
    const rectangle: BoardShape = { id: 'rect', kind: 'rectangle', x: -210, y: 30, width: 80, height: 25 }

    // When
    const bounds = sceneBounds([rectangle])

    // Then
    expect(bounds).toEqual({ left: -210, top: 0, right: 0, bottom: 55 })
  })

  it('should swap the rectangle extents when rotated by a quarter turn', () => {
    // Given
    const rectangle: BoardShape = { id: 'rect', kind: 'rectangle', x: 50, y: 20, width: 100, height: 40, rotation: 90 }

    // When
    const bounds = elementBounds(rectangle)

    // Then
    expect(bounds.x).toBeCloseTo(10)
    expect(bounds.y).toBeCloseTo(20)
    expect(bounds.width).toBeCloseTo(40)
    expect(bounds.height).toBeCloseTo(100)
  })

  it('should include the brush radius when finding the extents of a rotated stroke', () => {
    // Given
    const stroke: BoardStroke = {
      id: 'stroke', kind: 'stroke', x: -20, y: -10, rotation: 90, strokeWidth: 6, color: '#2047d6',
      points: [{ x: 0, y: 0 }, { x: 40, y: 15 }],
    }

    // When
    const bounds = elementBounds(stroke)

    // Then
    expect(bounds.x).toBeCloseTo(-38)
    expect(bounds.y).toBeCloseTo(-13)
    expect(bounds.width).toBeCloseTo(21)
    expect(bounds.height).toBeCloseTo(46)
  })

  it('should fit both content and the viewport with padding when the viewport is far away', () => {
    // Given
    const bounds = { left: -120, top: -40, right: 0, bottom: 0 }
    const viewport = { x: 10_000, y: 700, width: 900, height: 400 }

    // When
    const projection = fitMinimap(bounds, viewport)
    const start = toMinimap({ x: bounds.left, y: bounds.top }, projection)
    const end = toMinimap({ x: viewport.x + viewport.width, y: viewport.y + viewport.height }, projection)

    // Then
    expect(start.x).toBeCloseTo(8)
    expect(end.x).toBeCloseTo(172)
    expect(start.y).toBeGreaterThanOrEqual(8)
    expect(end.y).toBeLessThanOrEqual(112)
  })

  it('should recover the original board point when projection is reversed', () => {
    // Given
    const projection = { scale: 0.125, translation: { x: 90, y: 60 } }
    const point = { x: -160, y: 244 }

    // When
    const minimapPoint = toMinimap(point, projection)
    const boardPoint = fromMinimap(minimapPoint, projection)

    // Then
    expect(minimapPoint).toEqual({ x: 70, y: 90.5 })
    expect(boardPoint).toEqual(point)
  })
})


it('should use the true extents when an ellipse rotates around its center', () => {
  // Given
  const ellipse: BoardShape = { id: 'oval', kind: 'ellipse', x: 10, y: 20, width: 100, height: 40, rotation: 90 }

  // When
  const bounds = elementBounds(ellipse)

  // Then
  expect(bounds).toEqual({ x: 40, y: -10, width: 40, height: 100 })
})


it('should fit the actual diamond tips when a diamond rotates', () => {
  // Given
  const diamond: BoardShape = { id: 'diamond', kind: 'diamond', x: 0, y: 0, width: 100, height: 100, rotation: 45 }

  // When
  const bounds = elementBounds(diamond)

  // Then
  expect(bounds.x).toBeCloseTo(-35.355)
  expect(bounds.y).toBeCloseTo(35.355)
  expect(bounds.width).toBeCloseTo(70.711)
  expect(bounds.height).toBeCloseTo(70.711)
})

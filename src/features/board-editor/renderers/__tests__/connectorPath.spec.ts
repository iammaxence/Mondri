import Konva from 'konva'
import { expect, it, vi } from 'vitest'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { measureConnectorPath } from '../connectorPath'

it.each([
  { route: 'a straight line', points: [0, 0, 60, 80], distance: 50, position: { x: 30, y: 40 } },
  { route: 'an orthogonal bend', points: [0, 0, 30, 0, 30, 70], distance: 50, position: { x: 30, y: 20 } },
  { route: 'a cubic Bézier', points: [0, 0, 0, 60, 60, 60, 60, 0], bezier: true, distance: 60, position: { x: 30, y: 45 } },
])('should measure distance along $route when using the arrow geometry', ({ points, bezier, distance, position }) => {
  // Given
  stubKonvaDrawing()
  const arrow = new Konva.Arrow({ points, bezier })

  try {
    // When
    const path = measureConnectorPath(arrow)
    const point = path.pointAt(distance)

    // Then
    expect(point.x).toBeCloseTo(position.x)
    expect(point.y).toBeCloseTo(position.y)
    expect(path.pointAt(path.length)).toEqual({ x: points.at(-2), y: points.at(-1) })
  } finally {
    arrow.destroy()
    vi.restoreAllMocks()
  }
})

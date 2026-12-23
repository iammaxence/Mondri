import { describe, expect, it } from 'vitest'
import { boundsBetween, intersectsBounds, translateSelection } from '../boardSelection'
import type { BoardShape } from '../../../shared/boardScene'

describe('Board selection', () => {
  it('should normalize rectangle bounds when the endpoint is above and to the left of the start', () => {
    // Given
    const start = { x: 30, y: 45 }
    const end = { x: 10, y: 5 }

    // When
    const bounds = boundsBetween(start, end)

    // Then
    expect(bounds).toEqual({ x: 10, y: 5, width: 20, height: 40 })
  })

  it('should accept partial overlap when an element crosses the selection boundary', () => {
    // Given
    const box = { x: 10, y: 10, width: 20, height: 20 }
    const element = { x: 25, y: 0, width: 20, height: 25 }

    // When
    const intersects = intersectsBounds(box, element)

    // Then
    expect(intersects).toBe(true)
  })

  it('should preserve unchanged elements and geometry when moving a selection', () => {
    // Given
    const selected: BoardShape = Object.freeze({
      id: 'circle', kind: 'circle', x: 10, y: 20, width: 40, height: 40, rotation: 30,
    })
    const outside = { ...selected, id: 'outside' }
    const scene = Object.freeze([selected, outside])

    // When
    const next = translateSelection(scene, new Set(['circle']), { x: -5, y: 7 })

    // Then
    expect(next[0]).toEqual({ ...selected, x: 5, y: 27 })
    expect(next[1]).toBe(outside)
    expect(scene[0]).toBe(selected)
  })
})

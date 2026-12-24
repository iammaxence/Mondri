import { describe, expect, it } from 'vitest'
import { boundsBetween, expandSelection, intersectsBounds, selectionGrouping, setSelectionGroup, translateSelection } from '../boardSelection'
import type { BoardShape } from '../../../../shared/boardScene'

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

  const first: BoardShape = { id: 'a', kind: 'rectangle', x: 0, y: 0, width: 40, height: 40, groupId: 'target' }
  const second = { ...first, id: 'b' }
  const loose = { ...first, id: 'c', groupId: undefined }
  const outside = { ...first, id: 'd', groupId: 'other' }

  it('should include every member when one grouped element is selected', () => {
    // Given
    const scene = [first, second, loose, outside]

    // When
    const ids = expandSelection(scene, new Set(['b', 'c']))

    // Then
    expect(ids).toEqual(new Set(['a', 'b', 'c']))
  })

  it('should identify the target when one group and an ungrouped element are selected', () => {
    // Given
    const scene = [first, second, loose, outside]

    // When
    const options = selectionGrouping(scene, new Set(['a', 'b', 'c']))

    // Then
    expect(options).toEqual({ canGroup: false, canUngroup: true, targetGroupId: 'target' })
  })

  it('should leave the target unset when the selection includes competing groups', () => {
    // Given
    const scene = [first, second, loose, outside]

    // When
    const options = selectionGrouping(scene, new Set(['a', 'b', 'c', 'd']))

    // Then
    expect(options.targetGroupId).toBeUndefined()
  })

  it('should preserve geometry and order when an element joins an existing group', () => {
    // Given
    const scene = [first, second, loose, outside]

    // When
    const next = setSelectionGroup(scene, new Set(['a', 'b', 'c']), 'target')

    // Then
    expect(next).toEqual([first, second, { ...loose, groupId: 'target' }, outside])
    expect(next[0]).toBe(first)
    expect(next[3]).toBe(outside)
  })

  it('should clear membership when selected groups are ungrouped', () => {
    // Given
    const scene = [first, second, outside]

    // When
    const next = setSelectionGroup(scene, new Set(['a', 'b']))

    // Then
    expect(next[0]).not.toHaveProperty('groupId')
    expect(next[1]).not.toHaveProperty('groupId')
    expect(next[2]).toBe(outside)
  })
})

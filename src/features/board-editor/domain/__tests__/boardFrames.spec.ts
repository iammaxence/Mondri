import { describe, expect, it } from 'vitest'
import type { BoardFrame, BoardShape } from '../../../../shared/boardScene'
import { assignFrames, frameDragLimits, frameEditFits, presetFrameBounds } from '../boardFrames'

const first: BoardFrame = { id: 'first', kind: 'frame', preset: 'free', x: 0, y: 0, width: 100, height: 100 }
const second: BoardFrame = { ...first, id: 'second', x: 25 }
const shape: BoardShape = { id: 'shape', kind: 'rectangle', x: 32, y: 10, width: 20, height: 20 }

describe('Board frames', () => {
  it('should place the wide slide at the requested origin when selected', () => {
    // Given
    const origin = { x: -40, y: 10 }

    // When
    const bounds = presetFrameBounds('slide-wide', origin)

    // Then
    expect(bounds).toEqual({ ...origin, width: 1280, height: 720 })
  })

  it('should choose the newest containing frame when an element moves into an overlap', () => {
    // Given
    const scene = [first, second, shape]

    // When
    const updated = assignFrames(scene, new Set([shape.id]))

    // Then
    expect(updated[2]?.frameId).toBe(second.id)
  })

  it('should retain the chosen ownership when a linked or detached object is moved inside another frame', () => {
    // Given
    const scene = [first, second, { ...shape, frameId: first.id }, { ...shape, id: 'detached', frameId: null }]

    // When
    const updated = assignFrames(scene, new Set([shape.id, 'detached']))

    // Then
    expect(updated).toBe(scene)
  })

  it('should share the tightest limits when moving several linked elements together', () => {
    // Given
    const scene = [first, { ...shape, frameId: first.id }, { ...shape, id: 'other', x: 70, y: 50, frameId: first.id }]

    // When
    const limits = frameDragLimits(scene, new Set([shape.id, 'other']))

    // Then
    expect(limits).toEqual({ minX: -32, maxX: 10, minY: -10, maxY: 30 })
  })

  it('should stop a frame from worsening an existing overhang when resized', () => {
    // Given
    const member = { ...shape, x: -5, frameId: first.id }
    const scene = [first, member]

    // When
    const smaller = frameEditFits(scene, [{ ...first, x: 5 }, member], new Set([first.id]))
    const larger = frameEditFits(scene, [{ ...first, x: -3 }, member], new Set([first.id]))

    // Then
    expect(smaller).toBe(false)
    expect(larger).toBe(true)
  })

  it('should leave a group outside when the new frame covers only one member', () => {
    // Given
    const scene = [{ ...shape, groupId: 'pair' }, { ...shape, id: 'other', groupId: 'pair', x: 150 }, first]

    // When
    const updated = assignFrames(scene, new Set(), first)

    // Then
    expect(updated).toBe(scene)
  })

  it('should preserve ownership when a newer frame is drawn over an existing member', () => {
    // Given
    const scene = [first, { ...shape, frameId: first.id }, second]

    // When
    const updated = assignFrames(scene, new Set(), second)

    // Then
    expect(updated).toBe(scene)
  })
})

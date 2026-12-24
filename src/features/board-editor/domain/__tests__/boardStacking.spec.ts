import { describe, expect, it } from 'vitest'
import { reorderStack, stackingTargets } from '../boardStacking'
import type { BoardShape } from '../../../../shared/boardScene'

function box(id: string, groupId?: string): BoardShape {
  return { id, name: id, groupId, kind: 'rectangle', x: 10, y: 20, width: 100, height: 100 }
}

describe('Board stacking', () => {
  it('should place the frontmost element directly behind a middle target when reordered', () => {
    // Given
    const scene = Array.from({ length: 8 }, (_, index) => box(String(index)))

    // When
    const next = reorderStack(scene, new Set(['7']), { kind: 'behind', targetIds: ['4'] })

    // Then
    expect(next.map(element => element.id)).toEqual(['0', '1', '2', '3', '7', '4', '5', '6'])
    expect(next[4]).toBe(scene[7])
  })

  it('should preserve selection order when placed in front of every member of an interleaved group', () => {
    // Given
    const scene = [box('a'), box('b', 'group'), box('c'), box('d', 'group'), box('e')]

    // When
    const next = reorderStack(scene, new Set(['a', 'c']), { kind: 'in-front', targetIds: ['b', 'd'] })

    // Then
    expect(next.map(element => element.id)).toEqual(['b', 'd', 'a', 'c', 'e'])
  })

  it('should preserve scene identity when the target is invalid or the order is already correct', () => {
    // Given
    const scene = [box('a'), box('b')]
    const selected = new Set(['a'])

    // When
    const behind = reorderStack(scene, selected, { kind: 'behind', targetIds: ['b'] })
    const invalid = reorderStack(scene, selected, { kind: 'in-front', targetIds: ['missing'] })

    // Then
    expect(behind).toBe(scene)
    expect(invalid).toBe(scene)
  })

  it('should list eligible groups once and order all targets front to back when names are resolved', () => {
    // Given
    const scene = [box('a', 'group'), box('b'), box('c', 'group'), box('d', 'selected'), box('e', 'selected')]

    // When
    const targets = stackingTargets(scene, [{ id: 'group', name: 'Diagram' }], new Set(['e']))

    // Then
    expect(targets.map(target => [target.name, target.ids])).toEqual([['Diagram', ['c', 'a']], ['b', ['b']]])
  })
})

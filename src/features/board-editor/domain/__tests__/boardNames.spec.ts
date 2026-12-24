import { describe, expect, it } from 'vitest'
import { boardName, nameElements, resolveGroups } from '../boardNames'
import type { BoardShape } from '../../../../shared/boardScene'

const box: BoardShape = { id: 'a', kind: 'rectangle', x: 0, y: 0, width: 50, height: 50 }

describe('Board names', () => {
  it('should skip occupied names when naming older elements', () => {
    // Given
    const named = { ...box, id: 'b', name: 'Rectangle 1' }

    // When
    const result = nameElements([box, named])

    // Then
    expect(result[0]?.name).toBe('Rectangle 2')
    expect(result[1]).toBe(named)
  })

  it('should retain saved records and name missing groups when resolving membership', () => {
    // Given
    const existing = { id: 'g1', name: 'Frontend' }
    const scene = [{ ...box, groupId: 'g2' }, { ...box, id: 'b', groupId: 'g1' }]

    // When
    const groups = resolveGroups(scene, [existing, { id: 'removed', name: 'Group 1' }])

    // Then
    expect(groups).toEqual([existing, { id: 'g2', name: 'Group 2' }])
  })

  it('should reject a blank or oversized value when validating a name', () => {
    // When
    const names = ['  ', 'a'.repeat(121), ' API '].map(boardName)

    // Then
    expect(names).toEqual([undefined, undefined, 'API'])
  })
})

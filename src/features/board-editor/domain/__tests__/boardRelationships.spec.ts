import { describe, expect, it } from 'vitest'
import type { BoardRelationship } from '../../../../shared/boardScene'
import { connectorPoints, relationshipError } from '../boardRelationships'

const edges: readonly BoardRelationship[] = [
  { id: '1', kind: 'precedes', fromElementId: 'ui', toElementId: 'api' },
  { id: '2', kind: 'precedes', fromElementId: 'api', toElementId: 'db' },
]

describe('Board relationships', () => {
  it.each([
    ['ui', 'db', undefined],
    ['db', 'ui', undefined],
    ['api', 'ui', undefined],
    ['ui', 'api', 'These elements already have this connection.'],
    ['api', 'api', 'Choose a different element.'],
  ])('should validate the order when connecting %s to %s', (from, to, expected) => {
    // Given
    const graph = edges

    // When
    const error = relationshipError(graph, from, to, 'precedes')

    // Then
    expect(error).toBe(expected)
  })

  it('should ignore the original edge when checking a reversal', () => {
    // Given
    const graph = edges

    // When
    const error = relationshipError(graph, 'api', 'ui', 'precedes', '1')

    // Then
    expect(error).toBeUndefined()
  })

  it('should approach both top edges when two endpoints overlap', () => {
    // Given
    const first = { x: 10, y: 10, width: 40, height: 40 }
    const second = { x: 20, y: 20, width: 40, height: 40 }

    // When
    const points = connectorPoints(first, second, 18)

    // Then
    expect(points).toEqual([30, 10, 30, -8, 40, -8, 40, 20])
  })

  it('should route reciprocal arrows around opposite edges when their endpoints overlap', () => {
    // Given
    const first = { x: 10, y: 10, width: 40, height: 40 }
    const second = { x: 20, y: 20, width: 40, height: 40 }

    // When
    const there = connectorPoints(first, second, 18, 'above')
    const back = connectorPoints(second, first, 18, 'below')

    // Then
    expect(there).toEqual([30, 10, 30, -8, 40, -8, 40, 20])
    expect(back).toEqual([40, 60, 40, 78, 30, 78, 30, 50])
  })
})

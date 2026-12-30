import { expect, it } from 'vitest'
import type { BoardFused, BoardRelationship, BoardShape } from '../../../../shared/boardScene'
import { fuseGroup } from '../boardFusion'

const group = { id: 'group', name: 'Diagram' }
const a: BoardShape = { id: 'a', kind: 'rectangle', x: 10, y: 30, width: 40, height: 20, groupId: group.id }
const b: BoardShape = { ...a, id: 'b', x: 60, background: '#ffffff' }
const outside: BoardShape = { ...a, id: 'outside', groupId: undefined }

function link(id: string, fromElementId: string, toElementId: string): BoardRelationship {
  return { id, kind: 'precedes', fromElementId, toElementId }
}

it('should replace members at the topmost member’s stack position when a group is fused', () => {
  // Given
  const scene = [a, outside, b]
  const external = link('external', 'a', 'outside')

  // When
  const result = fuseGroup(scene, [external, link('internal', 'a', 'b'), link('duplicate', 'b', 'outside')], group, 'fused')

  // Then
  expect(result).toMatchObject({
    scene: [outside, { id: 'fused', kind: 'fused', name: 'Diagram', x: 10, y: 30, width: 90, height: 20 }],
    relationships: [{ ...external, fromElementId: 'fused' }],
    fused: { parts: [{ drawing: { id: 'a', x: 0, y: 0 } }, { drawing: { id: 'b', x: 50, y: 0, background: '#ffffff' } }] },
  })
})

it('should preserve the transformed drawings when fusing an existing fused element again', () => {
  // Given
  const inner: BoardFused = {
    id: 'inner', kind: 'fused', x: 0, y: 40, width: 40, height: 20, contentWidth: 20, contentHeight: 20, groupId: group.id,
    parts: [
      { drawing: outside, transform: [1, 0, 0, 1, 3, 5] },
      { drawing: outside, transform: [1, 0, 0, 1, 0, 0] },
    ],
  }

  // When
  const result = fuseGroup([a, inner], [], group, 'fused')

  // Then
  expect(result).toMatchObject({
    fused: { parts: [{ drawing: { id: 'a' } }, { drawing: outside, transform: [2, 0, 0, 1, 6, 15] }, { drawing: outside }] },
  })
})

it('should retain both directions when fusing elements that share an outside connection', () => {
  // Given
  const scene = [a, outside, b]

  // When
  const result = fuseGroup(scene, [link('out', 'a', 'outside'), link('back', 'outside', 'b')], group, 'fused')

  // Then
  expect(result).toMatchObject({
    relationships: [link('out', 'fused', 'outside'), link('back', 'outside', 'fused')],
  })
})

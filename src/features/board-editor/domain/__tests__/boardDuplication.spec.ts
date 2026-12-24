import { describe, expect, it } from 'vitest'
import type { BoardFrame, BoardShape, BoardStroke, BoardText } from '../../../../shared/boardScene'
import { duplicateElements, elementsToDuplicate } from '../boardDuplication'

const frame: BoardFrame = {
  id: 'frame', kind: 'frame', name: 'Slides', x: 0, y: 0, width: 200, height: 200,
  preset: 'free', background: '#ff00ff',
}
const rectangle: BoardShape = {
  id: 'rect', kind: 'rectangle', name: 'Gateway', x: 150, y: 180, width: 40, height: 20,
  frameId: 'frame', groupId: 'group',
}
const label: BoardText = {
  id: 'label', kind: 'text', x: 110, y: 160, width: 70, height: 20, rotation: 10,
  text: 'API', fontSize: 16, alignment: 'center', frameId: 'frame', groupId: 'group',
}

describe('Board duplication', () => {
  it('should copy a frame and remap the groups and ownership of its contents when the frame is selected', () => {
    // Given
    const detached: BoardStroke = {
      id: 'stroke', kind: 'stroke', frameId: null, x: 100, y: 50, color: '#18181b',
      strokeWidth: 3, points: [{ x: 0, y: 0 }, { x: 8, y: 12 }],
    }
    const scene = [frame, label, rectangle, detached]
    const groups = [{ id: 'group', name: 'Services' }]
    const elementIds = new Map([['frame', 'frame-copy'], ['label', 'label-copy'], ['rect', 'rect-copy']])
    const groupIds = new Map([['group', 'group-copy']])

    // When
    const originals = elementsToDuplicate(scene, new Set(['frame']))
    const result = duplicateElements(scene, groups, originals, elementIds, groupIds, 24)

    // Then
    expect(result.scene.slice(0, scene.length)).toEqual(scene)
    expect(result.scene.slice(scene.length)).toEqual([
      { ...frame, id: 'frame-copy', name: 'Slides copy', x: 24, y: 24 },
      { ...label, id: 'label-copy', x: 134, y: 184, groupId: 'group-copy', frameId: 'frame-copy' },
      { ...rectangle, id: 'rect-copy', name: 'Gateway copy', x: 174, y: 204, groupId: 'group-copy', frameId: 'frame-copy' },
    ])
    expect(result.groups).toEqual([...groups, { id: 'group-copy', name: 'Services copy' }])
  })

  it('should keep a copied group together and inside its original frame when a member is selected near an edge', () => {
    // Given
    const scene = [frame, label, rectangle]
    const originals = elementsToDuplicate(scene, new Set(['rect']))
    const elementIds = new Map([['label', 'label-copy'], ['rect', 'rect-copy']])
    const groupIds = new Map([['group', 'group-copy']])

    // When
    const result = duplicateElements(scene, [], originals, elementIds, groupIds, 24)

    // Then
    expect(result.scene.slice(scene.length)).toMatchObject([
      { id: 'label-copy', x: 86, y: 136, groupId: 'group-copy', frameId: 'frame' },
      { id: 'rect-copy', x: 126, y: 156, groupId: 'group-copy', frameId: 'frame' },
    ])
  })

  it('should preserve explicit detachment and ink geometry when a stroke is copied inside a frame', () => {
    // Given
    const stroke: BoardStroke = {
      id: 'stroke', kind: 'stroke', frameId: null, x: 100, y: 50, color: '#18181b',
      strokeWidth: 3, points: [{ x: 0, y: 0 }, { x: 8, y: 12 }],
    }

    // When
    const result = duplicateElements([frame, stroke], [], [stroke], new Map([['stroke', 'copy']]), new Map(), 24)

    // Then
    expect(result.scene[2]).toEqual({ ...stroke, id: 'copy', x: 124, y: 74 })
  })
})

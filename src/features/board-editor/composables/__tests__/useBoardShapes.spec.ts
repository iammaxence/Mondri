import Konva from 'konva'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBoardConnections } from '../useBoardConnections'
import { useConnectorDraft } from '../useConnectorDraft'
import { useBoardShapes } from '../useBoardShapes'
import { readConnectorStyle } from '../../renderers/connectorStyle'
import type { BoardImage, BoardScene, BoardShape, BoardText } from '../../../../shared/boardScene'
import { stubPointerCapture } from '../../../../../tests/fixtures/boardCanvas'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'

const rectangle: BoardShape = { id: 'rect', kind: 'rectangle', x: 15, y: 20, width: 144, height: 96 }

afterEach(() => vi.restoreAllMocks())

function setupShapes(scene: BoardScene = [], clickElement: (id: string) => void = vi.fn(), doubleClickElement?: (id: string) => void) {
  stubKonvaDrawing()
  const stage = new Konva.Stage({ container: document.createElement('div'), width: 500, height: 400 })
  const editingBlocked = ref(false)
  const onEdit = vi.fn()
  const shapes = useBoardShapes(scene, editingBlocked, onEdit)
  const layer = shapes.attachShapes(stage, { clickElement, doubleClickElement })
  return { stage, layer, shapes, onEdit, editingBlocked }
}

describe('Board shape state', () => {
  it('should restore the original group and fuse it again when undo and redo are used', () => {
    // Given
    const groupId = 'diagram'
    const members = [{ ...rectangle, groupId }, { ...rectangle, id: 'other', x: 200, groupId }]
    const { stage, layer, shapes, onEdit } = setupShapes(members)
    const original = shapes.scene.value
    const groups = shapes.groups.value

    try {
      // When
      shapes.fuseGroupById(groupId)
      const fused = shapes.scene.value
      const fusedId = fused[0]!.id
      shapes.restoreHistory('undo')
      const restored = shapes.scene.value
      const restoredGroups = shapes.groups.value
      shapes.restoreHistory('redo')

      // Then
      expect(fused).toEqual([expect.objectContaining({ kind: 'fused', parts: expect.any(Array) })])
      expect(restored).toBe(original)
      expect(restoredGroups).toBe(groups)
      expect(shapes.scene.value).toBe(fused)
      expect(shapes.groups.value).toEqual([])
      expect(layer.findOne(`#${fusedId}`)).toBeDefined()
      expect(layer.findOne('#rect')).toBeUndefined()
      expect(onEdit).toHaveBeenCalledTimes(3)
    } finally {
      stage.destroy()
    }
  })

  it('should switch the open inspector when another shape is clicked', () => {
    // Given
    const other: BoardShape = { ...rectangle, id: 'other', x: 200, background: '#2a3050' }
    const scene = ref([rectangle, other])
    const inspector = useBoardConnections({
      active: ref(false), scene, connectElements: vi.fn(), reverseConnection: vi.fn(),
    })
    inspector.openInspector(rectangle.id)
    const { stage, layer } = setupShapes(scene.value, inspector.inspectIfOpen)
    const content = stage.getContent()
    const target = layer.findOne<Konva.Rect>('#other')!
    vi.spyOn(stage, 'getIntersection').mockReturnValue(target)

    try {
      // When
      content.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 225, clientY: 40 }))
      content.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 225, clientY: 40 }))

      // Then
      expect(inspector.connectionElement.value).toEqual(other)
    } finally {
      stage.destroy()
    }
  })

  it.each([
    rectangle,
    { id: 'notes', kind: 'text', x: 15, y: 20, width: 144, height: 24, text: 'Notes', fontSize: 16, alignment: 'left' } as const,
  ])('should open the inspector when a $kind is double-clicked', (element) => {
    // Given
    const scene = ref([element])
    const inspector = useBoardConnections({
      active: ref(false), scene, connectElements: vi.fn(), reverseConnection: vi.fn(),
    })
    const { stage, layer } = setupShapes(scene.value, inspector.inspectIfOpen, inspector.openInspector)
    const content = stage.getContent()
    vi.spyOn(stage, 'getIntersection').mockReturnValue(layer.findOne<Konva.Shape>(`#${element.id}`)!)
    const point = { bubbles: true, clientX: 24, clientY: 28 }

    try {
      // When
      content.dispatchEvent(new PointerEvent('pointerdown', point))
      content.dispatchEvent(new PointerEvent('pointerup', point))
      const afterSingleClick = inspector.connectionElement.value
      content.dispatchEvent(new PointerEvent('pointerdown', point))
      content.dispatchEvent(new PointerEvent('pointerup', point))

      // Then
      expect(afterSingleClick).toBeUndefined()
      expect(inspector.connectionElement.value).toEqual(element)
    } finally {
      stage.destroy()
    }
  })

  it('should commit a new shape in board coordinates when placement is completed on a translated layer', () => {
    // Given
    const { stage, layer, shapes, onEdit } = setupShapes()
    layer.position({ x: 10, y: -20 })
    stage.setPointersPositions(new MouseEvent('mousedown', { clientX: 110, clientY: 80 }))
    shapes.prepareShape('rectangle')

    try {
      // When
      stage.fire('pointerdown', { target: stage, evt: new PointerEvent('pointerdown') })

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([{
        id: expect.any(String), kind: 'rectangle', name: 'Rectangle 1', x: 28, y: 52, width: 144, height: 96,
        background: '#ffffff', borderColor: '#000000', cornerRadius: 0,
      }], [], [])
      expect(shapes.isPlacingShape.value).toBe(false)
    } finally {
      stage.destroy()
    }
  })

  it('should update the canvas and saved scene when editing a shape’s appearance', () => {
    // Given
    const saved = { ...rectangle, borderWidth: 4 }
    const { stage, layer, shapes, onEdit } = setupShapes([saved])
    const style = { background: null, borderColor: '#2047d6', cornerRadius: 8 }
    const node = layer.findOne<Konva.Rect>('#rect')!

    try {
      // When
      shapes.setShapeStyle(rectangle.id, style)

      // Then
      expect(node.fill()).toBeUndefined()
      expect(node.stroke()).toBe('#2047d6')
      expect(node.strokeWidth()).toBe(4)
      expect(node.cornerRadius()).toBe(8)
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([{ ...saved, name: 'Rectangle 1', ...style }], [], [])
    } finally {
      stage.destroy()
    }
  })

  it('should restore a shape’s previous appearance when undoing an appearance edit', () => {
    // Given
    const { stage, layer, shapes } = setupShapes([rectangle])
    shapes.setShapeStyle(rectangle.id, { background: '#e0eadb', borderColor: '#2047d6', cornerRadius: 0 })
    const editedBorder = layer.findOne<Konva.Rect>('#rect')?.stroke()

    try {
      // When
      shapes.restoreHistory('undo')

      // Then
      const node = layer.findOne<Konva.Rect>('#rect')!
      expect(editedBorder).toBe('#2047d6')
      expect(node.fill()).toBe('#e0eadb')
      expect(node.cornerRadius()).toBe(0)
      expect(node.stroke()).toBe('#405b47')
      expect(shapes.scene.value[0]).toEqual({ ...rectangle, name: 'Rectangle 1' })
    } finally {
      stage.destroy()
    }
  })

  it('should commit updated bounds and angle when the shape transform ends', () => {
    // Given
    const { stage, layer, onEdit } = setupShapes(Object.freeze([Object.freeze(rectangle)]))
    const node = layer.findOne('#rect')!
    node.position({ x: 22, y: -20 })
    node.scale({ x: 2, y: 0.5 })
    node.rotation(35)

    try {
      // When
      node.fire('transformend')

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([
        { ...rectangle, name: 'Rectangle 1', x: 22, y: -20, width: 288, height: 48, rotation: 35 },
      ], [], [])
      expect(node.scale()).toEqual({ x: 1, y: 1 })
    } finally {
      stage.destroy()
    }
  })

  it.each([true, false])('should resize an imported image with Shift set to %s', (shiftKey) => {
    // Given
    const image: BoardImage = { id: 'photo', kind: 'image', assetId: 'asset-1', x: 20, y: 30, width: 120, height: 60 }
    const { stage, layer, shapes, onEdit } = setupShapes()
    shapes.addImage(image)
    const corner = layer.findOne<Konva.Rect>('.bottom-right')!
    const start = corner.getAbsolutePosition()
    vi.spyOn(stage, 'getIntersection').mockReturnValue(corner)
    const position = { clientX: start.x + 80, clientY: start.y + 10, shiftKey }

    try {
      // When
      stage.getContent().dispatchEvent(new MouseEvent('mousedown', { clientX: start.x, clientY: start.y }))
      window.dispatchEvent(new MouseEvent('mousemove', position))
      window.dispatchEvent(new MouseEvent('mouseup', position))

      // Then
      const resized = shapes.scene.value[0] as BoardImage
      expect(resized).toMatchObject({ kind: 'image', assetId: image.assetId, name: 'Image 1' })
      expect(resized.width).toBeGreaterThan(image.width)
      expect(resized.width / resized.height).toBeCloseTo(shiftKey ? image.width / image.height : 200 / 70)
      expect(onEdit).toHaveBeenCalledTimes(2)
    } finally {
      stage.destroy()
    }
  })

  it('should remove only the selected shape when deletion is requested', () => {
    // Given
    const other = { ...rectangle, id: 'other' }
    const { stage, layer, shapes, onEdit } = setupShapes([rectangle, other])
    stage.fire('pointerdown', { target: layer.findOne('#rect'), evt: new PointerEvent('pointerdown') })

    try {
      // When
      shapes.deleteSelection()

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([{ ...other, name: 'Rectangle 2' }], [], [])
      expect(layer.findOne('#rect')).toBeUndefined()
    } finally {
      stage.destroy()
    }
  })

  it('should select a rendered copy and undo it in one step when a shape is duplicated', () => {
    // Given
    const { stage, layer, shapes, onEdit } = setupShapes([rectangle])
    const original = shapes.scene.value
    stage.fire('pointerdown', { target: layer.findOne('#rect'), evt: new PointerEvent('pointerdown') })

    try {
      // When
      shapes.duplicateSelection()
      const copy = shapes.scene.value[1]!
      const selected = shapes.selectedIds.value
      const rendered = layer.findOne(`#${copy.id}`)
      shapes.restoreHistory('undo')

      // Then
      expect(copy.id).not.toBe(rectangle.id)
      expect(copy).toMatchObject({ name: 'Rectangle 1 copy', x: 39, y: 44 })
      expect(selected).toEqual(new Set([copy.id]))
      expect(rendered).toBeDefined()
      expect(layer.findOne(`#${copy.id}`)).toBeUndefined()
      expect(onEdit).toHaveBeenCalledTimes(2)
      expect(shapes.scene.value).toBe(original)
    } finally {
      stage.destroy()
    }
  })

  it('should move the selected elements in one edit when their shared drag ends', () => {
    // Given
    const circle = { ...rectangle, id: 'circle', kind: 'circle', x: 200, width: 96 } as const
    const other = { ...rectangle, id: 'other', x: 400 }
    const { stage, layer, onEdit } = setupShapes([rectangle, circle, other])
    const first = layer.findOne<Konva.Shape>('#rect')!
    const second = layer.findOne<Konva.Shape>('#circle')!
    stage.fire('pointerdown', { target: first, evt: new PointerEvent('pointerdown') })
    stage.fire('pointerdown', { target: second, evt: new PointerEvent('pointerdown', { shiftKey: true }) })

    try {
      // When
      first.fire('dragstart')
      second.fire('dragstart')
      first.position({ x: rectangle.x + 25, y: rectangle.y - 10 })
      first.fire('dragend')
      second.fire('dragend')

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([
        { ...rectangle, name: 'Rectangle 1', x: rectangle.x + 25, y: rectangle.y - 10 },
        { ...circle, name: 'Circle 1', x: circle.x + 25, y: circle.y - 10 },
        { ...other, name: 'Rectangle 2' },
      ], [], [])
    } finally {
      stage.destroy()
    }
  })

  it('should keep the remaining selected elements when Shift-click removes a member', () => {
    // Given
    const other = { ...rectangle, id: 'other', x: 400 }
    const { stage, layer, shapes, onEdit } = setupShapes([rectangle, other])
    const first = layer.findOne('#rect')!
    const second = layer.findOne('#other')!
    const shifted = { evt: new PointerEvent('pointerdown', { shiftKey: true }) }
    stage.fire('pointerdown', { target: first, evt: new PointerEvent('pointerdown') })
    stage.fire('pointerdown', { target: second, ...shifted })

    try {
      // When
      stage.fire('pointerdown', { target: first, ...shifted })
      shapes.deleteSelection()

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([{ ...rectangle, name: 'Rectangle 1' }], [], [])
    } finally {
      stage.destroy()
    }
  })

  it('should restore the pre-drag position when undo follows a completed drag', () => {
    // Given
    const { stage, layer, shapes, onEdit } = setupShapes([rectangle])
    const node = layer.findOne<Konva.Shape>('#rect')!
    stage.fire('pointerdown', { target: node, evt: new PointerEvent('pointerdown') })
    node.fire('dragstart')
    node.position({ x: 90, y: 120 })
    node.fire('dragmove')
    node.position({ x: 130, y: 150 })
    node.fire('dragend')

    try {
      // When
      shapes.restoreHistory('undo')

      // Then
      expect(onEdit).toHaveBeenCalledTimes(2)
      expect(shapes.scene.value[0]).toMatchObject({ x: rectangle.x, y: rectangle.y })
      expect(layer.findOne<Konva.Shape>('#rect')?.position()).toEqual({ x: rectangle.x, y: rectangle.y })
      expect(shapes.selectedIds.value.has('rect')).toBe(true)
    } finally {
      stage.destroy()
    }
  })

  it('should restore canvas order when undo reverses a layer change', () => {
    // Given
    const other = { ...rectangle, id: 'other' }
    const { stage, layer, shapes } = setupShapes([rectangle, other])
    const node = layer.findOne('#rect')!
    stage.fire('pointerdown', { target: node, evt: new PointerEvent('pointerdown') })
    shapes.changeStacking({ kind: 'front' })

    try {
      // When
      shapes.restoreHistory('undo')

      // Then
      expect(shapes.scene.value.map(element => element.id)).toEqual(['rect', 'other'])
      expect(node.zIndex()).toBe(0)
      expect(layer.findOne('#other')?.zIndex()).toBe(1)
    } finally {
      stage.destroy()
    }
  })

  it('should enable proportional resize and rotation when loose elements become a group', () => {
    // Given
    const other = { ...rectangle, id: 'other', x: 250 }
    const { stage, layer, shapes } = setupShapes([rectangle, other])
    stage.fire('pointerdown', { target: layer.findOne('#rect'), evt: new PointerEvent('pointerdown') })
    stage.fire('pointerdown', { target: layer.findOne('#other'), evt: new PointerEvent('pointerdown', { shiftKey: true }) })
    const handles = layer.findOne<Konva.Transformer>('Transformer')!
    expect(handles.resizeEnabled()).toBe(false)

    try {
      // When
      shapes.groupSelection()

      // Then
      expect(handles.resizeEnabled()).toBe(true)
      expect(handles.rotateEnabled()).toBe(true)
      expect(handles.keepRatio()).toBe(true)
      expect(handles.enabledAnchors()).toEqual(['top-left', 'top-right', 'bottom-left', 'bottom-right'])
    } finally {
      stage.destroy()
    }
  })

  it('should commit all members in one edit when a mixed group is transformed', () => {
    // Given
    const shape = { ...rectangle, groupId: 'pair' }
    const text: BoardText = {
      id: 'label', kind: 'text', x: 260, y: 20, width: 120, height: 25,
      alignment: 'left', fontSize: 20, text: 'Label', groupId: 'pair',
    }
    const { stage, layer, onEdit, shapes } = setupShapes([shape, text])
    const box = layer.findOne<Konva.Shape>('#rect')!
    const label = layer.findOne<Konva.Text>('#label')!
    stage.fire('pointerdown', { target: box, evt: new PointerEvent('pointerdown') })
    const handles = layer.findOne<Konva.Transformer>('Transformer')!
    const before = shapes.scene.value

    try {
      // When
      handles.fire('transformstart')
      for (const [node, position] of [[box, { x: 10, y: 12 }], [label, { x: 10, y: 502 }]] as const) {
        node.position(position)
        node.rotation(90)
        node.scale({ x: 2, y: 2 })
        handles.fire('transform', { target: node })
        node.fire('transform')
      }
      handles.fire('transformend')
      box.fire('transformend')
      label.fire('transformend')

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([
        { ...before[0], x: 10, y: 12, width: 288, height: 192, rotation: 90 },
        { ...before[1], x: 10, y: 502, width: 240, height: 50, fontSize: 40, rotation: 90 },
      ], [{ id: 'pair', name: 'Group 1' }], [])
    } finally {
      stage.destroy()
    }
  })

  it('should include intersected elements when a selection box is dragged across a zoomed board', () => {
    // Given
    const other = { ...rectangle, id: 'other', x: 150 }
    const outside = { ...rectangle, id: 'outside', x: 380 }
    const { stage, layer, shapes, onEdit } = setupShapes([rectangle, other, outside])
    stubPointerCapture(stage.getContent())
    layer.position({ x: 20, y: -10 })
    layer.scale({ x: 2, y: 2 })
    const start = new PointerEvent('pointerdown', { clientX: 440, clientY: 210, pointerId: 1 })
    const end = new PointerEvent('pointerup', { clientX: 115, clientY: 55, pointerId: 1 })

    try {
      // When
      stage.setPointersPositions(start)
      stage.fire('pointerdown', { target: stage, evt: start })
      stage.setPointersPositions(end)
      stage.fire('pointerup', { target: stage, evt: end })
      shapes.deleteSelection()

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([{ ...outside, name: 'Rectangle 3' }], [], [])
    } finally {
      stage.destroy()
    }
  })

  it('should dissolve a two-member group when one member is removed', () => {
    // Given
    const other = { ...rectangle, id: 'other', x: 300 }
    const { stage, shapes, onEdit } = setupShapes([
      { ...rectangle, groupId: 'pair' }, { ...other, groupId: 'pair' },
    ])

    try {
      // When
      shapes.removeGroupMember(rectangle.id)

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([
        { ...rectangle, name: 'Rectangle 1' }, { ...other, name: 'Rectangle 2' },
      ], [], [])
    } finally {
      stage.destroy()
    }
  })

  it('should cancel pending placement when another tool blocks shape editing', () => {
    // Given
    const { stage, shapes, editingBlocked, onEdit } = setupShapes()
    shapes.prepareShape('circle')

    try {
      // When
      editingBlocked.value = true

      // Then
      expect(shapes.isPlacingShape.value).toBe(false)
      expect(onEdit).not.toHaveBeenCalled()
    } finally {
      stage.destroy()
    }
  })

  it('should keep text selected and update its recorded format when the size or alignment changes', () => {
    // Given
    const heading: BoardText = {
      id: 'heading', kind: 'text', x: 30, y: 60, width: 200, height: 45,
      text: 'Architecture', fontSize: 36, alignment: 'left',
    }
    const { stage, layer, shapes, onEdit } = setupShapes([{ ...heading, showName: false }])
    const node = layer.findOne<Konva.Text>('#heading')!
    stage.fire('pointerdown', { target: node, evt: new PointerEvent('pointerdown') })

    try {
      // When
      shapes.saveText({ ...heading, fontSize: 28, alignment: 'center' })

      // Then
      const updated = { ...heading, name: 'Text 1', showName: false, fontSize: 28, height: 35, alignment: 'center' }
      expect(shapes.selectedText.value).toEqual(updated)
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([updated], [], [])
      expect(node.align()).toBe('center')
    } finally {
      stage.destroy()
    }
  })

  it('should wrap lines at the original font size when a text resize is in progress', () => {
    // Given
    const heading: BoardText = {
      id: 'label', kind: 'text', x: 30, y: 60, width: 240, height: 25,
      text: 'Design the system', fontSize: 20, alignment: 'left',
    }
    const { stage, layer, onEdit } = setupShapes([heading])
    const node = layer.findOne<Konva.Text>('#label')!
    node.scaleX(0.25)

    try {
      // When
      node.fire('transform')

      // Then
      expect(node.scale()).toEqual({ x: 1, y: 1 })
      expect(node.fontSize()).toBe(20)
      expect(node.width()).toBe(60)
      expect(node.height()).toBeGreaterThan(heading.height)
      expect(onEdit).not.toHaveBeenCalled()
    } finally {
      stage.destroy()
    }
  })

})

describe('Ordered connections', () => {
  it('should delete only the connector when the arrow shaft is selected', () => {
    // Given
    const { shapes, stage, layer } = setupShapes([rectangle, { ...rectangle, id: 'target', x: 240 }])
    shapes.setConnectorStyle(readConnectorStyle(undefined, true))
    shapes.connectElements('rect', 'target')
    const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!

    try {
      // When
      stage.fire('pointerdown', { target: arrow, evt: new PointerEvent('pointerdown') })
      shapes.deleteSelection()

      // Then
      expect(shapes.relationships.value).toEqual([])
      expect(shapes.scene.value.map(element => element.id)).toEqual(['rect', 'target'])
    } finally {
      shapes.disposeConnectors()
      stage.destroy()
    }
  })

  it('should attach each arrow to the selected sides when connecting in both directions', () => {
    // Given
    const { shapes, stage, layer } = setupShapes([rectangle, { ...rectangle, id: 'target', x: 240 }])
    const connections = useConnectorDraft(ref(true), shapes.scene, shapes.connectBatch, shapes.previewConnections)

    try {
      // When
      connections.pick('rect', 'right')
      connections.pick('target', 'top')
      connections.chooseDestinations()
      connections.pick('target', 'bottom')
      connections.chooseSource(1)
      connections.relation.value = 'calls'
      connections.pick('rect', 'left')
      const before = shapes.relationships.value
      connections.confirm()

      // Then
      expect(before).toEqual([])
      expect(connections.error.value).toBe('')
      expect(shapes.relationships.value).toMatchObject([
        { fromElementId: 'rect', toElementId: 'target', fromSide: 'right', toSide: 'bottom' },
        { fromElementId: 'target', toElementId: 'rect', fromSide: 'top', toSide: 'left', kind: 'calls' },
      ])
      expect(shapes.relationships.value[0]?.connectorId).toBeTruthy()
      expect(shapes.relationships.value[0]?.connectorId).toBe(shapes.relationships.value[1]?.connectorId)
      const points = layer.find<Konva.Arrow>('.ordered-connector').map(arrow => arrow.points())
      expect(points).toHaveLength(2)
      const [there, back] = points
      expect(there!.slice(0, 2)).toEqual([159, 68])
      expect(there!.slice(-2)).toEqual([312, 116])
      expect(back!.slice(0, 2)).toEqual([312, 20])
      expect(back!.slice(-2)).toEqual([15, 68])
    } finally {
      stage.destroy()
    }
  })

  it('should swap the attachment sides when a connection is reversed', () => {
    // Given
    const { shapes, stage } = setupShapes([rectangle, { ...rectangle, id: 'target', x: 240 }])
    shapes.connectElements('rect', 'target', { fromSide: 'right', toSide: 'bottom' })
    const connection = shapes.relationships.value[0]!

    try {
      // When
      shapes.reverseConnection(connection.id)

      // Then
      expect(shapes.relationships.value).toEqual([
        { ...connection, fromElementId: 'target', toElementId: 'rect', fromSide: 'bottom', toSide: 'right' },
      ])
    } finally {
      stage.destroy()
    }
  })

  it('should keep different relation types at the same ports on separately selectable paths', () => {
    // Given
    const { shapes, stage, layer } = setupShapes([rectangle, { ...rectangle, id: 'target', x: 290 }])
    const connections = useConnectorDraft(ref(true), shapes.scene, shapes.connectBatch, shapes.previewConnections)

    try {
      // When
      connections.pick('rect', 'right')
      connections.chooseDestinations()
      connections.relation.value = 'reads'
      connections.pick('target', 'left')
      connections.relation.value = 'writes'
      connections.pick('target', 'left')
      connections.confirm()
      const edges = shapes.relationships.value
      const [reads, writes] = layer.find<Konva.Arrow>('.ordered-connector')
      stage.fire('pointerdown', { target: writes, evt: new PointerEvent('pointerdown') })
      shapes.deleteSelection()

      // Then
      expect(connections.error.value).toBe('')
      expect(edges.map(edge => edge.kind)).toEqual(['reads', 'writes'])
      expect(reads!.points()).not.toEqual(writes!.points())
      expect(reads!.points().slice(0, 2)).toEqual(writes!.points().slice(0, 2))
      expect(reads!.points().slice(-2)).toEqual(writes!.points().slice(-2))
      expect(shapes.relationships.value).toEqual([edges[0]])
    } finally {
      shapes.disposeConnectors()
      stage.destroy()
    }
  })

  it('should restore incident links when an endpoint deletion is undone', () => {
    // Given
    const { shapes, stage, layer } = setupShapes([rectangle, { ...rectangle, id: 'target', x: 240 }])
    shapes.connectElements('rect', 'target')
    const original = shapes.relationships.value
    stage.fire('pointerdown', { target: layer.findOne('#rect'), evt: new PointerEvent('pointerdown') })

    try {
      // When
      shapes.deleteSelection()
      const remaining = shapes.relationships.value
      shapes.restoreHistory('undo')

      // Then
      expect(remaining).toEqual([])
      expect(shapes.relationships.value).toEqual(original)
      expect(layer.find('.ordered-connector')).toHaveLength(1)
    } finally {
      stage.destroy()
    }
  })

  it('should remap a relationship when both of its endpoints are duplicated', () => {
    // Given
    const { shapes, stage, layer } = setupShapes([
      { ...rectangle, groupId: 'pair' },
      { ...rectangle, id: 'target', groupId: 'pair', x: 240 },
      { ...rectangle, id: 'external', x: 440 },
    ])
    shapes.connectElements('rect', 'target')
    shapes.connectElements('target', 'external')
    stage.fire('pointerdown', { target: layer.findOne('#rect'), evt: new PointerEvent('pointerdown') })

    try {
      // When
      shapes.duplicateSelection()

      // Then
      const [, , , from, to] = shapes.scene.value
      expect(shapes.relationships.value).toHaveLength(3)
      expect(shapes.relationships.value[2]).toMatchObject({ fromElementId: from!.id, toElementId: to!.id })
      expect(shapes.relationships.value[2]?.id).not.toBe(shapes.relationships.value[0]?.id)
    } finally {
      stage.destroy()
    }
  })
})

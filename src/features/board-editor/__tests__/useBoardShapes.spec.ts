import Konva from 'konva'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBoardShapes } from '../useBoardShapes'
import type { BoardScene, BoardShape } from '../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../tests/fixtures/konvaDrawing'

const rectangle: BoardShape = { id: 'rect', kind: 'rectangle', x: 15, y: 20, width: 144, height: 96 }

afterEach(() => vi.restoreAllMocks())

function setupShapes(scene: BoardScene = []) {
  stubKonvaDrawing()
  const stage = new Konva.Stage({ container: document.createElement('div'), width: 500, height: 400 })
  const editingBlocked = ref(false)
  const onEdit = vi.fn()
  const shapes = useBoardShapes(scene, editingBlocked, onEdit)
  const layer = shapes.attachShapes(stage)
  return { stage, layer, shapes, onEdit, editingBlocked }
}

describe('Board shape state', () => {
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
        id: expect.any(String), kind: 'rectangle', x: 28, y: 52, width: 144, height: 96,
      }])
      expect(shapes.isPlacingShape.value).toBe(false)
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
        { ...rectangle, x: 22, y: -20, width: 288, height: 48, rotation: 35 },
      ])
      expect(node.scale()).toEqual({ x: 1, y: 1 })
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
      shapes.deleteSelectedShape()

      // Then
      expect(onEdit).toHaveBeenCalledExactlyOnceWith([other])
      expect(layer.findOne('#rect')).toBeUndefined()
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
})

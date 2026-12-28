import Konva from 'konva'
import { expect, it, vi } from 'vitest'
import type { BoardShape } from '../../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { createElementLabels } from '../elementLabels'
import { createShapeNode } from '../shapeRenderer'

it('should draw the name above the current top-left corner when a zoomed element moves and resizes', () => {
  // Given
  stubKonvaDrawing()
  const element: BoardShape = { id: 'database', name: 'Database', kind: 'circle', x: 0, y: 0, width: 40, height: 40 }
  const layer = new Konva.Layer({ x: 100, y: 200, scaleX: 2, scaleY: 2 })
  const node = createShapeNode(element) as Konva.Circle
  const labels = createElementLabels(layer, new Map([[element.id, node]]), () => [element], {
    text: '#52525b', frame: '#244bff', outline: '#ffffff',
  })
  const context = { save: vi.fn(), restore: vi.fn(), setAttr: vi.fn(), strokeText: vi.fn(), fillText: vi.fn() }
  layer.add(node, labels)

  try {
    // When
    node.position({ x: 70, y: 110 })
    node.radius(25)
    labels.sceneFunc()(context as unknown as Konva.Context, labels)

    // Then
    expect(context.fillText).toHaveBeenCalledExactlyOnceWith('Database', 45, 82)
    expect(context.setAttr).toHaveBeenCalledWith('font', '7px sans-serif')
    expect(labels.listening()).toBe(false)
  } finally {
    layer.destroy()
    vi.restoreAllMocks()
  }
})

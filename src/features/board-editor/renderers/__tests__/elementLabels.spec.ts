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
  } finally {
    layer.destroy()
    vi.restoreAllMocks()
  }
})

it('should target the element when hitting its name above a zoomed shape', () => {
  // Given
  stubKonvaDrawing()
  const element: BoardShape = { id: 'database', name: 'Database', kind: 'rectangle', x: 45, y: 85, width: 40, height: 40 }
  const layer = new Konva.Layer({ x: 100, y: 200, scaleX: 2, scaleY: 2 })
  const node = createShapeNode(element)
  const labels = createElementLabels(layer, new Map([[element.id, node]]), () => [element], {
    text: '#52525b', frame: '#244bff', outline: '#ffffff',
  })
  const context = {
    save: vi.fn(), restore: vi.fn(), setAttr: vi.fn(), fillRect: vi.fn(), measureText: vi.fn(() => ({ width: 30 })),
  }
  layer.add(node, labels)

  try {
    // When
    labels.hitFunc()(context as unknown as Konva.Context, labels)

    // Then
    expect(labels.listening()).toBe(true)
    expect(context.measureText).toHaveBeenCalledExactlyOnceWith('Database')
    expect(context.setAttr).toHaveBeenCalledWith('fillStyle', node.colorKey)
    expect(context.fillRect).toHaveBeenCalledExactlyOnceWith(44.25, 74.25, 31.5, 10.5)
  } finally {
    layer.destroy()
    vi.restoreAllMocks()
  }
})

it('should omit the name from drawing and pointer hits when its visibility is disabled', () => {
  // Given
  stubKonvaDrawing()
  const element: BoardShape = {
    id: 'database', name: 'Database', showName: false, kind: 'rectangle', x: 45, y: 85, width: 40, height: 40,
  }
  const layer = new Konva.Layer()
  const node = createShapeNode(element)
  const labels = createElementLabels(layer, new Map([[element.id, node]]), () => [element], {
    text: '#52525b', frame: '#244bff', outline: '#ffffff',
  })
  const context = {
    save: vi.fn(), restore: vi.fn(), setAttr: vi.fn(),
    strokeText: vi.fn(), fillText: vi.fn(), fillRect: vi.fn(), measureText: vi.fn(() => ({ width: 30 })),
  }
  layer.add(node, labels)

  try {
    // When
    labels.sceneFunc()(context as unknown as Konva.Context, labels)
    labels.hitFunc()(context as unknown as Konva.Context, labels)

    // Then
    expect(context.strokeText).not.toHaveBeenCalled()
    expect(context.fillText).not.toHaveBeenCalled()
    expect(context.fillRect).not.toHaveBeenCalled()
  } finally {
    layer.destroy()
    vi.restoreAllMocks()
  }
})

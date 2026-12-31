import Konva from 'konva'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyShapeBounds, applyStroke, bakeGroupedText, createShapeNode, createStrokeNode, createTextNode, readShapeBounds, readStroke } from '../shapeRenderer'
import type { BoardShape, BoardStroke, BoardText } from '../../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'

beforeEach(stubKonvaDrawing)
afterEach(() => vi.restoreAllMocks())

const stroke: BoardStroke = {
  id: 'pencil', kind: 'stroke', x: 10, y: -12, color: '#2047d6', strokeWidth: 4, rotation: 30,
  points: [{ x: 0, y: 0 }, { x: -8, y: 12 }],
}

describe('Shape rendering', () => {
  it.each([
    { background: '#ffffff', borderWidth: 2, expectedFill: '#ffffff' },
    { background: '#2a3050', borderColor: '#efb92f', borderWidth: 5.5, cornerRadius: 16, expectedFill: '#2a3050' },
    { background: null, borderWidth: 4, expectedFill: undefined },
    { background: undefined, borderWidth: undefined, expectedFill: '#e0eadb' },
  ])('should render the saved appearance when background is $background', ({ background, borderColor, borderWidth, cornerRadius, expectedFill }) => {
    // Given
    const shape: BoardShape = {
      id: 'rect', kind: 'rectangle', x: 0, y: 0, width: 100, height: 65, background, borderColor, borderWidth, cornerRadius,
    }

    // When
    const node = createShapeNode(shape) as Konva.Rect

    // Then
    expect(node.fill()).toBe(expectedFill)
    expect(node.stroke()).toBe(borderColor ?? '#405b47')
    expect(node.strokeWidth()).toBe(borderWidth ?? 2)
    expect(node.cornerRadius()).toBe(cornerRadius ?? 0)
  })

  it('should round all four diamond corners when a radius is saved', () => {
    // Given
    const node = createShapeNode({ id: 'diamond', kind: 'diamond', x: 0, y: 0, width: 100, height: 60, cornerRadius: 8 })
    const context = {
      beginPath: vi.fn(), moveTo: vi.fn(), arcTo: vi.fn(), closePath: vi.fn(), fillStrokeShape: vi.fn(),
    }

    // When
    node.sceneFunc()(context as unknown as Konva.Context, node)

    // Then
    expect(context.arcTo.mock.calls).toEqual([
      [50, 0, 100, 30, 8],
      [100, 30, 50, 60, 8],
      [50, 60, 0, 30, 8],
      [0, 30, 50, 0, 8],
    ])
    expect(context.closePath).toHaveBeenCalledOnce()
  })

  it('should restore rectangle geometry and angle when rendering saved bounds', () => {
    // Given
    const shape: BoardShape = { id: 'rect', kind: 'rectangle', x: 12, y: -8, width: 100, height: 65, rotation: 45 }

    // When
    const node = createShapeNode(shape)

    // Then
    expect(node).toBeInstanceOf(Konva.Rect)
    expect(node.id()).toBe('rect')
    expect(node.rotation()).toBe(45)
    expect(readShapeBounds(node)).toEqual({ x: 12, y: -8, width: 100, height: 65 })
  })

  it('should preserve a circle and its center when its scaled dimensions are baked into the node', () => {
    // Given
    const node = new Konva.Circle({ x: 60, y: 30, radius: 10, scaleX: 2, scaleY: 2 })

    // When
    const bounds = readShapeBounds(node)
    applyShapeBounds(node, bounds)

    // Then
    expect(bounds).toEqual({ x: 40, y: 10, width: 40, height: 40 })
    expect(node.position()).toEqual({ x: 60, y: 30 })
    expect(node.radius()).toBe(20)
    expect(node.scale()).toEqual({ x: 1, y: 1 })
  })

  it('should preserve the drawn angle and scale the points and thickness when baking a stroke transform', () => {
    // Given
    const node = createStrokeNode(stroke)
    node.position({ x: 22, y: 18 })
    node.scale({ x: 1.5, y: 1.5 })
    node.rotation(60)

    // When
    const updated = readStroke(node, stroke)
    applyStroke(node, updated)

    // Then
    expect(updated).toEqual({
      ...stroke, x: 22, y: 18, rotation: 60, strokeWidth: 6,
      points: [{ x: 0, y: 0 }, { x: -12, y: 18 }],
    })
    expect((node as Konva.Line).points()).toEqual([0, 0, -12, 18])
    expect(node.scale()).toEqual({ x: 1, y: 1 })
  })

  it('should render a single-point stroke as a colored dot when loading the scene', () => {
    // Given
    const dot: BoardStroke = { ...stroke, rotation: 90, points: [{ x: 2, y: 5 }] }

    // When
    const node = createStrokeNode(dot) as Konva.Circle

    // Then
    expect(node).toBeInstanceOf(Konva.Circle)
    expect(node.x()).toBeCloseTo(5)
    expect(node.y()).toBeCloseTo(-10)
    expect(node.radius()).toBe(2)
    expect(node.fill()).toBe(stroke.color)
  })

  it('should scale text size and its wrap width together when baking a group resize', () => {
    // Given
    const text: BoardText = {
      id: 'label', kind: 'text', x: 10, y: 20, width: 120, height: 25,
      alignment: 'center', fontSize: 20, text: 'Board label',
    }
    const node = createTextNode(text)
    node.position({ x: 30, y: 40 })
    node.scale({ x: 1.5, y: 1.5 })
    node.rotation(40)

    // When
    const resized = bakeGroupedText(node, text)

    // Then
    expect(resized).toEqual({ ...text, x: 30, y: 40, width: 180, height: 37.5, fontSize: 30, rotation: 40 })
    expect(node.scale()).toEqual({ x: 1, y: 1 })
  })
})


it('should preserve the ellipse center when width and height are resized independently', () => {
  // Given
  const node = new Konva.Ellipse({ x: 80, y: 60, radiusX: 20, radiusY: 10, scaleX: 2, scaleY: 1.5 })

  // When
  const bounds = readShapeBounds(node)
  applyShapeBounds(node, bounds)

  // Then
  expect(bounds).toEqual({ x: 40, y: 45, width: 80, height: 30 })
  expect(node.position()).toEqual({ x: 80, y: 60 })
  expect(node.radius()).toEqual({ x: 40, y: 15 })
})

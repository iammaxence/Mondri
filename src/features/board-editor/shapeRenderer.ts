import Konva from 'konva'
import type { BoardStroke } from '../../shared/boardScene'
import type { BoardShape, ShapeBounds, ShapeKind } from './shapes'

const shapeNodes = {
  rectangle: Konva.Rect,
  circle: Konva.Circle,
} satisfies Record<ShapeKind, unknown>

export function createShapeNode(shape: BoardShape): Konva.Shape {
  const style = {
    id: shape.id,
    rotation: shape.rotation ?? 0,
    fill: '#e0eadb',
    stroke: '#405b47',
    strokeWidth: 2,
    strokeScaleEnabled: false,
  }
  const Node = shapeNodes[shape.kind]
  const node = new Node(style)
  applyShapeBounds(node, shape)
  return node
}

export function readShapeBounds(node: Konva.Shape): ShapeBounds {
  const width = node.width() * node.scaleX()
  const height = node instanceof Konva.Circle ? width : node.height() * node.scaleY()

  return node instanceof Konva.Circle
    ? { x: node.x() - width / 2, y: node.y() - height / 2, width, height }
    : { x: node.x(), y: node.y(), width, height }
}

export function applyShapeBounds(node: Konva.Shape, bounds: ShapeBounds): void {
  node.scale({ x: 1, y: 1 })

  if (node instanceof Konva.Circle) {
    node.position({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 })
    node.radius(bounds.width / 2)
  } else {
    node.position({ x: bounds.x, y: bounds.y })
    node.size({ width: bounds.width, height: bounds.height })
  }
}

export function createStrokeNode(stroke: BoardStroke): Konva.Shape {
  const node = stroke.points.length === 1 ? new Konva.Circle() : new Konva.Line()
  node.id(stroke.id)
  applyStroke(node, stroke)
  return node
}

export function applyStroke(node: Konva.Shape, stroke: BoardStroke) {
  const { x, y, color, points, strokeWidth } = stroke
  node.scale({ x: 1, y: 1 })
  node.rotation(stroke.rotation ?? 0)
  if (node instanceof Konva.Circle) {
    const point = points[0]!
    const angle = (stroke.rotation ?? 0) * Math.PI / 180
    node.position({
      x: x + point.x * Math.cos(angle) - point.y * Math.sin(angle),
      y: y + point.x * Math.sin(angle) + point.y * Math.cos(angle),
    })
    node.radius(strokeWidth / 2)
    node.fill(color)
  } else if (node instanceof Konva.Line) {
    node.position({ x, y })
    node.points(points.flatMap(point => [point.x, point.y]))
    node.stroke(color)
    node.strokeWidth(strokeWidth)
    node.lineCap('round')
    node.lineJoin('round')
    node.hitStrokeWidth(Math.max(12, strokeWidth))
  }
}

export function readStroke(node: Konva.Shape, stroke: BoardStroke): BoardStroke {
  const { x, y } = node.position()
  const { x: scaleX, y: scaleY } = node.scale()
  const strokeWidth = stroke.strokeWidth * scaleX

  return {
    ...stroke, x, y, strokeWidth, rotation: node.rotation() || undefined,
    points: node instanceof Konva.Circle
      ? [{ x: 0, y: 0 }]
      : stroke.points.map(point => ({ x: point.x * scaleX, y: point.y * scaleY })),
  }
}

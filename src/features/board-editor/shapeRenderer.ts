import Konva from 'konva'
import type { BoardShape, ShapeBounds, ShapeKind } from './shapes'

const shapeNodes = {
  rectangle: Konva.Rect,
  circle: Konva.Circle,
} satisfies Record<ShapeKind, unknown>

export function createShapeNode(shape: BoardShape): Konva.Shape {
  const style = {
    id: shape.id,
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

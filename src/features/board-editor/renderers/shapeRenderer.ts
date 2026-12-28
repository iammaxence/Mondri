import Konva from 'konva'
import { minimumTextWidth, textFontFamily, textLineHeight } from '../domain/boardText'
import type { BoardFrame, BoardStroke, BoardText, ShapeStyle } from '../../../shared/boardScene'
import { diamondVertices, readShapeStyle } from '../domain/shapes'
import { defaultFrameBackground } from '../domain/boardFrames'
import type { BoardShape, ShapeBounds, ShapeKind } from '../domain/shapes'

const shapeNodes = {
  rectangle: Konva.Rect,
  circle: Konva.Circle,
  ellipse: Konva.Ellipse,
  diamond: Konva.Shape,
} satisfies Record<ShapeKind, unknown>

export function createShapeNode(shape: BoardShape): Konva.Shape {
  const style = {
    id: shape.id,
    rotation: shape.rotation ?? 0,
    stroke: '#405b47',
    strokeWidth: shape.borderWidth ?? 2,
    strokeScaleEnabled: false,
  }
  const Node = shapeNodes[shape.kind]
  const node = new Node(style)
  applyShapeStyle(node, readShapeStyle(shape))
  if (shape.kind === 'diamond') {
    node.sceneFunc(drawDiamond)
  }
  applyShapeBounds(node, shape)
  return node
}

export function applyShapeStyle(node: Konva.Shape, style: ShapeStyle) {
  node.setAttrs({ fill: style.background ?? undefined, cornerRadius: style.cornerRadius })
}

export function createFrameNode(frame: BoardFrame, color: string) {
  const node = new Konva.Rect({
    id: frame.id, x: frame.x, y: frame.y, width: frame.width, height: frame.height,
    frameName: frame.name, stroke: color, strokeWidth: 1.5, strokeScaleEnabled: false, hitStrokeWidth: 10,
    fill: frame.background === null ? undefined : frame.background ?? defaultFrameBackground,
  })
  node.sceneFunc((context, shape) => {
    const zoom = shape.getLayer()?.scaleX() ?? 1
    context.beginPath()
    context.rect(0, 0, shape.width(), shape.height())
    context.fillStrokeShape(shape)
    context.save()
    context.setAttr('fillStyle', color)
    context.setAttr('font', `${12 / zoom}px sans-serif`)
    context.setAttr('textBaseline', 'alphabetic')
    context.fillText(shape.getAttr('frameName'), 0, -6 / zoom, shape.width())
    context.restore()
  })
  node.hitFunc((context, shape) => {
    const zoom = shape.getLayer()?.scaleX() ?? 1
    context.beginPath()
    context.rect(0, 0, shape.width(), shape.height())
    context.moveTo(0, -10 / zoom)
    context.lineTo(shape.width(), -10 / zoom)
    context.strokeShape(shape)
  })
  return node
}

function drawDiamond(context: Konva.Context, node: Konva.Shape) {
  const width = node.width()
  const height = node.height()
  const [top, right, bottom, left] = diamondVertices(width, height)
  const diagonal = Math.hypot(width, height)
  const cornerRadius: number = node.getAttr('cornerRadius')
  const radius = Math.min(cornerRadius, (width / diagonal) * height / 2)

  context.beginPath()
  if (radius > 0) {
    // Start at the tangent on the edge from the left corner to the top corner.
    const tangent = 2 * (radius / height) * (width / diagonal)
    context.moveTo(left.x + (top.x - left.x) * tangent, left.y + (top.y - left.y) * tangent)
    context.arcTo(top.x, top.y, right.x, right.y, radius)
    context.arcTo(right.x, right.y, bottom.x, bottom.y, radius)
    context.arcTo(bottom.x, bottom.y, left.x, left.y, radius)
    context.arcTo(left.x, left.y, top.x, top.y, radius)
  } else {
    context.moveTo(top.x, top.y)
    context.lineTo(right.x, right.y)
    context.lineTo(bottom.x, bottom.y)
    context.lineTo(left.x, left.y)
  }
  context.closePath()
  context.fillStrokeShape(node)
}

export function readShapeBounds(node: Konva.Shape): ShapeBounds {
  const width = node.width() * node.scaleX()
  const height = node instanceof Konva.Circle ? width : node.height() * node.scaleY()

  return node instanceof Konva.Circle || node instanceof Konva.Ellipse
    ? { x: node.x() - width / 2, y: node.y() - height / 2, width, height }
    : { x: node.x(), y: node.y(), width, height }
}

export function applyShapeBounds(node: Konva.Shape, bounds: ShapeBounds): void {
  node.scale({ x: 1, y: 1 })

  const centered = node instanceof Konva.Circle || node instanceof Konva.Ellipse
  node.position(centered
    ? { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    : { x: bounds.x, y: bounds.y })
  if (node instanceof Konva.Circle) {
    node.radius(bounds.width / 2)
  } else {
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

export function createTextNode(label: BoardText): Konva.Text {
  const node = new Konva.Text({
    id: label.id,
    fontFamily: textFontFamily,
    lineHeight: textLineHeight,
    wrap: 'word',
    fill: '#18181b',
  })
  applyTextNode(node, label)
  return node
}

export function applyTextNode(node: Konva.Text, label: BoardText) {
  node.setAttrs({
    x: label.x,
    y: label.y,
    width: label.width,
    rotation: label.rotation ?? 0,
    text: label.text,
    fontSize: label.fontSize,
    align: label.alignment,
    scaleX: 1,
    scaleY: 1,
  })
}

export function reflowTextNode(node: Konva.Text) {
  const scale = node.scale()
  if (scale.x === 1 && scale.y === 1) {
    return
  }

  const width = Math.max(minimumTextWidth, node.fontSize(), node.width() * scale.x)
  node.setAttrs({ width, scaleX: 1, scaleY: 1 })
}

export function readTextPlacement(node: Konva.Text, label: BoardText): BoardText {
  reflowTextNode(node)
  return {
    ...label,
    x: node.x(),
    y: node.y(),
    width: node.width(),
    height: node.height(),
    rotation: node.rotation() || undefined,
  }
}

export function bakeGroupedText(node: Konva.Text, label: BoardText): BoardText {
  const scale = Math.abs(node.scaleX() - 1) < 1e-10 ? 1 : node.scaleX()
  const updated = {
    ...label,
    x: node.x(),
    y: node.y(),
    width: label.width * scale,
    fontSize: label.fontSize * scale,
    rotation: node.rotation() || undefined,
  }
  applyTextNode(node, updated)
  return { ...updated, height: node.height() }
}

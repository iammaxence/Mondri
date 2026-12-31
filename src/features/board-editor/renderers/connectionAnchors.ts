import type Konva from 'konva'
import type { ConnectionSide } from '../../../shared/boardScene'
import { connectionDirections } from '../domain/boardRelationships'
import type { ConnectionAnchor } from '../domain/boardRelationships'

export function readConnectionAnchor(node: Konva.Shape, layer: Konva.Layer, side: ConnectionSide): ConnectionAnchor {
  const { x, y, width, height } = node.getSelfRect()
  const local = connectionDirections[side]
  const transform = node.getAbsoluteTransform(layer)
  const center = transform.point({ x: x + width / 2, y: y + height / 2 })
  const point = transform.point({ x: x + width * (1 + local.x) / 2, y: y + height * (1 + local.y) / 2 })
  const directionPoint = transform.point({ x: x + width / 2 + local.x, y: y + height / 2 + local.y })
  const dx = directionPoint.x - center.x
  const dy = directionPoint.y - center.y
  const length = Math.hypot(dx, dy)
  return { point, direction: { x: dx / length, y: dy / length } }
}

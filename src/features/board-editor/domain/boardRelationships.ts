import type { BoardRelationship, ConnectionSide, Point, RelationshipKind, ShapeBounds } from '../../../shared/boardScene'

export const connectionSides = ['top', 'right', 'bottom', 'left'] as const satisfies readonly ConnectionSide[]

export const connectionDirections: Readonly<Record<ConnectionSide, Point>> = {
  top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 },
}

export type ConnectionAnchor = Readonly<{ point: Point; direction: Point }>

function outwardLead({ point, direction }: ConnectionAnchor, bounds: ShapeBounds, gap: number): Point {
  const horizontal = direction.x === 0 ? Infinity
    : ((direction.x > 0 ? bounds.x + bounds.width : bounds.x) - point.x) / direction.x
  const vertical = direction.y === 0 ? Infinity
    : ((direction.y > 0 ? bounds.y + bounds.height : bounds.y) - point.y) / direction.y
  const length = Math.max(0, Math.min(horizontal, vertical)) + gap
  return { x: point.x + length * direction.x, y: point.y + length * direction.y }
}

function axisInterval(start: number, end: number, min: number, max: number): [number, number] {
  if (start === end) {
    return start > min && start < max ? [-Infinity, Infinity] : [Infinity, -Infinity]
  }
  const a = (min - start) / (end - start)
  const b = (max - start) / (end - start)
  return [Math.min(a, b), Math.max(a, b)]
}

function crossesBounds(start: Point, end: Point, bounds: ShapeBounds) {
  const [left, right] = axisInterval(start.x, end.x, bounds.x, bounds.x + bounds.width)
  const [top, bottom] = axisInterval(start.y, end.y, bounds.y, bounds.y + bounds.height)
  return Math.max(0, left, top) < Math.min(1, right, bottom)
}

export function anchoredConnectorPoints(
  from: ConnectionAnchor, to: ConnectionAnchor, fromBounds: ShapeBounds, toBounds: ShapeBounds, gap: number, offset = 0,
): number[] {
  const start = outwardLead(from, fromBounds, gap)
  const end = outwardLead(to, toBounds, gap)
  const left = Math.min(fromBounds.x, toBounds.x) - gap
  const top = Math.min(fromBounds.y, toBounds.y) - gap
  const right = Math.max(fromBounds.x + fromBounds.width, toBounds.x + toBounds.width) + gap
  const bottom = Math.max(fromBounds.y + fromBounds.height, toBounds.y + toBounds.height) + gap
  const lanes = [
    [],
    [{ x: start.x, y: end.y }],
    [{ x: end.x, y: start.y }],
    ...[left, right].map(x => [{ x, y: start.y }, { x, y: end.y }]),
    ...[top, bottom].map(y => [{ x: start.x, y }, { x: end.x, y }]),
  ]
  let shortest: Point[] = [start, end]
  let distance = Infinity
  for (const bends of lanes) {
    const path = [start, ...bends, end]
    let length = 0
    for (let index = 1; index < path.length; index++) {
      const previous = path[index - 1]!
      const point = path[index]!
      if (crossesBounds(previous, point, fromBounds) || crossesBounds(previous, point, toBounds)) {
        length = Infinity
        break
      }
      length += Math.hypot(point.x - previous.x, point.y - previous.y)
    }
    if (length < distance) {
      shortest = path
      distance = length
    }
  }
  if (offset) {
    let longest = 0
    let bendIndex = 0
    let bend: Point | undefined
    for (let index = 1; index < shortest.length; index++) {
      const a = shortest[index - 1]!
      const b = shortest[index]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const length = Math.hypot(dx, dy)
      if (length <= longest) {
        continue
      }
      const point = { x: (a.x + b.x) / 2 - dy / length * offset, y: (a.y + b.y) / 2 + dx / length * offset }
      if ([fromBounds, toBounds].every(bounds => !crossesBounds(a, point, bounds) && !crossesBounds(point, b, bounds))) {
        longest = length
        bendIndex = index
        bend = point
      }
    }
    if (bend) {
      shortest.splice(bendIndex, 0, bend)
    }
  }
  return [from.point, ...shortest, to.point].flatMap(({ x, y }) => [x, y])
}

export function relationshipError(
  relationships: readonly BoardRelationship[],
  from: string,
  to: string,
  kind: RelationshipKind,
  editingId?: string,
): string | undefined {
  if (from === to) {
    return 'Choose a different element.'
  }
  if (relationships.some(edge => edge.id !== editingId && edge.fromElementId === from && edge.toElementId === to && edge.kind === kind)) {
    return 'These elements already have this connection.'
  }
}

export function connectorPoints(
  from: ShapeBounds, to: ShapeBounds, gap: number, pairedDetour?: 'above' | 'below',
): number[] {
  const x = from.x + from.width / 2
  const y = from.y + from.height / 2
  const tx = to.x + to.width / 2
  const ty = to.y + to.height / 2
  const yOffset = pairedDetour ? Math.min(gap / 2, from.height / 4, to.height / 4) : 0
  const xOffset = pairedDetour ? Math.min(gap / 2, from.width / 4, to.width / 4) : 0
  if (from.x + from.width + gap < to.x) {
    return [from.x + from.width, y + yOffset, to.x, ty + yOffset]
  }
  if (to.x + to.width + gap < from.x) {
    return [from.x, y - yOffset, to.x + to.width, ty - yOffset]
  }
  if (from.y + from.height + gap < to.y) {
    return [x - xOffset, from.y + from.height, tx - xOffset, to.y]
  }
  if (to.y + to.height + gap < from.y) {
    return [x + xOffset, from.y, tx + xOffset, to.y + to.height]
  }
  const below = pairedDetour === 'below'
  const fromEdge = below ? from.y + from.height : from.y
  const toEdge = below ? to.y + to.height : to.y
  const bend = below ? Math.max(fromEdge, toEdge) + gap : Math.min(fromEdge, toEdge) - gap
  const start = x === tx ? from.x + from.width / 4 : x
  return [start, fromEdge, start, bend, tx, bend, tx, toEdge]
}

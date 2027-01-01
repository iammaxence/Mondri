import type { BoardElement, BoardFrame, BoardFused, BoardFusedPart, BoardGroup, BoardRelationship, BoardScene, BoardTransform, Point, ShapeBounds } from '../../../shared/boardScene'
import { elementBounds } from './minimapGeometry'

function compose([a, b, c, d, x, y]: BoardTransform, [e, f, g, h, u, v]: BoardTransform): BoardTransform {
  return [
    a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h,
    a * u + c * v + x, b * u + d * v + y,
  ]
}

function partsOf(element: Exclude<BoardElement, BoardFrame>, origin: Point): readonly BoardFusedPart[] {
  const x = element.x - origin.x
  const y = element.y - origin.y
  if (element.kind !== 'fused') {
    return [{
      drawing: { ...element, x, y, groupId: undefined, frameId: undefined },
      transform: [1, 0, 0, 1, 0, 0],
    }]
  }

  const angle = (element.rotation ?? 0) * Math.PI / 180
  const sx = element.width / element.contentWidth
  const sy = element.height / element.contentHeight
  const placement: BoardTransform = [
    Math.cos(angle) * sx, Math.sin(angle) * sx, -Math.sin(angle) * sy, Math.cos(angle) * sy, x, y,
  ]
  return element.parts.map(part => ({ ...part, transform: compose(placement, part.transform) }))
}

function combinedBounds(elements: BoardScene): ShapeBounds {
  const bounds = elements.reduce((union, element) => {
    const box = elementBounds(element)
    return {
      left: Math.min(union.left, box.x), top: Math.min(union.top, box.y),
      right: Math.max(union.right, box.x + box.width), bottom: Math.max(union.bottom, box.y + box.height),
    }
  }, { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity })
  return { x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top }
}

export function fuseGroup(
  scene: BoardScene, relationships: readonly BoardRelationship[], group: BoardGroup, id: string,
) {
  const members = scene.filter((element): element is Exclude<BoardElement, BoardFrame> =>
    element.kind !== 'frame' && element.groupId === group.id)
  const first = members[0]
  const last = members.at(-1)
  if (!first || !last || first === last) {
    return { error: 'Choose a group with at least two elements.' } as const
  }
  if (new Set(members.map(element => element.frameId ?? undefined)).size > 1) {
    return { error: 'Move the group into a single frame before fusing it.' } as const
  }

  const memberIds = new Set(members.map(element => element.id))
  const unchanged = relationships.filter(edge => !memberIds.has(edge.fromElementId) && !memberIds.has(edge.toElementId))
  const nextLinks = [...unchanged]
  const byId = new Map(unchanged.map(edge => [edge.id, edge]))
  for (const edge of relationships) {
    if (byId.has(edge.id)) {
      continue
    }
    const from = memberIds.has(edge.fromElementId) ? id : edge.fromElementId
    const to = memberIds.has(edge.toElementId) ? id : edge.toElementId
    if (from === to || nextLinks.some(link => link.fromElementId === from && link.toElementId === to && link.kind === edge.kind)) {
      continue
    }
    const { fromSide, toSide, ...details } = edge
    const link = {
      ...details, fromElementId: from, toElementId: to,
      ...(from === edge.fromElementId && fromSide ? { fromSide } : {}),
      ...(to === edge.toElementId && toSide ? { toSide } : {}),
    }
    nextLinks.push(link)
    byId.set(edge.id, link)
  }

  const bounds = combinedBounds(members)
  if (!Object.values(bounds).every(Number.isFinite) || bounds.width <= 0 || bounds.height <= 0) {
    return { error: 'The group’s bounds are too large or small to fuse.' } as const
  }
  const fused: BoardFused = {
    id, kind: 'fused', name: group.name, frameId: members.some(element => element.frameId === null) ? null : first.frameId,
    ...bounds, contentWidth: bounds.width, contentHeight: bounds.height,
    parts: members.flatMap(element => partsOf(element, bounds)),
  }
  return {
    fused, memberIds,
    scene: scene.flatMap(element => element === last ? [fused] : memberIds.has(element.id) ? [] : [element]),
    relationships: relationships.flatMap(edge => {
      const link = byId.get(edge.id)
      return link ? [link] : []
    }),
  } as const
}

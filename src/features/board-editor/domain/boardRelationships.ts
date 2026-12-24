import type { BoardRelationship, ShapeBounds } from '../../../shared/boardScene'

export function relationshipError(
  relationships: readonly BoardRelationship[],
  from: string,
  to: string,
  editingId?: string,
): string | undefined {
  if (from === to) {
    return 'Choose a different element.'
  }
  const outgoing = new Map<string, string[]>()
  for (const edge of relationships) {
    if (edge.id === editingId) {
      continue
    }
    if (edge.fromElementId === from && edge.toElementId === to) {
      return 'These elements already have this connection.'
    }
    const targets = outgoing.get(edge.fromElementId) ?? []
    targets.push(edge.toElementId)
    outgoing.set(edge.fromElementId, targets)
  }

  const pending = [to]
  const seen = new Set([to])
  while (pending.length) {
    const id = pending.pop()!
    if (id === from) {
      return 'This connection would create a loop.'
    }
    for (const target of outgoing.get(id) ?? []) {
      if (!seen.has(target)) {
        seen.add(target)
        pending.push(target)
      }
    }
  }
}

export function connectorPoints(from: ShapeBounds, to: ShapeBounds, gap: number): number[] {
  const x = from.x + from.width / 2
  const y = from.y + from.height / 2
  const tx = to.x + to.width / 2
  const ty = to.y + to.height / 2
  if (from.x + from.width + gap < to.x) {
    return [from.x + from.width, y, to.x, ty]
  }
  if (to.x + to.width + gap < from.x) {
    return [from.x, y, to.x + to.width, ty]
  }
  if (from.y + from.height + gap < to.y) {
    return [x, from.y + from.height, tx, to.y]
  }
  if (to.y + to.height + gap < from.y) {
    return [x, from.y, tx, to.y + to.height]
  }
  const bend = Math.min(from.y, to.y) - gap
  const start = x === tx ? from.x + from.width / 4 : x
  return [start, from.y, start, bend, tx, bend, tx, to.y]
}

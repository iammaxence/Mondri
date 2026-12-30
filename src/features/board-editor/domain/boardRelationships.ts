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
  if (relationships.some(edge => edge.id !== editingId && edge.fromElementId === from && edge.toElementId === to)) {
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

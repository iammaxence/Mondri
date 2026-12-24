import type { BoardScene, Point, ShapeBounds } from '../../../shared/boardScene'

export function boundsBetween(start: Point, end: Point): ShapeBounds {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  }
}

export function intersectsBounds(first: ShapeBounds, second: ShapeBounds): boolean {
  return first.x <= second.x + second.width && first.x + first.width >= second.x
    && first.y <= second.y + second.height && first.y + first.height >= second.y
}

export function translateSelection(scene: BoardScene, ids: ReadonlySet<string>, delta: Point): BoardScene {
  if ((!delta.x && !delta.y) || !scene.some(element => ids.has(element.id))) {
    return scene
  }

  return scene.map(element => ids.has(element.id)
    ? { ...element, x: element.x + delta.x, y: element.y + delta.y }
    : element)
}

export function expandSelection(scene: BoardScene, ids: ReadonlySet<string>): ReadonlySet<string> {
  const groups = new Set(scene.flatMap(element =>
    element.groupId && ids.has(element.id) ? [element.groupId] : []))
  if (!groups.size) {
    return ids
  }

  return new Set(scene.filter(element =>
    ids.has(element.id) || (element.groupId && groups.has(element.groupId))).map(element => element.id))
}

export function selectionGrouping(scene: BoardScene, ids: ReadonlySet<string>) {
  const selected = scene.filter(element => ids.has(element.id))
  const groups = new Set(selected.flatMap(element => element.groupId ? [element.groupId] : []))
  const hasUngrouped = selected.some(element => !element.groupId)

  return {
    canGroup: groups.size === 0 && selected.length > 1,
    canUngroup: groups.size > 0,
    targetGroupId: groups.size === 1 && hasUngrouped ? [...groups][0] : undefined,
  }
}

export function setSelectionGroup(scene: BoardScene, ids: ReadonlySet<string>, groupId?: string): BoardScene {
  if (!scene.some(element => ids.has(element.id) && element.groupId !== groupId)) {
    return scene
  }

  return scene.map(element => {
    if (element.kind === 'frame' || !ids.has(element.id)) {
      return element
    }

    const { groupId: current, ...ungrouped } = element
    if (current === groupId) {
      return element
    }
    return groupId ? { ...ungrouped, groupId } : ungrouped
  })
}

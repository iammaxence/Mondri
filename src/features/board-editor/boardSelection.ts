import type { BoardScene, Point, ShapeBounds } from '../../shared/boardScene'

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
  if ((!delta.x && !delta.y) || !scene.some(element => ids.has(element.id))) return scene

  return scene.map(element => ids.has(element.id)
    ? { ...element, x: element.x + delta.x, y: element.y + delta.y }
    : element)
}

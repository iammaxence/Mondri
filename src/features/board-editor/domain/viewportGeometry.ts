import type { Point } from '../../../shared/boardScene'

export const minimumZoom = 0.25
export const maximumZoom = 4

export function boardPointAt(point: Point, offset: Point, zoom: number): Point {
  return { x: (point.x - offset.x) / zoom, y: (point.y - offset.y) / zoom }
}

export function zoomAround(anchor: Point, offset: Point, before: number, after: number): Point {
  const point = boardPointAt(anchor, offset, before)
  return { x: anchor.x - point.x * after, y: anchor.y - point.y * after }
}

import type { PencilStyle, Point } from '../../../shared/boardScene'

export const pencilColors = [
  { label: 'Charcoal', value: '#1d2723' },
  { label: 'Cobalt', value: '#2047d6' },
  { label: 'Red', value: '#d43b39' },
  { label: 'Yellow', value: '#efb92f' },
  { label: 'Green', value: '#41805a' },
  { label: 'Purple', value: '#7645a6' },
] as const

export const defaultPencilStyle: PencilStyle = { color: pencilColors[0].value, strokeWidth: 3 }

export function relativePoint(point: Point, origin: Point): Point {
  return { x: point.x - origin.x, y: point.y - origin.y }
}

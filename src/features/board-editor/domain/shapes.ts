import type { BoardShape, Point, ShapeKind } from '../../../shared/boardScene'
export type { BoardShape, Point, ShapeBounds, ShapeKind } from '../../../shared/boardScene'

export const shapeDefinitions = {
  rectangle: { label: 'Rectangle', shortcut: 'R', width: 144, height: 96 },
  circle: { label: 'Circle', shortcut: 'O', width: 96, height: 96 },
  ellipse: { label: 'Ellipse', shortcut: 'E', width: 144, height: 96 },
  diamond: { label: 'Diamond', shortcut: 'D', width: 120, height: 100 },
} as const satisfies Record<ShapeKind, { label: string; shortcut: string; width: number; height: number }>

export const shapeKinds = Object.keys(shapeDefinitions) as readonly ShapeKind[]
export const minimumShapeSize = 12

export function shapeKindForShortcut(key: string): ShapeKind | undefined {
  const shortcut = key.toUpperCase()
  return shapeKinds.find(kind => shapeDefinitions[kind].shortcut === shortcut)
}

export function createShape(kind: ShapeKind, id: string, center: Point): BoardShape {
  const { width, height } = shapeDefinitions[kind]

  return {
    id,
    kind,
    x: center.x - width / 2,
    y: center.y - height / 2,
    width,
    height,
  }
}

export function diamondVertices(width: number, height: number) {
  return [
    { x: width / 2, y: 0 },
    { x: width, y: height / 2 },
    { x: width / 2, y: height },
    { x: 0, y: height / 2 },
  ] as const
}

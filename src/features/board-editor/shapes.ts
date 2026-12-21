export const shapeDefinitions = {
  rectangle: { label: 'Rectangle', shortcut: 'R', width: 144, height: 96 },
  circle: { label: 'Circle', shortcut: 'O', width: 96, height: 96 },
} as const

export type ShapeKind = keyof typeof shapeDefinitions
export type Point = Readonly<{ x: number; y: number }>
export type ShapeBounds = Readonly<Point & { width: number; height: number }>
export type BoardShape = Readonly<ShapeBounds & { id: string; kind: ShapeKind }>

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

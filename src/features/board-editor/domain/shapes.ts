import type { BoardElement, BoardShape, Point, ShapeKind, ShapeStyle } from '../../../shared/boardScene'
export type { BoardShape, Point, ShapeBounds, ShapeKind } from '../../../shared/boardScene'

export const shapeDefinitions = {
  rectangle: { label: 'Rectangle', shortcut: 'R', width: 144, height: 96 },
  circle: { label: 'Circle', shortcut: 'O', width: 96, height: 96 },
  ellipse: { label: 'Ellipse', shortcut: 'E', width: 144, height: 96 },
  diamond: { label: 'Diamond', shortcut: 'D', width: 120, height: 100 },
} as const satisfies Record<ShapeKind, { label: string; shortcut: string; width: number; height: number }>

export const shapeKinds = Object.keys(shapeDefinitions) as readonly ShapeKind[]
export const minimumShapeSize = 12
export const defaultShapeStyle: ShapeStyle = { background: '#ffffff', borderColor: '#000000', cornerRadius: 0 }
export const shapeRadiusPresets = [0, 8, 16] as const

export function isBoardShape(element: BoardElement): element is BoardShape {
  return shapeKinds.some(kind => kind === element.kind)
}

export function readShapeStyle(shape: BoardShape): ShapeStyle {
  return {
    background: shape.background === undefined ? '#e0eadb' : shape.background,
    borderColor: shape.borderColor ?? '#405b47',
    cornerRadius: shape.cornerRadius ?? defaultShapeStyle.cornerRadius,
  }
}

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
    ...defaultShapeStyle,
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

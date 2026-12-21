export type ShapeKind = 'rectangle' | 'circle'
export type Point = Readonly<{ x: number; y: number }>
export type ShapeBounds = Readonly<Point & { width: number; height: number }>
export type BoardShape = Readonly<ShapeBounds & { id: string; kind: ShapeKind }>
export type BoardScene = readonly BoardShape[]

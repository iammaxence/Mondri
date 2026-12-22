export type ShapeKind = 'rectangle' | 'circle'
export type Point = Readonly<{ x: number; y: number }>
export type ShapeBounds = Readonly<Point & { width: number; height: number }>
export type BoardPlacement = Readonly<Point & { rotation?: number }>
export type BoardShape = Readonly<ShapeBounds & BoardPlacement & { id: string; kind: ShapeKind }>
export type PencilStyle = Readonly<{ strokeWidth: number; color: string }>
export type BoardStroke = Readonly<BoardPlacement & PencilStyle & {
  id: string
  kind: 'stroke'
  points: readonly Point[]
}>
export type BoardElement = BoardShape | BoardStroke
export type BoardScene = readonly BoardElement[]

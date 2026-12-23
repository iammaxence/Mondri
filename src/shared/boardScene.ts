export type ShapeKind = 'rectangle' | 'circle' | 'ellipse' | 'diamond'
export type Point = Readonly<{ x: number; y: number }>
export type ShapeBounds = Readonly<Point & { width: number; height: number }>
export type BoardPlacement = Readonly<Point & { rotation?: number; groupId?: string; name?: string }>
export type BoardShape = Readonly<ShapeBounds & BoardPlacement & { id: string; kind: ShapeKind }>
export type PencilStyle = Readonly<{ strokeWidth: number; color: string }>
export type BoardStroke = Readonly<BoardPlacement & PencilStyle & {
  id: string
  kind: 'stroke'
  points: readonly Point[]
}>
export type TextAlignment = 'left' | 'center' | 'right'
export type TextStyle = Readonly<{ fontSize: number; alignment: TextAlignment }>
export type BoardText = Readonly<ShapeBounds & BoardPlacement & TextStyle & {
  id: string
  kind: 'text'
  text: string
}>
export type BoardElement = BoardShape | BoardStroke | BoardText
export type BoardScene = readonly BoardElement[]

export type BoardGroup = Readonly<{ id: string; name: string }>

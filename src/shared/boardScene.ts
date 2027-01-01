import type { ElementMetadata } from './elementMetadata'

export type ShapeKind = 'rectangle' | 'circle' | 'ellipse' | 'diamond'
export type Point = Readonly<{ x: number; y: number }>
export type ShapeBounds = Readonly<Point & { width: number; height: number }>
export type BoardPlacement = Readonly<Point & {
  rotation?: number
  groupId?: string
  frameId?: string | null
  name?: string
  showName?: boolean
  metadata?: ElementMetadata
}>
export type ShapeStyle = Readonly<{ background: string | null; borderColor: string; cornerRadius: number }>
export type BoardShape = Readonly<ShapeBounds & BoardPlacement & Partial<ShapeStyle> & {
  id: string
  kind: ShapeKind
  borderWidth?: number
}>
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
export type BoardImage = Readonly<ShapeBounds & BoardPlacement & {
  id: string
  kind: 'image'
  assetId: string
}>
export type FramePreset = 'free' | 'slide-wide' | 'slide-standard' | 'a4-portrait' | 'a4-landscape' | 'letter-portrait' | 'letter-landscape'
export type BoardFrame = Readonly<ShapeBounds & {
  id: string
  kind: 'frame'
  preset: FramePreset
  background?: string | null
  name?: string
  showName?: boolean
  metadata?: ElementMetadata
  rotation?: never
  groupId?: never
  frameId?: never
}>
export type BoardDrawing = BoardShape | BoardStroke | BoardText | BoardImage
export type BoardTransform = readonly [number, number, number, number, number, number]
export type BoardFusedPart = Readonly<{ drawing: BoardDrawing; transform: BoardTransform }>
export type BoardFused = Readonly<ShapeBounds & BoardPlacement & {
  id: string
  kind: 'fused'
  contentWidth: number
  contentHeight: number
  parts: readonly BoardFusedPart[]
}>
export type BoardElement = BoardDrawing | BoardFrame | BoardFused
export type BoardScene = readonly BoardElement[]

export type BoardGroup = Readonly<{ id: string; name: string }>

export type ConnectionSide = 'top' | 'right' | 'bottom' | 'left'
export type ConnectionSides = Readonly<{ fromSide?: ConnectionSide; toSide?: ConnectionSide }>
export const relationshipKinds = ['precedes', 'calls', 'reads', 'writes'] as const
export type RelationshipKind = typeof relationshipKinds[number]
export type ConnectorEndpoint = Readonly<{ elementId: string; side?: ConnectionSide }>
export type BoardConnection = Readonly<{
  from: ConnectorEndpoint
  to: ConnectorEndpoint
  relation: RelationshipKind
  label?: string
}>
export type BoardConnector = Readonly<{
  id: string
  kind: 'connector'
  connections: readonly BoardConnection[]
}>

export type BoardRelationship = ConnectionSides & Readonly<{
  id: string
  kind: RelationshipKind
  connectorId?: string
  fromElementId: string
  toElementId: string
  label?: string
}>
export type ConnectionDraft = Omit<BoardRelationship, 'id' | 'connectorId'>

import type { BoardConnection, BoardDrawing, BoardElement, BoardGroup, BoardRelationship, BoardScene, BoardTransform, Point } from './boardScene'
import type { ElementMetadata } from './elementMetadata'

type ArchivePlacement = {
  position: Point
  description?: string
  type?: ElementMetadata['type']
  fields?: ElementMetadata['fields']
  rotation?: number
}

type Size = { width: number; height: number }
type ArchiveDrawingOf<D> = D extends BoardDrawing
  ? Omit<D, 'x' | 'y' | 'metadata' | 'width' | 'height'> & ArchivePlacement & (D extends Size ? { size: Size } : object)
  : never
type ArchiveDrawing = ArchiveDrawingOf<BoardDrawing>
type ArchiveFrame = Omit<Extract<BoardElement, { kind: 'frame' }>, 'x' | 'y' | 'width' | 'height' | 'metadata' | 'rotation'>
  & ArchivePlacement & { size: Size; rotation: 0 }
type ArchiveFused = Omit<Extract<BoardElement, { kind: 'fused' }>, 'x' | 'y' | 'width' | 'height' | 'metadata' | 'contentWidth' | 'contentHeight' | 'parts'>
  & ArchivePlacement & { size: Size; contentSize: Size; parts: { drawing: ArchiveDrawing; transform: BoardTransform }[] }
type ArchiveElement = ArchiveDrawing | ArchiveFrame | ArchiveFused

export const archiveMediaTypes = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp',
} as const

export type BoardArchive = {
  schemaVersion: 1
  board: { id: string; name: string; instructions: string; importedInstructions?: readonly string[] }
  elements: ArchiveElement[]
  connectors: { id: string; kind: 'connector'; connections: BoardConnection[] }[]
  groups: readonly BoardGroup[]
  assets: { id: string; path: string; mediaType: typeof archiveMediaTypes[keyof typeof archiveMediaTypes] }[]
}

function encodeMetadata(metadata: BoardElement['metadata']) {
  return metadata ? { description: metadata.notes, type: metadata.type, fields: metadata.fields.map(field => ({ ...field })) } : {}
}

function encodeDrawing(item: BoardDrawing): ArchiveDrawing {
  const { x, y, metadata, ...data } = item
  const placement = { position: { x, y }, rotation: item.rotation ?? 0, ...encodeMetadata(metadata) }
  if ('width' in data) {
    const { width, height, ...fields } = data
    return { ...fields, ...placement, size: { width, height } } as ArchiveDrawing
  }
  return { ...data, ...placement } as ArchiveDrawing
}

export function encodeArchiveElement(item: BoardElement): ArchiveElement {
  if (item.kind !== 'frame' && item.kind !== 'fused') {
    return encodeDrawing(item)
  }
  const placement = {
    position: { x: item.x, y: item.y }, size: { width: item.width, height: item.height },
    ...encodeMetadata(item.metadata),
  }
  if (item.kind === 'frame') {
    const { id, kind, preset, background, name, showName } = item
    return { id, kind, preset, background, name, showName, ...placement, rotation: 0 }
  }
  const { id, kind, name, showName, groupId, frameId, rotation, parts, contentWidth, contentHeight } = item
  return {
    id, kind, name, showName, groupId, frameId, ...placement, rotation: rotation ?? 0,
    contentSize: { width: contentWidth, height: contentHeight },
    parts: parts.map(part => ({ drawing: encodeDrawing(part.drawing), transform: [...part.transform] })),
  }
}

export function archiveConnectors(relationships: readonly BoardRelationship[]): BoardArchive['connectors'] {
  const connectors = new Map<string, BoardArchive['connectors'][number]>()
  for (const edge of relationships) {
    const connectorId = edge.connectorId ?? edge.id
    const connector = connectors.get(connectorId) ?? { id: connectorId, kind: 'connector', connections: [] }
    connector.connections.push({
      from: { elementId: edge.fromElementId, side: edge.fromSide },
      to: { elementId: edge.toElementId, side: edge.toSide },
      relation: edge.kind,
      label: edge.label,
    })
    connectors.set(connectorId, connector)
  }
  return [...connectors.values()]
}

export function boardAssetIds(scene: BoardScene): string[] {
  return [...new Set(scene.flatMap(element => element.kind === 'image' ? [element.assetId]
    : element.kind === 'fused' ? element.parts.flatMap(({ drawing: part }) => part.kind === 'image' ? [part.assetId] : []) : []))]
}

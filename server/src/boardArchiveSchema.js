import { z } from 'zod'

export const relationshipKinds = ['precedes', 'calls', 'reads', 'writes']

const id = z.string().min(1).max(120)
const name = z.string().trim().min(1).max(120)
const text = z.string().max(20_000)
const coordinate = z.number().min(-10_000_000).max(10_000_000)
const dimension = z.number().positive().max(10_000_000)
const position = z.strictObject({ x: coordinate, y: coordinate })
const size = z.strictObject({ width: dimension, height: dimension })
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const identity = z.strictObject({ id, name })
const field = identity.extend({
  kind: z.enum(['text', 'number', 'boolean', 'url']),
  value: z.union([text, z.number(), z.boolean(), z.null()]),
}).refine(({ kind, value }) => value === null ||
  (kind === 'number' ? typeof value === 'number'
    : kind === 'boolean' ? typeof value === 'boolean'
      : typeof value === 'string' && (kind === 'text' || URL.canParse(value))))

const element = z.strictObject({
  id, name: name.optional(), position,
  description: text.optional(), type: identity.optional(), fields: field.array().max(50).optional(),
  showName: z.boolean().optional(), rotation: coordinate.optional(),
  groupId: id.optional(), frameId: id.nullable().optional(),
})
const bounded = element.extend({ size })
const drawing = z.discriminatedUnion('kind', [
  bounded.extend({
    kind: z.enum(['rectangle', 'circle', 'ellipse', 'diamond']),
    background: color.nullable().optional(), borderColor: color.optional(),
    borderWidth: dimension.optional(), cornerRadius: z.number().nonnegative().optional(),
  }),
  element.extend({ kind: z.literal('stroke'), strokeWidth: dimension, color, points: position.array().min(1).max(100_000) }),
  bounded.extend({ kind: z.literal('text'), text, fontSize: dimension, alignment: z.enum(['left', 'center', 'right']) }),
  bounded.extend({ kind: z.literal('image'), assetId: id }),
])
const sceneElement = z.discriminatedUnion('kind', [
  drawing,
  bounded.omit({ groupId: true, frameId: true }).extend({
    kind: z.literal('frame'), rotation: z.literal(0).optional(),
    preset: z.enum(['free', 'slide-wide', 'slide-standard', 'a4-portrait', 'a4-landscape', 'letter-portrait', 'letter-landscape']),
    background: color.nullable().optional(),
  }),
  bounded.extend({
    kind: z.literal('fused'), contentSize: size,
    parts: z.array(z.strictObject({
      drawing, transform: z.tuple([coordinate, coordinate, coordinate, coordinate, coordinate, coordinate]),
    })).min(2).max(10_000),
  }),
])
const endpoint = z.strictObject({ elementId: id, side: z.enum(['top', 'right', 'bottom', 'left']).optional() })
const connection = z.strictObject({
  from: endpoint, to: endpoint, relation: z.enum(relationshipKinds), label: z.string().max(120).optional(),
})
const connector = z.strictObject({
  id, kind: z.literal('connector'), connections: connection.array().min(1).max(20_000),
})
export const archiveMediaTypes = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp',
}
const asset = z.strictObject({
  id, path: z.string().regex(/^assets\/[a-zA-Z0-9_-]+\.(png|jpg|webp|gif|avif|bmp)$/),
  mediaType: z.enum(Object.values(archiveMediaTypes)),
})

export const boardArchiveInstructionLimit = 256

export const boardArchiveSchema = z.strictObject({
  schemaVersion: z.literal(1),
  board: identity.extend({
    instructions: text,
    importedInstructions: text.min(1).array().max(boardArchiveInstructionLimit).optional(),
  }),
  elements: sceneElement.array().max(10_000),
  connectors: connector.array().max(20_000),
  groups: identity.array().max(10_000),
  assets: asset.array().max(256),
})
function decodeDrawing(item) {
  const { position: origin, description, type, fields, ...data } = item
  const metadata = description !== undefined || type || fields ? { notes: description ?? '', type, fields: fields ?? [] } : undefined
  if ('size' in data) {
    const { size: dimensions, ...rest } = data
    return { ...rest, ...origin, ...dimensions, metadata }
  }
  return { ...data, ...origin, metadata }
}

export function decodeArchiveElement(item) {
  if (item.kind !== 'frame' && item.kind !== 'fused') {
    return decodeDrawing(item)
  }
  const { id, name, showName, position: origin, size: dimensions, description, type, fields } = item
  const metadata = description !== undefined || type || fields ? { notes: description ?? '', type, fields: fields ?? [] } : undefined
  const placement = { id, name, showName, ...origin, ...dimensions, metadata }
  if (item.kind === 'frame') {
    return { ...placement, kind: item.kind, preset: item.preset, background: item.background }
  }
  return {
    ...placement, kind: item.kind, rotation: item.rotation, frameId: item.frameId, groupId: item.groupId,
    contentWidth: item.contentSize.width, contentHeight: item.contentSize.height,
    parts: item.parts.map(part => ({ drawing: decodeDrawing(part.drawing), transform: part.transform })),
  }
}

export function boardAssetIds(scene) {
  return [...new Set(scene.flatMap(element => element.kind === 'image' ? [element.assetId]
    : element.kind === 'fused' ? element.parts.flatMap(({ drawing: part }) => part.kind === 'image' ? [part.assetId] : []) : []))]
}

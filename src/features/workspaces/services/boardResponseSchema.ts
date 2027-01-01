import { z } from 'zod'
import { relationshipKinds } from '../../../shared/boardScene'
import type { Board, BoardSummary } from '../domain/workspaceTypes'

const id = z.string().min(1)
const coordinate = z.number()
const dimension = z.number().positive()
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const point = z.looseObject({ x: coordinate, y: coordinate })
const size = { width: dimension, height: dimension }
const identity = z.looseObject({ id, name: z.string() })

const field = identity.extend({
  kind: z.enum(['text', 'number', 'boolean', 'url']),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
})
const metadata = z.looseObject({
  notes: z.string(),
  type: identity.optional(),
  fields: z.array(field),
})

const element = point.extend({
  id,
  name: z.string().optional(),
  showName: z.boolean().optional(),
  metadata: metadata.optional(),
})
const placement = element.extend({
  rotation: coordinate.optional(),
  groupId: id.optional(),
  frameId: id.nullable().optional(),
})
const bounded = placement.extend(size)

const drawing = z.discriminatedUnion('kind', [
  bounded.extend({
    kind: z.enum(['rectangle', 'circle', 'ellipse', 'diamond']),
    background: color.nullable().optional(),
    borderColor: color.optional(),
    borderWidth: dimension.optional(),
    cornerRadius: z.number().nonnegative().optional(),
  }),
  placement.extend({
    kind: z.literal('stroke'),
    strokeWidth: dimension,
    color,
    points: z.array(point).min(1),
  }),
  bounded.extend({
    kind: z.literal('text'),
    text: z.string(),
    fontSize: dimension,
    alignment: z.enum(['left', 'center', 'right']),
  }),
  bounded.extend({ kind: z.literal('image'), assetId: id }),
])

const sceneElement = z.discriminatedUnion('kind', [
  drawing,
  element.extend({
    ...size,
    kind: z.literal('frame'),
    preset: z.enum(['free', 'slide-wide', 'slide-standard', 'a4-portrait', 'a4-landscape', 'letter-portrait', 'letter-landscape']),
    background: color.nullable().optional(),
    rotation: z.never().optional(),
    groupId: z.never().optional(),
    frameId: z.never().optional(),
  }),
  bounded.extend({
    kind: z.literal('fused'),
    contentWidth: dimension,
    contentHeight: dimension,
    parts: z.array(z.looseObject({
      drawing,
      transform: z.tuple([coordinate, coordinate, coordinate, coordinate, coordinate, coordinate]),
    })).min(2),
  }),
])

const side = z.enum(['top', 'right', 'bottom', 'left'])
const relationship = z.looseObject({
  id,
  kind: z.enum(relationshipKinds),
  connectorId: id.optional(),
  fromElementId: id,
  toElementId: id,
  fromSide: side.optional(),
  toSide: side.optional(),
  label: z.string().optional(),
})

export const boardSummaryResponseSchema = identity.extend({
  workspaceId: id,
  instructions: z.string(),
}) satisfies z.ZodType<BoardSummary>

export const boardRevisionResponseSchema = z.looseObject({ revision: z.int().nonnegative() })

export const boardResponseSchema = boardSummaryResponseSchema.extend({
  ...boardRevisionResponseSchema.shape,
  scene: z.array(sceneElement),
  groups: z.array(identity).optional(),
  relationships: z.array(relationship).optional(),
  importedInstructions: z.array(z.string()).optional(),
}) satisfies z.ZodType<Board>

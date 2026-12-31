import { z } from 'zod'
import { requestValidated } from '../../../shared/localApi'
import type { ElementType, ElementTypeDraft } from '../../../shared/elementMetadata'

const named = z.looseObject({ id: z.string().min(1), name: z.string() })
const elementTypeResponse = named.extend({
  fields: named.extend({ kind: z.enum(['text', 'number', 'boolean', 'url']) }).array(),
}) satisfies z.ZodType<ElementType>
const elementTypeListResponse = elementTypeResponse.array()
const invalidTypeMessage = 'Mondri received invalid element type data from local storage.'

export const elementTypeApi = {
  list: (): Promise<ElementType[]> => requestValidated('/element-types', elementTypeListResponse, invalidTypeMessage),
  save: (type: ElementTypeDraft, id?: string): Promise<ElementType> => id
    ? requestValidated(`/element-types/${encodeURIComponent(id)}`, elementTypeResponse, invalidTypeMessage, 'PUT', type)
    : requestValidated('/element-types', elementTypeResponse, invalidTypeMessage, 'POST', type),
}

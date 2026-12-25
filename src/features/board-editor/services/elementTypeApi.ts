import { request } from '../../../shared/localApi'
import type { ElementType, ElementTypeDraft } from '../../../shared/elementMetadata'

export const elementTypeApi = {
  list: () => request<ElementType[]>('/element-types'),
  save: (type: ElementTypeDraft, id?: string) => id
    ? request<ElementType>(`/element-types/${encodeURIComponent(id)}`, 'PUT', type)
    : request<ElementType>('/element-types', 'POST', type),
}

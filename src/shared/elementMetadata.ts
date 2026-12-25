export type FieldKind = 'text' | 'number' | 'boolean' | 'url'
export type FieldDefinition = Readonly<{ id: string; name: string; kind: FieldKind }>
export type ElementField = Readonly<FieldDefinition & { value: string | number | boolean | null }>

export type ElementType = Readonly<{
  id: string
  name: string
  fields: readonly FieldDefinition[]
}>

export type ElementTypeDraft = Omit<ElementType, 'id'>

export type ElementMetadata = Readonly<{
  notes: string
  type?: Readonly<Pick<ElementType, 'id' | 'name'>>
  fields: readonly ElementField[]
}>

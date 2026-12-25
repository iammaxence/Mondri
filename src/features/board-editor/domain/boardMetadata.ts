import type { BoardScene } from '../../../shared/boardScene'
import type { ElementMetadata, ElementType, FieldKind } from '../../../shared/elementMetadata'
import { boardName } from './boardNames'

export const fieldKinds: readonly FieldKind[] = ['text', 'number', 'boolean', 'url']
export const maxElementFields = 50
export const emptyMetadata: ElementMetadata = { notes: '', fields: [] }

export function applyElementType(metadata: ElementMetadata, type?: ElementType): ElementMetadata {
  if (!type) {
    return { ...metadata, type: undefined }
  }
  const ids = new Set(metadata.fields.map(field => field.id))
  const fields = type.fields.filter(field => !ids.has(field.id)).map(field => ({ ...field, value: null }))
  return { ...metadata, type: { id: type.id, name: type.name }, fields: [...metadata.fields, ...fields] }
}

export function sameElementMetadata(left: ElementMetadata, right: ElementMetadata): boolean {
  return left.notes === right.notes && left.type?.id === right.type?.id && left.type?.name === right.type?.name &&
    left.fields.length === right.fields.length && left.fields.every((field, index) => {
      const other = right.fields[index]!
      return field.id === other.id && field.name.trim() === other.name.trim() &&
        field.kind === other.kind && field.value === other.value
    })
}

export function updateElementDetails(scene: BoardScene, id: string, value: string, metadata: ElementMetadata): BoardScene {
  const name = boardName(value)
  const element = scene.find(item => item.id === id)
  if (!element || !name || metadata.fields.some(field => !boardName(field.name))) {
    return scene
  }
  if (name === element.name && sameElementMetadata(metadata, element.metadata ?? emptyMetadata)) {
    return scene
  }
  const normalized = {
    ...metadata,
    fields: metadata.fields.map(field => ({ ...field, name: field.name.trim() })),
  }
  return scene.map(item => item === element ? { ...item, name, metadata: normalized } : item)
}

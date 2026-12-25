import { expect, it } from 'vitest'
import type { BoardScene } from '../../../../shared/boardScene'
import type { ElementMetadata, ElementType } from '../../../../shared/elementMetadata'
import { applyElementType, emptyMetadata, updateElementDetails } from '../boardMetadata'

it('should preserve field values and copy missing definitions when a type is applied', () => {
  // Given
  const type: ElementType = {
    id: 'db', name: 'Database',
    fields: [{ id: 'replicas', name: 'Replicas', kind: 'number' }, { id: 'public', name: 'Public', kind: 'boolean' }],
  }
  const existing: ElementMetadata = { notes: 'Read only', fields: [{ ...type.fields[0]!, value: 0 }] }

  // When
  const next = applyElementType(existing, type)

  // Then
  expect(next).toEqual({
    notes: existing.notes,
    type: { id: 'db', name: 'Database' },
    fields: [existing.fields[0], { ...type.fields[1], value: null }],
  })
  expect(existing.fields).toHaveLength(1)
})

it('should preserve custom fields when the assigned type is cleared', () => {
  // Given
  const fields = [{ id: 'active', name: 'Active', kind: 'boolean', value: false }] as const
  const existing = { notes: '', type: { id: 'db', name: 'Database' }, fields }

  // When
  const next = applyElementType(existing)

  // Then
  expect(next.type).toBeUndefined()
  expect(next.fields).toBe(fields)
})

it('should reuse the scene when element details are unchanged', () => {
  // Given
  const scene: BoardScene = [{ id: 'api', name: 'API', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40 }]

  // When
  const next = updateElementDetails(scene, 'api', ' API ', emptyMetadata)

  // Then
  expect(next).toBe(scene)
})

it('should replace only the edited element when details change', () => {
  // Given
  const original = { name: 'API', kind: 'rectangle', x: 0, y: 0, width: 80, height: 40 } as const
  const scene: BoardScene = [{ ...original, id: 'api' }, { ...original, id: 'db', name: 'Database' }]

  // When
  const next = updateElementDetails(scene, 'api', ' Gateway ', { notes: 'Routes requests.', fields: [] })

  // Then
  expect(next[0]).toMatchObject({ name: 'Gateway', metadata: { notes: 'Routes requests.', fields: [] } })
  expect(next[1]).toBe(scene[1])
  expect(scene[0]?.name).toBe('API')
})

import { describe, expect, it } from 'vitest'
import { createShape, shapeKindForShortcut } from '../shapes'

describe('createShape', () => {
  it.each([
    { kind: 'rectangle', width: 144, height: 96 },
    { kind: 'circle', width: 96, height: 96 },
    { kind: 'ellipse', width: 144, height: 96 },
  ] as const)('should create a centered $kind when the factory is called', ({ kind, width, height }) => {
    // Given
    const center = Object.freeze({ x: 200, y: 120 })

    // When
    const shape = createShape(kind, 'element-id', center)

    // Then
    expect(shape).toEqual({ id: 'element-id', kind, x: center.x - width / 2, y: center.y - height / 2, width, height })
  })
})

describe('Shape shortcuts', () => {
  it.each([
    { key: 'r', kind: 'rectangle' },
    { key: 'O', kind: 'circle' },
    { key: 'e', kind: 'ellipse' },
    { key: 'Delete', kind: undefined },
  ])('should resolve to $kind when the key is $key', ({ key, kind }) => {
    // Given
    const shortcut = key

    // When
    const resolved = shapeKindForShortcut(shortcut)

    // Then
    expect(resolved).toBe(kind)
  })
})

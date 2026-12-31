import { describe, expect, it } from 'vitest'
import { createShape, diamondVertices, shapeKindForShortcut } from '../shapes'

describe('createShape', () => {
  it.each([
    { kind: 'rectangle', width: 144, height: 96 },
    { kind: 'circle', width: 96, height: 96 },
    { kind: 'ellipse', width: 144, height: 96 },
    { kind: 'diamond', width: 120, height: 100 },
  ] as const)('should create a centered $kind when the factory is called', ({ kind, width, height }) => {
    // Given
    const center = Object.freeze({ x: 200, y: 120 })

    // When
    const shape = createShape(kind, 'element-id', center)

    // Then
    expect(shape).toEqual({
      id: 'element-id', kind, x: center.x - width / 2, y: center.y - height / 2, width, height,
      background: '#ffffff', borderColor: '#000000', cornerRadius: 0,
    })
  })
})

describe('Shape shortcuts', () => {
  it.each([
    { key: 'r', kind: 'rectangle' },
    { key: 'O', kind: 'circle' },
    { key: 'e', kind: 'ellipse' },
    { key: 'd', kind: 'diamond' },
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

it('should put the diamond tips on the side midpoints when dimensions differ', () => {
  // Given
  const size = { width: 120, height: 80 }

  // When
  const vertices = diamondVertices(size.width, size.height)

  // Then
  expect(vertices).toEqual([{ x: 60, y: 0 }, { x: 120, y: 40 }, { x: 60, y: 80 }, { x: 0, y: 40 }])
})

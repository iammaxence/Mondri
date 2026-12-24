import { describe, expect, it } from 'vitest'
import { createBoardText } from '../boardText'

describe('Text placement', () => {
  it('should preserve the placement and chosen formatting when creating a text draft near the edge', () => {
    // Given
    const point = { x: -40, y: 72 }
    const format = { fontSize: 28, alignment: 'center' } as const

    // When
    const draft = createBoardText('heading', point, format, 96)

    // Then
    expect(draft).toEqual({ x: -40, y: 72, width: 96, height: 35, ...format, id: 'heading', kind: 'text', text: '' })
  })
})

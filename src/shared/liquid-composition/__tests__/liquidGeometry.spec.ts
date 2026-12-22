import { describe, expect, it } from 'vitest'
import { liquidComposition } from '../liquidGeometry'

describe('Liquid composition geometry', () => {
  it('should generate identical pigment shapes when the seed and palette match', () => {
    // Given
    const colors = Object.freeze(['blue', 'red', 'yellow'])

    // When
    const first = liquidComposition(colors, 'architecture')
    const second = liquidComposition([...colors], 'architecture')

    // Then
    expect(second).toEqual(first)
  })

  it('should vary the pigment geometry when two workspaces use the same palette with different seeds', () => {
    // Given
    const colors = ['blue', 'red']

    // When
    const first = liquidComposition(colors, 'alpha')
    const second = liquidComposition(colors, 'beta')

    // Then
    expect(first).not.toEqual(second)
    expect(first['--liquid-bands']).toBe(second['--liquid-bands'])
  })

  it('should repeat the pigment through every layer when only one color is selected', () => {
    // Given
    const colors = ['yellow']

    // When
    const composition = liquidComposition(colors, 'one')

    // Then
    expect(composition['--liquid-primary']).toBe('yellow')
    expect(composition['--liquid-secondary']).toBe('yellow')
    expect(composition['--liquid-tertiary']).toBe('yellow')
  })

  it('should represent all pigments when rendering a palette containing more than three entries', () => {
    // Given
    const colors = ['blue', 'red', 'yellow', 'green']

    // When
    const composition = liquidComposition(colors, 'extended')

    // Then
    expect(composition['--liquid-bands'].split(', ').map(stop => stop.split(' ')[0])).toEqual(colors)
  })
})

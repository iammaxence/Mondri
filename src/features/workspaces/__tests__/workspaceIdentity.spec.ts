import { describe, expect, it } from 'vitest'
import { resolveWorkspacePigments, toggleWorkspacePigment, workspaceIdentityTokens } from '../workspaceIdentity'

describe('Workspace identity', () => {
  it.each([
    { pigmentState: 'missing', pigments: undefined },
    { pigmentState: 'empty', pigments: [] },
  ] as const)('should use the Original composition when saved pigments are $pigmentState', ({ pigments }) => {
    // Given
    const stored = pigments

    // When
    const resolved = resolveWorkspacePigments(stored)

    // Then
    expect(resolved).toEqual(['blue', 'red', 'yellow'])
  })

  it('should resolve workspace tokens in the saved order when two pigments are selected', () => {
    // Given
    const pigments = ['yellow', 'red'] as const

    // When
    const tokens = workspaceIdentityTokens(pigments)

    // Then
    expect(tokens).toEqual({
      '--workspace-pigment-primary': 'var(--color-brand-yellow)',
      '--workspace-pigment-secondary': 'var(--color-brand-red)',
      '--workspace-pigment-tertiary': 'var(--color-brand-red)',
    })
  })

  it('should keep the first pigment as the accent when adding another color', () => {
    // Given
    const pigments = Object.freeze(['red'] as const)

    // When
    const updated = toggleWorkspacePigment(pigments, 'blue')

    // Then
    expect(updated).toEqual(['red', 'blue'])
    expect(pigments).toEqual(['red'])
  })

  it('should keep a nonempty composition when the last pigment is toggled off', () => {
    // Given
    const pigments = ['yellow'] as const

    // When
    const updated = toggleWorkspacePigment(pigments, 'yellow')

    // Then
    expect(updated).toBe(pigments)
  })
})

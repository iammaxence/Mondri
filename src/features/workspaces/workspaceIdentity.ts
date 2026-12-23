export const workspacePigments = [
  { id: 'blue', label: 'Blue' },
  { id: 'red', label: 'Red' },
  { id: 'yellow', label: 'Yellow' },
] as const

export type WorkspacePigment = typeof workspacePigments[number]['id']

export const defaultWorkspacePigments: readonly WorkspacePigment[] = ['blue', 'red', 'yellow']

export const workspaceIdentityPresets = [
  { name: 'Original', pigments: defaultWorkspacePigments },
  { name: 'Cobalt', pigments: ['blue'] },
  { name: 'Ember', pigments: ['red', 'yellow'] },
  { name: 'Sunlit', pigments: ['yellow', 'blue'] },
] as const

export function resolveWorkspacePigments(pigments?: readonly WorkspacePigment[]): readonly WorkspacePigment[] {
  return pigments?.length ? pigments : defaultWorkspacePigments
}

export function workspacePigmentColor(pigment: WorkspacePigment): string {
  return `var(--color-brand-${pigment})`
}

export function workspaceIdentityTokens(pigments?: readonly WorkspacePigment[]) {
  const resolved = resolveWorkspacePigments(pigments)
  const primary = resolved[0]!
  const secondary = resolved[1] ?? primary
  const tertiary = resolved[2] ?? secondary

  return {
    '--workspace-pigment-primary': workspacePigmentColor(primary),
    '--workspace-pigment-secondary': workspacePigmentColor(secondary),
    '--workspace-pigment-tertiary': workspacePigmentColor(tertiary),
  }
}

export function toggleWorkspacePigment(pigments: readonly WorkspacePigment[], pigment: WorkspacePigment) {
  if (!pigments.includes(pigment)) {
    return [...pigments, pigment]
  }
  return pigments.length === 1 ? pigments : pigments.filter(item => item !== pigment)
}

import type { BoardGroup, BoardScene } from '../../../shared/boardScene'
import { shapeDefinitions } from './shapes'

function availableNames(names: readonly (string | undefined)[]) {
  const used = new Set(names)
  const indices = new Map<string, number>()

  return (label: string) => {
    let index = indices.get(label) ?? 1
    while (used.has(`${label} ${index}`)) {
      index++
    }
    const name = `${label} ${index}`
    indices.set(label, index + 1)
    used.add(name)
    return name
  }
}

export function nameElements(scene: BoardScene): BoardScene {
  if (scene.every(element => element.name)) {
    return scene
  }

  const nextName = availableNames(scene.map(element => element.name))
  return scene.map(element => {
    if (element.name) {
      return element
    }

    const label = element.kind === 'stroke' ? 'Stroke'
      : element.kind === 'text' ? 'Text' : element.kind === 'frame' ? 'Frame'
      : element.kind === 'fused' ? 'Fused group' : element.kind === 'image' ? 'Image' : shapeDefinitions[element.kind].label
    return { ...element, name: nextName(label) }
  })
}

export function resolveGroups(scene: BoardScene, groups: readonly BoardGroup[]): readonly BoardGroup[] {
  const ids = new Set(scene.flatMap(element => element.groupId ? [element.groupId] : []))
  const existing = groups.filter(group => ids.delete(group.id))
  const nextName = availableNames(groups.map(group => group.name))
  return [...existing, ...Array.from(ids, id => ({ id, name: nextName('Group') }))]
}

export function boardName(value: string): string | undefined {
  const name = value.trim()
  return name.length && name.length <= 120 ? name : undefined
}

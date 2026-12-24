import type { BoardGroup, BoardScene } from '../../../shared/boardScene'

export type RelativeStacking = 'behind' | 'in-front'
export type StackingMove =
  | { kind: 'front' | 'back' }
  | { kind: RelativeStacking; targetIds: readonly string[] }

export type StackingTarget = Readonly<{
  key: string
  name: string
  kind: 'group' | 'element'
  ids: readonly string[]
}>

export function stackingTargets(
  scene: BoardScene,
  groups: readonly BoardGroup[],
  selected: ReadonlySet<string>,
): readonly StackingTarget[] {
  const members = new Map<string, string[]>()
  const names = new Map(groups.map(group => [group.id, group.name]))
  const targets: StackingTarget[] = []

  for (const element of [...scene].reverse()) {
    if (element.kind === 'frame') {
      continue
    }
    if (!element.groupId) {
      if (!selected.has(element.id)) {
        targets.push({ key: 'element:' + element.id, name: element.name ?? element.kind, kind: 'element', ids: [element.id] })
      }
      continue
    }

    const ids = members.get(element.groupId)
    if (ids) {
      ids.push(element.id)
    } else {
      const first = [element.id]
      members.set(element.groupId, first)
      targets.push({ key: 'group:' + element.groupId, name: names.get(element.groupId) ?? 'Group', kind: 'group', ids: first })
    }
  }

  return targets.filter(target => target.ids.every(id => !selected.has(id)))
}

export function reorderStack(scene: BoardScene, selected: ReadonlySet<string>, move: StackingMove): BoardScene {
  const moving = scene.filter(element => selected.has(element.id))
  const remaining = scene.filter(element => !selected.has(element.id))
  if (!moving.length || !remaining.length) {
    return scene
  }

  let index = move.kind === 'front' ? remaining.length : 0
  if ('targetIds' in move) {
    const targets = new Set(move.targetIds)
    if (!targets.size || move.targetIds.some(id => selected.has(id))) {
      return scene
    }

    const matches = remaining.map((element, index) => targets.has(element.id) ? index : -1).filter(index => index >= 0)
    if (matches.length !== targets.size) {
      return scene
    }
    index = move.kind === 'behind' ? matches[0]! : matches[matches.length - 1]! + 1
  }

  const next = [...remaining.slice(0, index), ...moving, ...remaining.slice(index)]
  return next.every((element, index) => element === scene[index]) ? scene : next
}

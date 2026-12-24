import type { BoardGroup, BoardScene, Point } from '../../../shared/boardScene'
import { assignFrames, frameDragLimits } from './boardFrames'
import { expandSelection } from './boardSelection'

export function elementsToDuplicate(scene: BoardScene, selection: ReadonlySet<string>): BoardScene {
  const selected = expandSelection(scene, selection)
  return scene.filter(element => selected.has(element.id) || (element.frameId && selected.has(element.frameId)))
}

function offsetWithinLimits(offset: number, min: number, max: number): number {
  return max >= offset || max >= -min ? Math.min(offset, max) : Math.max(-offset, min)
}

function copiedName(name: string | undefined) {
  return name && `${name.slice(0, 115).trimEnd()} copy`
}

export function duplicateElements(
  scene: BoardScene,
  groups: readonly BoardGroup[],
  originals: BoardScene,
  elementIds: ReadonlyMap<string, string>,
  groupIds: ReadonlyMap<string, string>,
  offset: number,
) {
  const constrainedIds = new Set(originals.filter(element =>
    element.frameId && !elementIds.has(element.frameId)).map(element => element.id))
  const { minX, maxX, minY, maxY } = frameDragLimits(scene, constrainedIds)
  const delta: Point = {
    x: offsetWithinLimits(offset, minX, maxX),
    y: offsetWithinLimits(offset, minY, maxY),
  }
  const copies = originals.map(element => {
    const placement = {
      id: elementIds.get(element.id)!,
      name: copiedName(element.name),
      x: element.x + delta.x,
      y: element.y + delta.y,
    }
    if (element.kind === 'frame') {
      return { ...element, ...placement }
    }
    return {
      ...element,
      ...placement,
      groupId: element.groupId ? groupIds.get(element.groupId) : undefined,
      frameId: element.frameId ? elementIds.get(element.frameId) ?? element.frameId : element.frameId,
    }
  })
  const ids = new Set(copies.map(element => element.id))
  const groupCopies = groups.flatMap(group => {
    const id = groupIds.get(group.id)
    return id ? [{ id, name: copiedName(group.name) ?? group.name }] : []
  })
  return { scene: assignFrames([...scene, ...copies], ids), groups: [...groups, ...groupCopies], ids }
}

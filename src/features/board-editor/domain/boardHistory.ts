import type { BoardGroup, BoardRelationship, BoardScene } from '../../../shared/boardScene'

export type BoardSnapshot = Readonly<{
  scene: BoardScene
  groups: readonly BoardGroup[]
  relationships?: readonly BoardRelationship[]
}>

export type BoardHistory = Readonly<{
  undo: readonly BoardSnapshot[]
  redo: readonly BoardSnapshot[]
}>

export const emptyBoardHistory: BoardHistory = { undo: [], redo: [] }

const historyLimit = 100

export function recordBoardEdit(history: BoardHistory, previous: BoardSnapshot): BoardHistory {
  return { undo: [...history.undo.slice(1 - historyLimit), previous], redo: [] }
}

export function stepBoardHistory(history: BoardHistory, current: BoardSnapshot, direction: 'undo' | 'redo') {
  const source = history[direction]
  const snapshot = source.at(-1)
  if (!snapshot) {
    return
  }

  const remaining = source.slice(0, -1)
  const next: BoardHistory = direction === 'undo'
    ? { undo: remaining, redo: [...history.redo, current] }
    : { undo: [...history.undo, current], redo: remaining }
  return { snapshot, history: next }
}

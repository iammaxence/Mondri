import { describe, expect, it } from 'vitest'
import { emptyBoardHistory, recordBoardEdit, stepBoardHistory } from '../boardHistory'
import type { BoardSnapshot } from '../boardHistory'

const empty: BoardSnapshot = { scene: [], groups: [] }
const grouped: BoardSnapshot = {
  scene: ['circle', 'rectangle'].map((id, x) => ({
    id, kind: 'rectangle', x, y: 0, width: 20, height: 20, groupId: 'pair',
  })),
  groups: [{ id: 'pair', name: 'Pair' }],
}

describe('Board history', () => {
  it('should leave the current snapshot alone when the requested stack is empty', () => {
    // Given
    const history = emptyBoardHistory

    // When
    const step = stepBoardHistory(history, empty, 'undo')

    // Then
    expect(step).toBeUndefined()
  })

  it('should restore groups and scene order together when moving backward and forward', () => {
    // Given
    const reordered = { ...grouped, scene: [...grouped.scene].reverse() }
    const history = recordBoardEdit(emptyBoardHistory, grouped)

    // When
    const undo = stepBoardHistory(history, reordered, 'undo')!
    const redo = stepBoardHistory(undo.history, undo.snapshot, 'redo')!

    // Then
    expect(undo.snapshot).toBe(grouped)
    expect(redo.snapshot).toBe(reordered)
    expect(redo.history).toEqual(history)
  })

  it('should discard redo without modifying previous history when a new edit is recorded', () => {
    // Given
    const history = { undo: [], redo: [grouped] }

    // When
    const next = recordBoardEdit(history, empty)

    // Then
    expect(next).toEqual({ undo: [empty], redo: [] })
    expect(history.redo).toEqual([grouped])
  })

  it('should retain only the most recent 100 snapshots when the undo stack fills up', () => {
    // Given
    const history = { undo: [grouped, ...Array<BoardSnapshot>(99).fill(empty)], redo: [] }

    // When
    const next = recordBoardEdit(history, empty)

    // Then
    expect(next.undo).toHaveLength(100)
    expect(next.undo).not.toContain(grouped)
  })
})

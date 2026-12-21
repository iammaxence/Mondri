import { afterEach, describe, expect, it, vi } from 'vitest'
import { findEntries } from '../finder'
import { useWorkspaces } from '../useWorkspaces'
import { workspaceApi } from '../workspaceApi'

const first = { id: 'one', workspaceId: 'alpha', name: 'Architecture', instructions: '' }
const second = { id: 'two', workspaceId: 'beta', name: 'Architecture', instructions: '' }
const workspaces = [
  { id: 'alpha', name: 'Alpha', brief: '', boards: [first] },
  { id: 'beta', name: 'Beta', brief: '', boards: [second] },
]

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('Workspace finder', () => {
  it('should include each matching board with its workspace name when board names are shared', () => {
    // Given
    const query = 'ARCH'

    // When
    const results = findEntries(workspaces, query)

    // Then
    expect(results).toEqual([
      { kind: 'board', entry: first, workspaceName: 'Alpha' },
      { kind: 'board', entry: second, workspaceName: 'Beta' },
    ])
  })
})

describe('Board navigation', () => {
  it('should keep the active drawing available when a pending save fails during navigation', async () => {
    // Given
    vi.spyOn(workspaceApi, 'list').mockResolvedValue(workspaces)
    const getBoard = vi.spyOn(workspaceApi, 'board').mockResolvedValue({ ...first, revision: 0, scene: [] })
    const save = vi.spyOn(workspaceApi, 'save').mockRejectedValueOnce(new Error('Storage unavailable'))
    const app = useWorkspaces()
    await app.initialize()
    const draft = [{ id: 'shape', kind: 'rectangle' as const, x: 10, y: 20, width: 144, height: 96 }]
    app.editBoard(draft)

    // When
    const switched = await app.openBoard(second)

    // Then
    expect(switched).toBe(false)
    expect(app.activeBoard.value?.id).toBe(first.id)
    expect(app.saveError.value).toBe('Storage unavailable')
    expect(save).toHaveBeenCalledWith(first.id, 0, draft)
    expect(getBoard).toHaveBeenCalledExactlyOnceWith(first.id)
  })
  it('should store a new board under the chosen workspace when another workspace is active', async () => {
    // Given
    vi.spyOn(workspaceApi, 'list').mockResolvedValue(workspaces)
    vi.spyOn(workspaceApi, 'board').mockResolvedValue({ ...first, revision: 0, scene: [] })
    const created = { ...second, id: 'new-board', name: 'Roadmap' }
    const addBoard = vi.spyOn(workspaceApi, 'createBoard').mockResolvedValue(created)
    const app = useWorkspaces()
    await app.initialize()

    // When
    await app.createBoard('beta', created.name)

    // Then
    expect(addBoard).toHaveBeenCalledExactlyOnceWith('beta', created.name)
    expect(app.activeBoard.value?.id).toBe(created.id)
    expect(app.activeWorkspace.value?.id).toBe('beta')
    expect(app.activeWorkspace.value?.boards).toEqual([second, created])
  })

})

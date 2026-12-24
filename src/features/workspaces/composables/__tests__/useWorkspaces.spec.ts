import { afterEach, describe, expect, it, vi } from 'vitest'
import { useWorkspaces } from '../useWorkspaces'
import { workspaceApi } from '../../services/workspaceApi'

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
    expect(save).toHaveBeenCalledWith(first.id, 0, draft, undefined, undefined)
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


describe('Workspace edits', () => {
  it('should update the active board and catalog when a rename succeeds', async () => {
    // Given
    const saved = { ...first, revision: 3, scene: [] }
    vi.spyOn(workspaceApi, 'list').mockResolvedValue(workspaces)
    vi.spyOn(workspaceApi, 'board').mockResolvedValue(saved)
    const rename = vi.spyOn(workspaceApi, 'renameBoard').mockResolvedValue({ name: 'Data flow' })
    const app = useWorkspaces()
    await app.initialize()

    // When
    const success = await app.renameEntry({ kind: 'board', entry: first }, 'Data flow')

    // Then
    expect(success).toBe(true)
    expect(rename).toHaveBeenCalledExactlyOnceWith(first.id, 'Data flow')
    expect(app.activeBoard.value).toEqual({ ...saved, name: 'Data flow' })
    expect(app.activeWorkspace.value?.boards[0]?.name).toBe('Data flow')
  })

  it('should open the remaining board when the current workspace is deleted', async () => {
    // Given
    const [active, remaining] = workspaces
    vi.spyOn(workspaceApi, 'list').mockResolvedValue(workspaces)
    vi.spyOn(workspaceApi, 'board')
      .mockResolvedValueOnce({ ...first, revision: 0, scene: [] })
      .mockResolvedValueOnce({ ...second, revision: 0, scene: [] })
    const remove = vi.spyOn(workspaceApi, 'deleteWorkspace').mockResolvedValue({})
    const app = useWorkspaces()
    await app.initialize()

    // When
    const success = await app.deleteEntry({ kind: 'workspace', entry: active! })

    // Then
    expect(success).toBe(true)
    expect(remove).toHaveBeenCalledExactlyOnceWith(active!.id, 1)
    expect(app.catalog.value).toEqual([remaining])
    expect(app.activeBoard.value?.id).toBe(second.id)
  })
})

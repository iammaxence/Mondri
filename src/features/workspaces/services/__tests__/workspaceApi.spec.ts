import { afterEach, describe, expect, it, vi } from 'vitest'
import { workspaceApi } from '../workspaceApi'

afterEach(() => vi.unstubAllGlobals())

const savedBoard = {
  id: 'b', workspaceId: 'w', name: 'Design', instructions: '', revision: 0,
  scene: [{ id: 'box', kind: 'rectangle', x: 10, y: 20, width: 144, height: 96 }],
}

describe('Workspace API requests', () => {
  const cases = [
    { operation: 'listing workspaces', run: () => workspaceApi.list(), method: 'GET', path: '/workspaces', response: [] },
    { operation: 'opening a board', run: () => workspaceApi.board('b'), method: 'GET', path: '/boards/b', response: savedBoard },
    { operation: 'creating a workspace', run: () => workspaceApi.createWorkspace('Design'), method: 'POST', path: '/workspaces', body: { name: 'Design' } },
    { operation: 'creating a board', run: () => workspaceApi.createBoard('w', 'Design'), method: 'POST', path: '/workspaces/w/boards', body: { name: 'Design' } },
    { operation: 'renaming a workspace', run: () => workspaceApi.renameWorkspace('w', 'Design'), method: 'PATCH', path: '/workspaces/w', body: { name: 'Design' } },
    { operation: 'renaming a board', run: () => workspaceApi.renameBoard('b', 'Design'), method: 'PATCH', path: '/boards/b', body: { name: 'Design' } },
    { operation: 'saving Liquid Identity', run: () => workspaceApi.setIdentity('w', ['yellow', 'red']), method: 'PATCH', path: '/workspaces/w', body: { pigments: ['yellow', 'red'] } },
    { operation: 'saving the workspace brief', run: () => workspaceApi.setBrief('w', 'Design'), method: 'PATCH', path: '/workspaces/w', body: { brief: 'Design' } },
    { operation: 'saving board instructions', run: () => workspaceApi.setInstructions('b', 'Design'), method: 'PATCH', path: '/boards/b', body: { instructions: 'Design' } },
    { operation: 'deleting a workspace', run: () => workspaceApi.deleteWorkspace('w', 3), method: 'DELETE', path: '/workspaces/w', body: { boardCount: 3 } },
    { operation: 'deleting a board', run: () => workspaceApi.deleteBoard('b'), method: 'DELETE', path: '/boards/b' },
    { operation: 'saving a scene', run: () => workspaceApi.save('b', 4, []), method: 'PUT', path: '/boards/b/scene', body: { revision: 4, scene: [] }, response: { revision: 5 } },
  ]

  it.each(cases)('should call the expected route when $operation', async ({ run, method, path, body, response = {} }) => {
    // Given
    const fetch = vi.fn().mockResolvedValue(Response.json(response))
    vi.stubGlobal('fetch', fetch)

    // When
    await run()

    // Then
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api' + path, {
      method,
      headers: body && { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  })

  it('should reject the workspace list when a nested board is invalid', async () => {
    // Given
    const workspaces = [{ id: 'w', name: 'Design', brief: '', boards: [{ id: 'b', name: 'Board' }] }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(workspaces)))

    // When
    const result = workspaceApi.list()

    // Then
    await expect(result).rejects.toThrow('invalid workspace list')
  })

  it('should reject the save response when the revision is invalid', async () => {
    // Given
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ revision: '5' })))

    // When
    const result = workspaceApi.save('b', 4, [])

    // Then
    await expect(result).rejects.toThrow('invalid board revision')
  })

  it('should load a legacy board when optional fields are absent', async () => {
    // Given
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(savedBoard)))

    // When
    const board = await workspaceApi.board('b')

    // Then
    expect(board).toEqual(savedBoard)
  })

  it('should preserve optional data when a board has images, groups and anchored connections', async () => {
    // Given
    const boardData = {
      ...savedBoard,
      scene: [
        { ...savedBoard.scene[0], groupId: 'group', borderColor: '#112233', showName: false },
        { id: 'image', kind: 'image', x: 150, y: 20, width: 72, height: 48, assetId: 'asset', groupId: 'group', custom: 'future field' },
      ],
      groups: [{ id: 'group', name: 'References' }],
      relationships: [{ id: 'link', kind: 'precedes', fromElementId: 'box', toElementId: 'image', fromSide: 'right', toSide: 'left' }],
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(boardData)))

    // When
    const board = await workspaceApi.board('b')

    // Then
    expect(board).toEqual(boardData)
  })

  it.each([
    { field: 'revision', patch: { revision: -1 } },
    { field: 'element kind', patch: { scene: [{ ...savedBoard.scene[0], kind: 'unknown' }] } },
    { field: 'element dimensions', patch: { scene: [{ ...savedBoard.scene[0], height: 0 }] } },
    { field: 'connector side', patch: { relationships: [{ id: 'link', kind: 'precedes', fromElementId: 'box', toElementId: 'target', fromSide: 'center' }] } },
  ])('should reject the board when the $field is invalid', async ({ patch }) => {
    // Given
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...savedBoard, ...patch })))

    // When
    const board = workspaceApi.board('b')

    // Then
    await expect(board).rejects.toThrow('Mondri received an invalid board from local storage.')
  })

  it('should return the parsed payload when a request succeeds', async () => {
    // Given
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ name: 'Design' })))

    // When
    const result = await workspaceApi.renameBoard('b', 'Design')

    // Then
    expect(result).toEqual({ name: 'Design' })
  })

  it('should report the API message when a workspace delete conflicts with the confirmed count', async () => {
    // Given
    const response = Response.json({ message: 'The board count changed.' }, { status: 409 })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))

    // When
    const result = workspaceApi.deleteWorkspace('w', 3)

    // Then
    await expect(result).rejects.toThrow('The board count changed.')
  })

  it('should report a storage error when the server returns a non-JSON failure', async () => {
    // Given
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })))

    // When
    const result = workspaceApi.list()

    // Then
    await expect(result).rejects.toThrow('Could not reach Mondri’s local storage.')
  })
})

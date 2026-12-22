import { afterEach, describe, expect, it, vi } from 'vitest'
import { workspaceApi } from '../workspaceApi'

afterEach(() => vi.unstubAllGlobals())

describe('Workspace API requests', () => {
  const cases = [
    { operation: 'listing workspaces', run: () => workspaceApi.list(), method: 'GET', path: '/workspaces' },
    { operation: 'opening a board', run: () => workspaceApi.board('b'), method: 'GET', path: '/boards/b' },
    { operation: 'creating a workspace', run: () => workspaceApi.createWorkspace('Design'), method: 'POST', path: '/workspaces', body: { name: 'Design' } },
    { operation: 'creating a board', run: () => workspaceApi.createBoard('w', 'Design'), method: 'POST', path: '/workspaces/w/boards', body: { name: 'Design' } },
    { operation: 'renaming a workspace', run: () => workspaceApi.renameWorkspace('w', 'Design'), method: 'PATCH', path: '/workspaces/w', body: { name: 'Design' } },
    { operation: 'renaming a board', run: () => workspaceApi.renameBoard('b', 'Design'), method: 'PATCH', path: '/boards/b', body: { name: 'Design' } },
    { operation: 'saving Liquid Identity', run: () => workspaceApi.setIdentity('w', ['yellow', 'red']), method: 'PATCH', path: '/workspaces/w', body: { pigments: ['yellow', 'red'] } },
    { operation: 'saving the workspace brief', run: () => workspaceApi.setBrief('w', 'Design'), method: 'PATCH', path: '/workspaces/w', body: { brief: 'Design' } },
    { operation: 'saving board instructions', run: () => workspaceApi.setInstructions('b', 'Design'), method: 'PATCH', path: '/boards/b', body: { instructions: 'Design' } },
    { operation: 'deleting a workspace', run: () => workspaceApi.deleteWorkspace('w', 3), method: 'DELETE', path: '/workspaces/w', body: { boardCount: 3 } },
    { operation: 'deleting a board', run: () => workspaceApi.deleteBoard('b'), method: 'DELETE', path: '/boards/b' },
    { operation: 'saving a scene', run: () => workspaceApi.save('b', 4, []), method: 'PUT', path: '/boards/b/scene', body: { revision: 4, scene: [] } },
  ]

  it.each(cases)('should call the expected route when $operation', async ({ run, method, path, body }) => {
    // Given
    const fetch = vi.fn().mockResolvedValue(Response.json({}))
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

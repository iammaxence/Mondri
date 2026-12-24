import type { BoardGroup, BoardRelationship, BoardScene } from '../../../shared/boardScene'
import type { WorkspacePigment } from '../domain/workspaceIdentity'
import type { Board, BoardSummary, Workspace } from '../domain/workspaceTypes'

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => undefined)
    throw new Error(error?.message ?? 'Could not reach Mondri’s local storage.')
  }
  return response.json()
}

export const workspaceApi = {
  list: () => request<Workspace[]>('/workspaces'),
  createWorkspace: (name: string) => request<Workspace>('/workspaces', 'POST', { name }),
  createBoard: (workspaceId: string, name: string) =>
    request<BoardSummary>(`/workspaces/${workspaceId}/boards`, 'POST', { name }),
  renameWorkspace: (id: string, name: string) => request<{ name: string }>(`/workspaces/${id}`, 'PATCH', { name }),
  renameBoard: (id: string, name: string) => request<{ name: string }>(`/boards/${id}`, 'PATCH', { name }),
  deleteWorkspace: (id: string, boardCount: number) => request(`/workspaces/${id}`, 'DELETE', { boardCount }),
  deleteBoard: (id: string) => request(`/boards/${id}`, 'DELETE'),
  board: (id: string) => request<Board>(`/boards/${id}`),
  save: (id: string, revision: number, scene: BoardScene, groups?: readonly BoardGroup[], relationships?: readonly BoardRelationship[]) =>
    request<{ revision: number }>(`/boards/${id}/scene`, 'PUT', { revision, scene, groups, relationships }),
  setIdentity: (id: string, pigments: readonly WorkspacePigment[]) =>
    request<{ pigments: readonly WorkspacePigment[] }>(`/workspaces/${id}`, 'PATCH', { pigments }),
  setBrief: (id: string, brief: string) => request(`/workspaces/${id}`, 'PATCH', { brief }),
  setInstructions: (id: string, instructions: string) =>
    request(`/boards/${id}`, 'PATCH', { instructions }),
}

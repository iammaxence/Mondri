import { z } from 'zod'
import { request, requestValidated } from '../../../shared/localApi'
import type { BoardGroup, BoardRelationship, BoardScene } from '../../../shared/boardScene'
import type { WorkspacePigment } from '../domain/workspaceIdentity'
import { workspacePigments } from '../domain/workspaceIdentity'
import type { Board, BoardSummary, Workspace } from '../domain/workspaceTypes'
import { boardResponseSchema, boardRevisionResponseSchema, boardSummaryResponseSchema } from './boardResponseSchema'

const workspaceListResponse = z.array(z.looseObject({
  id: z.string().min(1),
  name: z.string(),
  brief: z.string(),
  boards: boardSummaryResponseSchema.array(),
  pigments: z.array(z.enum(workspacePigments.map(pigment => pigment.id))).optional(),
})) satisfies z.ZodType<Workspace[]>

export async function reserveBoardIds(count: number) {
  const schema = z.object({ ids: z.array(z.uuid()).length(count).refine(ids => new Set(ids).size === count) })
  return (await requestValidated('/board-ids', schema, 'Invalid board identifiers.', 'POST', { count })).ids
}

export const workspaceApi = {
  list: (): Promise<Workspace[]> => requestValidated('/workspaces', workspaceListResponse, 'Mondri received an invalid workspace list from local storage.'),
  createWorkspace: (name: string) => request<Workspace>('/workspaces', 'POST', { name }),
  createBoard: (workspaceId: string, name: string) =>
    request<BoardSummary>(`/workspaces/${workspaceId}/boards`, 'POST', { name }),
  renameWorkspace: (id: string, name: string) => request<{ name: string }>(`/workspaces/${id}`, 'PATCH', { name }),
  renameBoard: (id: string, name: string) => request<{ name: string }>(`/boards/${id}`, 'PATCH', { name }),
  deleteWorkspace: (id: string, boardCount: number) => request(`/workspaces/${id}`, 'DELETE', { boardCount }),
  deleteBoard: (id: string) => request(`/boards/${id}`, 'DELETE'),
  board: (id: string): Promise<Board> =>
    requestValidated(`/boards/${id}`, boardResponseSchema, 'Mondri received an invalid board from local storage.'),
  save: (id: string, revision: number, scene: BoardScene, groups?: readonly BoardGroup[], relationships?: readonly BoardRelationship[]) =>
    requestValidated(`/boards/${id}/scene`, boardRevisionResponseSchema, 'Mondri received an invalid board revision from local storage.',
      'PUT', { revision, scene, groups, relationships }),
  setIdentity: (id: string, pigments: readonly WorkspacePigment[]) =>
    request<{ pigments: readonly WorkspacePigment[] }>(`/workspaces/${id}`, 'PATCH', { pigments }),
  setBrief: (id: string, brief: string) => request(`/workspaces/${id}`, 'PATCH', { brief }),
  setInstructions: (id: string, instructions: string) =>
    request(`/boards/${id}`, 'PATCH', { instructions }),
}

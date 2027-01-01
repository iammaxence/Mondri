import { z } from 'zod'
import { requestValidated } from '../../../shared/localApi'

const summary = z.object({
  name: z.string(), elements: z.int().nonnegative(), connections: z.int().nonnegative(), images: z.int().nonnegative(),
  instructions: z.string(),
})
const importedBoard = z.object({
  id: z.string().min(1), workspaceId: z.string().min(1), name: z.string(), instructions: z.string(),
})
export type ImportSummary = z.infer<typeof summary>
export type ImportedBoard = z.infer<typeof importedBoard>
const importPath = (workspaceId: string) => `/workspaces/${encodeURIComponent(workspaceId)}/board-import`
const zipBody = (file: Blob) => file.slice(0, file.size, 'application/zip')

export const boardTransferApi = {
  inspect: (workspaceId: string, file: Blob) =>
    requestValidated(importPath(workspaceId) + '/preview', summary, 'Invalid import summary.', 'POST', zipBody(file)),
  import: (workspaceId: string, file: File, applyInstructions: boolean) =>
    requestValidated(importPath(workspaceId) + (applyInstructions ? '?applyInstructions=true' : ''),
      importedBoard, 'Invalid import response.', 'POST', zipBody(file)),
}

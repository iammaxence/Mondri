import type { BoardSummary, Workspace } from './workspaceTypes'

export type FinderResult =
  | { kind: 'workspace'; entry: Workspace }
  | { kind: 'board'; entry: BoardSummary; workspaceName: string }

export function findEntries(workspaces: readonly Workspace[], query: string): FinderResult[] {
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
  return [
    ...workspaces.filter(workspace => match(workspace.name)).map(entry => ({ kind: 'workspace' as const, entry })),
    ...workspaces.flatMap(workspace =>
      workspace.boards
        .filter(board => match(board.name) || match(workspace.name))
        .map(entry => ({ kind: 'board' as const, entry, workspaceName: workspace.name })),
    ),
  ]
}

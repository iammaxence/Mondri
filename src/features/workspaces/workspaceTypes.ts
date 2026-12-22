import type { BoardScene } from '../../shared/boardScene'

export type BoardSummary = Readonly<{ id: string; workspaceId: string; name: string; instructions: string }>
export type Workspace = Readonly<{ id: string; name: string; brief: string; boards: readonly BoardSummary[] }>
export type Board = BoardSummary & Readonly<{ revision: number; scene: BoardScene }>

export type DialogMode = 'workspace' | 'board' | 'finder' | 'brief' | 'instructions' | 'delete'
export type WorkspaceEntry =
  | { kind: 'workspace'; entry: Workspace }
  | { kind: 'board'; entry: BoardSummary }

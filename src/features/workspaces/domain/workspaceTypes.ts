import type { BoardGroup, BoardRelationship, BoardScene } from '../../../shared/boardScene'
import type { WorkspacePigment } from './workspaceIdentity'

export type BoardSummary = Readonly<{ id: string; workspaceId: string; name: string; instructions: string }>
export type Workspace = Readonly<{ id: string; name: string; brief: string; boards: readonly BoardSummary[]; pigments?: readonly WorkspacePigment[] }>
export type Board = BoardSummary & Readonly<{
  revision: number; scene: BoardScene; groups?: readonly BoardGroup[]; relationships?: readonly BoardRelationship[]
  importedInstructions?: readonly string[]
}>

export type DialogMode = 'workspace' | 'board' | 'finder' | 'brief' | 'instructions' | 'delete' | 'identity'
export type WorkspaceEntry =
  | { kind: 'workspace'; entry: Workspace }
  | { kind: 'board'; entry: BoardSummary }

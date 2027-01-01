import { computed, ref, shallowRef } from 'vue'
import type { BoardGroup, BoardRelationship, BoardScene } from '../../../shared/boardScene'
import { workspaceApi } from '../services/workspaceApi'
import type { WorkspacePigment } from '../domain/workspaceIdentity'
import type { Board, BoardSummary, WorkspaceEntry, Workspace } from '../domain/workspaceTypes'

type Recent = { workspaceId?: string; boards: Record<string, string> }
const preferenceKey = 'mondri.recent'
const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.'

function readRecent(): Recent {
  try {
    const value = JSON.parse(localStorage.getItem(preferenceKey) ?? 'null')
    if (value && typeof value.boards === 'object' && value.boards) {
      return value
    }
  } catch {
    // Navigation still works when browser preferences are unavailable.
  }
  return { boards: {} }
}

export function useWorkspaces() {
  const catalog = shallowRef<readonly Workspace[]>([])
  const activeBoard = shallowRef<Board>()
  const activeWorkspace = computed(() => catalog.value.find(workspace => workspace.id === activeBoard.value?.workspaceId))
  const loading = ref(true)
  const switching = ref(false)
  const error = ref('')
  const saveError = ref('')
  const recent = readRecent()
  let draft: Pick<Board, 'scene' | 'groups' | 'relationships'> | undefined
  let saveRequest: Promise<boolean> | undefined

  async function drainSaves() {
    while (draft && activeBoard.value) {
      const pending = draft
      const { scene, groups, relationships } = pending
      const board = activeBoard.value
      try {
        const { revision } = await workspaceApi.save(board.id, board.revision, scene, groups, relationships)
        activeBoard.value = { ...activeBoard.value!, revision, ...pending }
        if (draft === pending) {
          draft = undefined
        }
      } catch (problem) {
        saveError.value = message(problem)
        return false
      }
    }
    return true
  }

  function flush() {
    if (!draft) {
      return Promise.resolve(true)
    }
    if (!saveRequest) {
      saveError.value = ''
      saveRequest = drainSaves().finally(() => { saveRequest = undefined })
    }
    return saveRequest
  }

  function editBoard(scene: BoardScene, groups?: readonly BoardGroup[], relationships?: readonly BoardRelationship[]) {
    if (!activeBoard.value) {
      return
    }
    draft = { scene, groups, relationships }
    if (!saveError.value) {
      void flush()
    }
  }

  function persistRecent() {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(recent))
    } catch {
      // Board contents are stored by the API.
    }
  }

  function activateBoard(board: Board) {
    activeBoard.value = board
    recent.workspaceId = board.workspaceId
    recent.boards[board.workspaceId] = board.id
    persistRecent()
  }

  async function loadBoard(id: string) {
    activateBoard(await workspaceApi.board(id))
  }

  function lastBoard(workspace: Workspace) {
    return workspace.boards.find(board => board.id === recent.boards[workspace.id]) ?? workspace.boards[0]
  }

  async function initialize() {
    loading.value = true
    error.value = ''
    try {
      catalog.value = await workspaceApi.list()
      const workspace = catalog.value.find(item => item.id === recent.workspaceId && item.boards.length)
        ?? catalog.value.find(item => item.boards.length)
      const board = workspace && lastBoard(workspace)
      if (board) {
        await loadBoard(board.id)
      }
    } catch (problem) {
      error.value = message(problem)
    } finally {
      loading.value = false
    }
  }

  async function navigate(action: () => Promise<void>, flushBefore = true) {
    if (switching.value || loading.value) {
      return false
    }
    switching.value = true
    error.value = ''
    try {
      if (flushBefore && !await flush()) {
        return false
      }
      await action()
      return true
    } catch (problem) {
      error.value = message(problem)
      return false
    } finally {
      switching.value = false
    }
  }

  function openBoard(board: BoardSummary) {
    if (board.id === activeBoard.value?.id) {
      return Promise.resolve(true)
    }
    return navigate(() => loadBoard(board.id))
  }

  function openWorkspace(workspace: Workspace) {
    const board = lastBoard(workspace)
    return board ? openBoard(board) : Promise.resolve(false)
  }

  function createWorkspace(name: string) {
    return navigate(async () => {
      const workspace = await workspaceApi.createWorkspace(name)
      catalog.value = [...catalog.value, workspace]
      activateBoard({ ...workspace.boards[0]!, revision: 0, scene: [] })
    })
  }

  function updateWorkspace(id: string, update: (workspace: Workspace) => Workspace) {
    catalog.value = catalog.value.map(workspace => workspace.id === id ? update(workspace) : workspace)
  }

  function createBoard(workspaceId: string, name: string) {
    return navigate(async () => {
      const board = await workspaceApi.createBoard(workspaceId, name)
      updateWorkspace(workspaceId, current => ({ ...current, boards: [...current.boards, board] }))
      activateBoard({ ...board, revision: 0, scene: [] })
    })
  }

  function importBoard(create: () => Promise<BoardSummary>) {
    return navigate(async () => {
      const board = await create()
      updateWorkspace(board.workspaceId, current => ({ ...current, boards: [...current.boards, board] }))
      try {
        await loadBoard(board.id)
      } catch (problem) {
        error.value = `The board was imported but could not be opened. ${message(problem)}`
      }
    })
  }

  function renameEntry(target: WorkspaceEntry, name: string) {
    return navigate(async () => {
      if (target.kind === 'workspace') {
        const updated = await workspaceApi.renameWorkspace(target.entry.id, name)
        updateWorkspace(target.entry.id, workspace => ({ ...workspace, name: updated.name }))
      } else {
        const { id, workspaceId } = target.entry
        const updated = await workspaceApi.renameBoard(id, name)
        updateWorkspace(workspaceId, workspace => ({
          ...workspace,
          boards: workspace.boards.map(board => board.id === id ? { ...board, name: updated.name } : board),
        }))
        if (activeBoard.value?.id === id) {
          activeBoard.value = { ...activeBoard.value, name: updated.name }
        }
      }
    }, false)
  }

  function deleteEntry(target: WorkspaceEntry) {
    return navigate(async () => {
      const board = activeBoard.value
      const removesActive = board && (target.kind === 'workspace'
        ? target.entry.id === board.workspaceId
        : target.entry.id === board.id)
      if (removesActive) {
        await saveRequest
      }

      if (target.kind === 'workspace') {
        const { id, boards } = target.entry
        try {
          await workspaceApi.deleteWorkspace(id, boards.length)
        } catch (problem) {
          catalog.value = await workspaceApi.list().catch(() => catalog.value)
          throw problem
        }
        catalog.value = catalog.value.filter(workspace => workspace.id !== id)
        delete recent.boards[id]
        if (recent.workspaceId === id) {
          recent.workspaceId = undefined
        }
      } else {
        const { id, workspaceId } = target.entry
        await workspaceApi.deleteBoard(id)
        updateWorkspace(workspaceId, current => ({
          ...current, boards: current.boards.filter(item => item.id !== id),
        }))
        if (recent.boards[workspaceId] === id) {
          delete recent.boards[workspaceId]
        }
      }
      persistRecent()

      if (!removesActive) {
        return
      }

      draft = undefined
      saveError.value = ''
      activeBoard.value = undefined
      const workspace = catalog.value.find(item => item.id === board.workspaceId && item.boards.length)
        ?? catalog.value.find(item => item.boards.length)
      const next = workspace && lastBoard(workspace)
      if (next) {
        try {
          await loadBoard(next.id)
        } catch (problem) {
          error.value = message(problem)
        }
      }
    }, false)
  }

  function updateIdentity(workspaceId: string, pigments: readonly WorkspacePigment[]) {
    return navigate(async () => {
      const updated = await workspaceApi.setIdentity(workspaceId, pigments)
      updateWorkspace(workspaceId, workspace => ({ ...workspace, pigments: updated.pigments }))
    }, false)
  }

  async function updateContext(kind: 'brief' | 'instructions', text: string) {
    const board = activeBoard.value
    if (!board) {
      return false
    }
    return navigate(async () => {
      if (kind === 'brief') {
        await workspaceApi.setBrief(board.workspaceId, text)
        updateWorkspace(board.workspaceId, current => ({ ...current, brief: text }))
      } else {
        await workspaceApi.setInstructions(board.id, text)
        activeBoard.value = { ...activeBoard.value!, instructions: text }
        updateWorkspace(board.workspaceId, current => ({
          ...current,
          boards: current.boards.map(item => item.id === board.id ? { ...item, instructions: text } : item),
        }))
      }
    })
  }

  return {
    catalog, activeWorkspace, activeBoard, loading, switching, error, saveError,
    initialize, openWorkspace, openBoard, createWorkspace, createBoard, importBoard, updateContext, updateIdentity, renameEntry, deleteEntry, editBoard, flush,
  }
}

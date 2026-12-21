import { computed, ref, shallowRef } from 'vue'
import type { BoardScene } from '../../shared/boardScene'
import { workspaceApi } from './workspaceApi'
import type { Board, BoardSummary, Workspace } from './workspaceTypes'

type Recent = { workspaceId?: string; boards: Record<string, string> }
const preferenceKey = 'mondri.recent'
const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.'

function readRecent(): Recent {
  try {
    const value = JSON.parse(localStorage.getItem(preferenceKey) ?? 'null')
    if (value && typeof value.boards === 'object' && value.boards) return value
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
  let draft: BoardScene | undefined
  let saveRequest: Promise<boolean> | undefined

  async function drainSaves() {
    while (draft && activeBoard.value) {
      const scene = draft
      const board = activeBoard.value
      try {
        const { revision } = await workspaceApi.save(board.id, board.revision, scene)
        activeBoard.value = { ...activeBoard.value!, revision, scene }
        if (draft === scene) draft = undefined
      } catch (problem) {
        saveError.value = message(problem)
        return false
      }
    }
    return true
  }

  function flush() {
    if (!draft) return Promise.resolve(true)
    if (!saveRequest) {
      saveError.value = ''
      saveRequest = drainSaves().finally(() => { saveRequest = undefined })
    }
    return saveRequest
  }

  function editBoard(scene: BoardScene) {
    if (!activeBoard.value) return
    draft = scene
    if (!saveError.value) void flush()
  }

  function activateBoard(board: Board) {
    activeBoard.value = board
    recent.workspaceId = board.workspaceId
    recent.boards[board.workspaceId] = board.id
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(recent))
    } catch {
      // Board contents are stored by the API.
    }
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
      const workspace = catalog.value.find(item => item.id === recent.workspaceId) ?? catalog.value[0]
      const board = workspace && lastBoard(workspace)
      if (board) await loadBoard(board.id)
    } catch (problem) {
      error.value = message(problem)
    } finally {
      loading.value = false
    }
  }

  async function navigate(action: () => Promise<void>) {
    if (switching.value || loading.value) return false
    switching.value = true
    error.value = ''
    try {
      if (!await flush()) return false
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
    if (board.id === activeBoard.value?.id) return Promise.resolve(true)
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

  async function updateContext(kind: 'brief' | 'instructions', text: string) {
    const board = activeBoard.value
    if (!board) return false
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
    initialize, openWorkspace, openBoard, createWorkspace, createBoard, updateContext, editBoard, flush,
  }
}

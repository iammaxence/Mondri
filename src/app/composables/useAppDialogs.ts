import { computed, ref } from 'vue'
import type { DialogMode, FinderResult, WorkspaceEntry, WorkspacePigment, useWorkspaces } from '../../features/workspaces'

type WorkspaceActions = Pick<ReturnType<typeof useWorkspaces>,
  'catalog' | 'activeWorkspace' | 'activeBoard' | 'loading' | 'switching' | 'error' | 'saveError' |
  'openWorkspace' | 'openBoard' | 'createWorkspace' | 'createBoard' | 'updateContext' | 'updateIdentity' | 'deleteEntry'
>

export function useAppDialogs({
  catalog, activeWorkspace, activeBoard, loading, switching, error, saveError,
  openWorkspace, openBoard, createWorkspace, createBoard, updateContext, updateIdentity, deleteEntry,
}: WorkspaceActions, {
  forgetBoardSession, revealWorkspace,
}: {
  forgetBoardSession: (id: string) => void
  revealWorkspace: (id: string) => Promise<void>
}) {
  const dialog = ref<{ mode: DialogMode; text: string; workspaceId?: string; deletion?: WorkspaceEntry }>()

  const importOpen = ref(false)
  const hasOpenDialog = computed(() => Boolean(dialog.value || importOpen.value))

  function closeDialog() {
    dialog.value = undefined
  }

  function openImport() {
    error.value = ''
    importOpen.value = true
  }

  function closeImport() {
    importOpen.value = false
  }

  const dialogWorkspace = computed(() => catalog.value.find(item => item.id === dialog.value?.workspaceId))

  const dialogError = computed(() => dialog.value?.mode === 'delete' || dialog.value?.mode === 'identity'
    ? error.value : saveError.value || error.value)

  const deletion = computed(() => {
    const target = dialog.value?.deletion
    if (target?.kind !== 'workspace') {
      return target
    }

    const workspace = catalog.value.find(item => item.id === target.entry.id)
    return workspace ? { kind: 'workspace' as const, entry: workspace } : target
  })

  function requestDelete(target: WorkspaceEntry) {
    if (dialog.value || loading.value || switching.value) {
      return
    }

    error.value = ''
    dialog.value = { mode: 'delete', text: '', deletion: target }
  }

  async function confirmDelete() {
    const target = deletion.value
    if (!target || !await deleteEntry(target)) {
      return
    }

    if (target.kind === 'workspace') {
      target.entry.boards.forEach(board => forgetBoardSession(board.id))
    } else {
      forgetBoardSession(target.entry.id)
    }
    closeDialog()
  }

  function openDialog(mode: DialogMode, workspaceId?: string) {
    if (dialog.value || loading.value || switching.value) {
      return
    }
    error.value = ''
    const text = mode === 'brief' ? activeWorkspace.value?.brief
      : mode === 'instructions' ? activeBoard.value?.instructions : ''
    dialog.value = { mode, text: text ?? '', workspaceId }
  }

  async function submitDialog(text: string) {
    if (!dialog.value) {
      return
    }
    const { mode, workspaceId } = dialog.value
    const success = mode === 'workspace' ? await createWorkspace(text)
      : mode === 'board' && workspaceId ? await createBoard(workspaceId, text)
      : mode === 'brief' || mode === 'instructions' ? await updateContext(mode, text) : false
    if (success) {
      closeDialog()
    }
  }

  async function saveIdentity(pigments: readonly WorkspacePigment[]) {
    if (dialog.value?.mode !== 'identity' || !dialog.value.workspaceId) {
      return
    }

    if (await updateIdentity(dialog.value.workspaceId, pigments)) {
      closeDialog()
    }
  }

  async function openResult(result: FinderResult) {
    if (result.kind === 'workspace' && !result.entry.boards.length) {
      closeDialog()
      await revealWorkspace(result.entry.id)
      return
    }
    const success = result.kind === 'workspace' ? await openWorkspace(result.entry) : await openBoard(result.entry)
    if (success) {
      closeDialog()
    }
  }

  return {
    dialog, dialogWorkspace, dialogError, deletion, importOpen, hasOpenDialog,
    openDialog, closeDialog, submitDialog, openResult, requestDelete, confirmDelete, saveIdentity, openImport, closeImport,
  }
}

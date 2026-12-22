<script setup lang="ts">
import { PanelLeft, Search } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { BoardEditor, defaultPencilStyle } from '../features/board-editor'
import type { BoardOffset } from '../features/board-editor'
import { WorkspaceDialog, WorkspaceSidebar, useWorkspaces } from '../features/workspaces'
import type { WorkspaceEntry, DialogMode, FinderResult } from '../features/workspaces'

const {
  catalog, activeWorkspace, activeBoard, loading, switching, error, saveError,
  initialize, openWorkspace, openBoard, createWorkspace, createBoard, updateContext, renameEntry, deleteEntry, editBoard, flush,
} = useWorkspaces()
const sidebarOpen = ref(true)
const revealWorkspaceId = ref<string>()
const pencilStyle = ref(defaultPencilStyle)
const boardOffsets = new Map<string, BoardOffset>()
const dialog = ref<{ mode: DialogMode; text: string; workspaceId?: string; deletion?: WorkspaceEntry }>()

const deletion = computed(() => {
  const target = dialog.value?.deletion
  if (target?.kind !== 'workspace') return target

  const workspace = catalog.value.find(item => item.id === target.entry.id)
  return workspace ? { kind: 'workspace' as const, entry: workspace } : target
})

function requestDelete(target: WorkspaceEntry) {
  if (dialog.value || loading.value || switching.value) return

  error.value = ''
  dialog.value = { mode: 'delete', text: '', deletion: target }
}

async function confirmDelete() {
  const target = deletion.value
  if (!target || !await deleteEntry(target)) return

  if (target.kind === 'workspace') {
    target.entry.boards.forEach(board => boardOffsets.delete(board.id))
  } else {
    boardOffsets.delete(target.entry.id)
  }
  dialog.value = undefined
}

function openDialog(mode: DialogMode, workspaceId?: string) {
  if (dialog.value || loading.value || switching.value) return
  error.value = ''
  const text = mode === 'brief' ? activeWorkspace.value?.brief
    : mode === 'instructions' ? activeBoard.value?.instructions : ''
  dialog.value = { mode, text: text ?? '', workspaceId }
}

async function submitDialog(text: string) {
  if (!dialog.value) return
  const { mode, workspaceId } = dialog.value
  const success = mode === 'workspace' ? await createWorkspace(text)
    : mode === 'board' && workspaceId ? await createBoard(workspaceId, text)
    : mode === 'brief' || mode === 'instructions' ? await updateContext(mode, text) : false
  if (success) dialog.value = undefined
}

async function openResult(result: FinderResult) {
  if (result.kind === 'workspace' && !result.entry.boards.length) {
    sidebarOpen.value = true
    revealWorkspaceId.value = result.entry.id
    dialog.value = undefined
    await nextTick()
    revealWorkspaceId.value = undefined
    return
  }
  const success = result.kind === 'workspace' ? await openWorkspace(result.entry) : await openBoard(result.entry)
  if (success) dialog.value = undefined
}

function adjacent<T extends { id: string }>(entries: readonly T[], activeId: string | undefined, direction: number): T | undefined {
  const index = entries.findIndex(entry => entry.id === activeId)
  if (index < 0) return entries[0]
  return entries[(index + direction + entries.length) % entries.length]
}

function cycleWorkspace(direction: number) {
  const workspace = adjacent(catalog.value.filter(item => item.boards.length), activeWorkspace.value?.id, direction)
  if (workspace) void openWorkspace(workspace)
}

function cycleBoard(direction: number) {
  const board = adjacent(activeWorkspace.value?.boards ?? [], activeBoard.value?.id, direction)
  if (board) void openBoard(board)
}

const shortcuts: Record<string, () => void> = {
  w: () => openDialog('workspace'),
  k: () => openDialog('finder'),
  arrowup: () => cycleWorkspace(-1),
  arrowdown: () => cycleWorkspace(1),
  arrowleft: () => cycleBoard(-1),
  arrowright: () => cycleBoard(1),
}

function handleShortcut(event: KeyboardEvent) {
  if (
    loading.value || switching.value || dialog.value || event.defaultPrevented || event.isComposing ||
    event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey
  ) return

  const target = event.target
  if (target instanceof HTMLElement && (
    target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')
  )) return

  const action = shortcuts[event.key.toLowerCase()]
  if (!action) return
  event.preventDefault()
  action()
}

onMounted(() => {
  document.addEventListener('keydown', handleShortcut)
  void initialize()
})

onUnmounted(() => document.removeEventListener('keydown', handleShortcut))
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <button
        v-if="!loading"
        type="button"
        aria-label="Toggle sidebar"
        :aria-expanded="sidebarOpen"
        @click="sidebarOpen = !sidebarOpen"
      >
        <PanelLeft
          :size="18"
          aria-hidden="true"
        />
      </button>
      <h1>Mondri</h1>
      <span
        v-if="activeWorkspace && activeBoard"
        class="current-board"
      >{{ activeWorkspace.name }} / {{ activeBoard.name }}</span>
      <div class="header-actions">
        <button
          type="button"
          :disabled="loading || switching"
          aria-keyshortcuts="Alt+Shift+K"
          title="Find · Alt+Shift+K"
          @click="openDialog('finder')"
        >
          <Search
            :size="16"
            aria-hidden="true"
          />
          Find
        </button>
      </div>
    </header>
    <div
      class="app-content"
      :class="{ 'has-sidebar': sidebarOpen && !loading }"
    >
      <WorkspaceSidebar
        v-if="sidebarOpen && !loading"
        :workspaces="catalog"
        :workspace-id="activeWorkspace?.id"
        :board-id="activeBoard?.id"
        :reveal-workspace-id="revealWorkspaceId"
        :rename-entry="renameEntry"
        @board="!dialog && openBoard($event)"
        @new-workspace="openDialog('workspace')"
        @new-board="openDialog('board', $event)"
        @brief="openDialog('brief')"
        @instructions="openDialog('instructions')"
        @request-delete="requestDelete"
      />
      <main
        class="app-board"
        :inert="switching"
      >
        <BoardEditor
          v-if="activeBoard"
          :key="activeBoard.id"
          v-model:pencil-style="pencilStyle"
          :initial-shapes="activeBoard.scene"
          :initial-offset="boardOffsets.get(activeBoard.id)"
          @edit="editBoard"
          @viewport-move="boardOffsets.set(activeBoard.id, $event)"
        />
        <p
          v-else
          class="empty-board"
        >
          {{ loading ? 'Loading workspaces…' : catalog.length ? 'Open or add a board in a workspace.' : 'Create a workspace to open your first board.' }}
        </p>
      </main>
    </div>
    <div
      v-if="(error || saveError) && !dialog"
      class="notice"
      role="alert"
    >
      {{ saveError || error }}
      <button
        v-if="saveError"
        type="button"
        @click="flush"
      >
        Retry save
      </button>
      <button
        v-else-if="!activeBoard"
        type="button"
        @click="initialize"
      >
        Retry
      </button>
    </div>
    <WorkspaceDialog
      v-if="dialog"
      :key="dialog.mode"
      :mode="dialog.mode"
      :workspaces="catalog"
      :current-text="dialog.text"
      :workspace-name="catalog.find(item => item.id === dialog?.workspaceId)?.name"
      :deletion="deletion"
      :busy="switching"
      :error="dialog.mode === 'delete' ? error : saveError || error"
      @close="dialog = undefined"
      @submit="submitDialog"
      @open="openResult"
      @confirm-delete="confirmDelete"
    />
  </div>
</template>

<style scoped lang="scss">
.app-shell {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  block-size: 100dvh;
}

.app-header {
  display: flex;
  align-items: center;
  gap: 10px;
  min-inline-size: 0;
  padding: 8px 12px;
  border-block-end: 1px solid var(--color-border);
  background: var(--color-surface);

  h1 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    letter-spacing: -0.035em;
  }
}

button {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: inherit;
  font: inherit;
  font-size: 0.8rem;

  &:enabled {
    cursor: pointer;
  }
}

.current-board {
  min-inline-size: 0;
  overflow: hidden;
  color: #58635c;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.875rem;
}

.header-actions {
  display: flex;
  gap: 6px;
  margin-inline-start: auto;
}

.app-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-block-size: 0;

  &.has-sidebar {
    grid-template-columns: min(14rem, 42vw) minmax(0, 1fr);
  }
}

.app-board {
  min-inline-size: 0;
  overflow: hidden;
}

.empty-board {
  display: grid;
  place-items: center;
  block-size: 100%;
  margin: 0;
  padding: 16px;
  text-align: center;
}

.notice {
  position: fixed;
  inset: auto 16px 16px auto;
  z-index: 5;
  max-inline-size: min(26rem, calc(100vw - 32px));
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
  color: #a32e2e;
}
</style>

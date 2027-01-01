<script setup lang="ts">
import { Download, Group, PanelLeft, Search, Upload } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { BoardEditor, defaultPencilStyle, defaultTextStyle, renderBoardPreview } from '../features/board-editor'
import { BoardImportDialog, boardTransferApi, exportBoardArchive } from '../features/board-transfer'
import type { BoardHistory, BoardOffset } from '../features/board-editor'
import { WorkspaceDialog, WorkspaceSidebar, reserveBoardIds, useWorkspaces, workspaceIdentityTokens } from '../features/workspaces'
import { useAppDialogs } from './composables/useAppDialogs'

const workspaces = useWorkspaces()
const {
  catalog, activeWorkspace, activeBoard, loading, switching, error, saveError,
  initialize, openWorkspace, openBoard, importBoard, renameEntry, editBoard, flush,
} = workspaces
const shell = useTemplateRef<HTMLElement>('shell')
const exporting = ref(false)

async function exportCurrentBoard() {
  const id = activeBoard.value?.id
  const host = shell.value
  if (!id || !host || exporting.value) {
    return
  }
  exporting.value = true
  error.value = ''
  try {
    if (!await flush() || activeBoard.value?.id !== id) {
      return
    }
    const board = activeBoard.value
    const archive = await exportBoardArchive(board, activeWorkspace.value?.brief ?? '',
      images => renderBoardPreview(board.scene, board.relationships ?? [], images, host))
    await boardTransferApi.inspect(board.workspaceId, archive)
    const url = URL.createObjectURL(archive)
    const download = document.createElement('a')
    download.href = url
    download.download = (board.name.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[.-]+|[.-]+$/g, '') || 'mondri-board') + '.zip'
    download.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (problem) {
    error.value = problem instanceof Error ? problem.message : 'Mondri could not export this board.'
  } finally {
    exporting.value = false
  }
}
const identityTokens = computed(() => workspaceIdentityTokens(activeWorkspace.value?.pigments))
const groupsOpen = ref(false)
const groupsToggle = useTemplateRef<HTMLButtonElement>('groupsToggle')

function closeGroups() {
  groupsOpen.value = false
  groupsToggle.value?.focus()
}

const sidebarOpen = ref(true)
const revealWorkspaceId = ref<string>()
const pencilStyle = ref(defaultPencilStyle)
const textStyle = ref(defaultTextStyle)
const boardOffsets = new Map<string, BoardOffset>()
const boardZoomLevels = new Map<string, number>()
const boardHistories = new Map<string, BoardHistory>()

function forgetBoardSession(id: string) {
  boardOffsets.delete(id)
  boardZoomLevels.delete(id)
  boardHistories.delete(id)
}
const {
  dialog, dialogWorkspace, dialogError, deletion, importOpen, hasOpenDialog,
  openDialog, closeDialog, submitDialog, openResult, requestDelete, confirmDelete, saveIdentity, openImport, closeImport,
} = useAppDialogs(workspaces, {
  forgetBoardSession,
  async revealWorkspace(id) {
    sidebarOpen.value = true
    revealWorkspaceId.value = id
    await nextTick()
    revealWorkspaceId.value = undefined
  },
})

function adjacent<T extends { id: string }>(entries: readonly T[], activeId: string | undefined, direction: number): T | undefined {
  const index = entries.findIndex(entry => entry.id === activeId)
  if (index < 0) {
    return entries[0]
  }
  return entries[(index + direction + entries.length) % entries.length]
}

function cycleWorkspace(direction: number) {
  const workspace = adjacent(catalog.value.filter(item => item.boards.length), activeWorkspace.value?.id, direction)
  if (workspace) {
    void openWorkspace(workspace)
  }
}

function cycleBoard(direction: number) {
  const board = adjacent(activeWorkspace.value?.boards ?? [], activeBoard.value?.id, direction)
  if (board) {
    void openBoard(board)
  }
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
    loading.value || switching.value || hasOpenDialog.value || event.defaultPrevented || event.isComposing ||
    event.repeat || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey
  ) {
    return
  }

  const target = event.target
  if (target instanceof HTMLElement && (
    target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')
  )) {
    return
  }

  const action = shortcuts[event.key.toLowerCase()]
  if (!action) {
    return
  }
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
  <div
    ref="shell"
    class="app-shell"
    data-workspace-identity
    :style="identityTokens"
    :class="{ 'has-sidebar': sidebarOpen && !loading }"
  >
    <header class="app-header">
      <div class="brand">
        <span
          class="brand-mark"
          aria-hidden="true"
        />
        <h1>Mondri</h1>
        <button
          v-if="!loading"
          class="sidebar-toggle"
          type="button"
          aria-label="Toggle sidebar"
          :aria-expanded="sidebarOpen"
          @click="sidebarOpen = !sidebarOpen"
        >
          <PanelLeft aria-hidden="true" />
        </button>
      </div>
      <div
        v-if="activeWorkspace && activeBoard"
        class="current-board"
        :title="activeWorkspace.name + ' / ' + activeBoard.name"
      >
        <span>{{ activeWorkspace.name }}</span><span class="board-separator">{{ ' / ' }}</span><strong>{{ activeBoard.name }}</strong>
      </div>
      <div class="header-actions">
        <span
          class="header-pigments"
          aria-hidden="true"
        />
        <button
          v-if="catalog.length"
          class="transfer-button"
          type="button"
          aria-label="Import board"
          title="Import board"
          :disabled="loading || switching"
          @click="openImport"
        >
          <Upload aria-hidden="true" />
          <span>Import</span>
        </button>
        <button
          v-if="activeBoard"
          class="transfer-button"
          type="button"
          aria-label="Export for an LLM"
          title="Export for an LLM"
          :disabled="switching || exporting"
          @click="exportCurrentBoard"
        >
          <Download aria-hidden="true" />
          <span>{{ exporting ? 'Exporting…' : 'Export for LLM' }}</span>
        </button>
        <button
          v-if="activeBoard"
          ref="groupsToggle"
          class="groups-toggle"
          type="button"
          :aria-expanded="groupsOpen"
          :aria-controls="groupsOpen ? 'board-groups-panel' : undefined"
          :disabled="switching"
          @click="groupsOpen = !groupsOpen"
        >
          <Group aria-hidden="true" />
          Groups
        </button>
        <button
          class="find-button"
          type="button"
          aria-label="Find"
          :disabled="loading || switching"
          aria-keyshortcuts="Alt+Shift+K"
          title="Find · Alt+Shift+K"
          @click="openDialog('finder')"
        >
          <Search aria-hidden="true" />
          Find
          <kbd aria-hidden="true">Alt Shift K</kbd>
        </button>
      </div>
    </header>
    <div class="app-content">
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
        @edit-identity="openDialog('identity', $event)"
      />
      <main
        class="app-board"
        :inert="switching || undefined"
      >
        <BoardEditor
          v-if="activeBoard"
          :key="activeBoard.id"
          v-model:pencil-style="pencilStyle"
          v-model:text-style="textStyle"
          :initial-shapes="activeBoard.scene"
          :initial-groups="activeBoard.groups"
          :initial-relationships="activeBoard.relationships"
          :initial-history="boardHistories.get(activeBoard.id)"
          :groups-open="groupsOpen"
          :initial-offset="boardOffsets.get(activeBoard.id)"
          :initial-zoom="boardZoomLevels.get(activeBoard.id)"
          :reserve-ids="reserveBoardIds"
          @close-groups="closeGroups"
          @edit="editBoard"
          @history-change="boardHistories.set(activeBoard.id, $event)"
          @viewport-move="boardOffsets.set(activeBoard.id, $event)"
          @viewport-zoom="boardZoomLevels.set(activeBoard.id, $event)"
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
      :workspace-name="dialogWorkspace?.name"
      :identity-pigments="dialogWorkspace?.pigments"
      :identity-seed="dialogWorkspace?.id"
      :deletion="deletion"
      :busy="switching"
      :error="dialogError"
      @close="closeDialog"
      @submit="submitDialog"
      @open="openResult"
      @confirm-delete="confirmDelete"
      @save-identity="saveIdentity"
    />
    <BoardImportDialog
      v-if="importOpen"
      :workspaces="catalog"
      :initial-workspace-id="activeWorkspace?.id"
      :commit="importBoard"
      :save-error="saveError || error"
      @close="closeImport"
    />
  </div>
</template>

<style scoped lang="scss">
@use './styles/abstracts';
@use './styles/components/controls';
@use './styles/components/liquid';

.app-shell {
  --sidebar-inline: clamp(var(--size-sidebar-min), var(--size-sidebar-ideal), var(--size-sidebar-max));

  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  block-size: 100dvh;

  @include abstracts.at-most(compact) {
    --sidebar-inline: min(45vw, var(--size-sidebar-min));
  }
}

.app-header {
  position: relative;
  z-index: var(--layer-navigation);
  display: flex;
  align-items: center;
  min-block-size: var(--size-header);
  min-inline-size: 0;
  border-block-end: var(--border-width) solid var(--color-border);
  background: var(--color-surface);
}

.brand {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-3);
  min-inline-size: 0;
  min-block-size: var(--size-header);
  padding-inline: var(--space-5);

  h1 {
    margin: 0;
    font-size: var(--font-size-brand);
    font-weight: var(--font-weight-bold);
    letter-spacing: var(--tracking-brand);
    line-height: var(--line-tight);
    text-transform: lowercase;
  }
}

.has-sidebar .brand {
  inline-size: var(--sidebar-inline);
  border-inline-end: var(--border-width) solid var(--color-border);
}

.brand-mark,
.header-pigments {
  display: inline-flex;
  flex: none;
  gap: var(--space-2);

  &::before,
  &::after {
    display: block;
    inline-size: var(--space-3);
    block-size: var(--space-6);
    border-radius: var(--radius-xs);
    content: '';
  }

  &::before {
    @include liquid.chip(var(--color-brand-blue), var(--pigment-cobalt-depth));
  }

  &::after {
    @include liquid.chip(var(--color-brand-yellow), var(--pigment-yellow-depth));
  }
}

.sidebar-toggle {
  @include controls.control;

  display: grid;
  flex: none;
  place-items: center;
  inline-size: var(--size-control-sm);
  min-block-size: var(--size-control-sm);
  margin-inline-start: auto;
  padding: 0;
  background: transparent;
  color: var(--color-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--color-primary-active);
  }

  svg {
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
  }
}

.current-board {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-inline-size: 0;
  padding-inline: var(--space-5) var(--space-3);
  color: var(--color-text-muted);
  font-size: var(--font-size-ui);
  letter-spacing: var(--tracking-title);
  white-space: pre;

  &::before {
    @include liquid.chip(var(--workspace-accent), var(--workspace-indicator-color));

    flex: none;
    inline-size: var(--space-3);
    block-size: var(--space-7);
    margin-inline-end: var(--space-2);
    border-radius: var(--radius-round);
    transform: skewX(-18deg);
    content: '';
  }

  span:not(.board-separator), strong {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  strong {
    color: var(--color-text-primary);
    font-weight: var(--font-weight-semibold);
  }
}

.header-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--space-5);
  margin-inline-start: auto;
  padding-inline: var(--space-3) var(--space-5);
}

.header-pigments {
  gap: var(--space-3);
  margin-inline-end: var(--space-2);
  transform: skewX(-18deg);

  &::before,
  &::after {
    block-size: var(--space-7);
    border-radius: var(--radius-round);
  }

  &::before {
    @include liquid.chip(var(--color-brand-red), var(--pigment-red-depth));
  }
}

.groups-toggle, .transfer-button {
  @include controls.button;

  display: flex;
  align-items: center;
  gap: var(--space-2);

  svg {
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
  }
}

@include abstracts.at-most(compact) {
  .transfer-button span { display: none; }
}

.find-button {
  @include controls.button;

  display: flex;
  align-items: center;
  gap: var(--space-3);
  inline-size: clamp(8rem, 16vw, 14rem);
  box-shadow: var(--shadow-subtle);
  text-align: start;

  svg {
    flex: none;
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
  }

  kbd {
    margin-inline-start: auto;
    color: var(--color-text-muted);
    font-size: var(--font-size-caption);
  }
}

.app-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  min-block-size: 0;
}

.has-sidebar .app-content {
  grid-template-columns: var(--sidebar-inline) minmax(0, 1fr);
}

.app-board {
  min-inline-size: 0;
  overflow: hidden;
  background: var(--color-canvas);
}

.empty-board {
  display: grid;
  place-items: center;
  block-size: 100%;
  margin: 0;
  padding: var(--space-5);
  color: var(--color-text-secondary);
  font-size: var(--font-size-ui);
  text-align: center;
}

.notice {
  position: fixed;
  inset: auto var(--space-5) var(--space-5) auto;
  z-index: var(--layer-notice);
  max-inline-size: min(var(--size-dialog), calc(100vw - 2 * var(--space-5)));
  padding: var(--space-4);
  border: var(--border-width) solid var(--color-danger-border);
  border-radius: var(--radius-lg);
  background: var(--color-danger-surface);
  color: var(--color-danger);
  box-shadow: var(--shadow-floating);

  button {
    @include controls.button;
    margin-inline-start: var(--space-3);
  }
}

@include abstracts.at-most(tablet) {
  .header-pigments {
    display: none;
  }
}

@include abstracts.at-most(compact) {
  .brand, .header-actions {
    padding-inline: var(--space-3);
    gap: var(--space-2);
  }

  .brand h1 {
    font-size: var(--font-size-heading);
  }

  .current-board {
    gap: var(--space-2);
    padding-inline: var(--space-3);
    font-size: var(--font-size-label);

    &::before, span {
      display: none;
    }
  }

  .find-button {
    inline-size: auto;
    min-inline-size: var(--size-target-min);
    padding-inline: var(--space-3);

    kbd {
      display: none;
    }
  }
}

@media (pointer: coarse) {
  .sidebar-toggle, .find-button {
    min-block-size: var(--size-touch);
  }

  .sidebar-toggle {
    min-inline-size: var(--size-touch);
  }
}
</style>

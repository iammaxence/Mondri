<script setup lang="ts">
import { ChevronRight, Plus, Trash2 } from '@lucide/vue'
import { nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { BoardSummary, WorkspaceEntry, Workspace } from './workspaceTypes'

const props = defineProps<{
  workspaces: readonly Workspace[]
  workspaceId?: string
  boardId?: string
  revealWorkspaceId?: string
  renameEntry: (target: WorkspaceEntry, name: string) => Promise<boolean>
}>()
const emit = defineEmits<{
  board: [board: BoardSummary]
  newWorkspace: []
  newBoard: [workspaceId: string]
  brief: []
  instructions: []
  requestDelete: [target: WorkspaceEntry]
}>()

const expanded = ref(new Set<string>())
const sidebar = useTemplateRef<HTMLElement>('sidebar')
const renaming = shallowRef<WorkspaceEntry>()
const nameDraft = ref('')
const renameError = ref('')
const savingName = ref(false)
let rowClick: ReturnType<typeof setTimeout> | undefined

function cancelRowClick() {
  clearTimeout(rowClick)
}

function saveOnOutsideClick(event: MouseEvent) {
  if (!renaming.value || !(event.target instanceof Node)) return

  const form = sidebar.value?.querySelector<HTMLFormElement>('.rename-field')
  if (form && !form.contains(event.target)) void saveRename(form, false)
}

onMounted(() => document.addEventListener('click', saveOnOutsideClick))
onUnmounted(() => {
  cancelRowClick()
  document.removeEventListener('click', saveOnOutsideClick)
})

function activateRow(event: MouseEvent, action: () => void) {
  cancelRowClick()
  if (event.detail === 0) action()
  if (event.detail === 1) rowClick = setTimeout(action, 250)
}

async function startRename(target: WorkspaceEntry) {
  cancelRowClick()
  if (savingName.value) return

  renaming.value = target
  nameDraft.value = target.entry.name
  renameError.value = ''
  await nextTick()
  const input = sidebar.value?.querySelector<HTMLInputElement>('.name-input')
  input?.focus()
  input?.select()
}

async function endRename(row: HTMLElement | null, restoreFocus = true) {
  renaming.value = undefined
  if (!restoreFocus) return

  await nextTick()
  row?.querySelector<HTMLElement>('.entry-name')?.focus()
}

async function saveRename(form: HTMLFormElement, restoreFocus: boolean) {
  const target = renaming.value
  if (!target || savingName.value) return

  const name = nameDraft.value.trim()
  if (!name) {
    renameError.value = 'Enter a name.'
    return
  }

  const row = form.closest<HTMLElement>('.sidebar-row')
  if (name === target.entry.name) {
    await endRename(row, restoreFocus)
    return
  }

  savingName.value = true
  const saved = await props.renameEntry(target, name)
  savingName.value = false
  if (saved) await endRename(row, restoreFocus)
}

function submitRename(event: SubmitEvent) {
  void saveRename(event.currentTarget as HTMLFormElement, true)
}

function cancelRename(event: KeyboardEvent) {
  if (!savingName.value) void endRename((event.currentTarget as HTMLElement).closest<HTMLElement>('.sidebar-row'))
}

watch([() => props.workspaceId, () => props.boardId], ([workspaceId]) => {
  if (workspaceId) expanded.value.add(workspaceId)
}, { immediate: true })

watch(() => props.revealWorkspaceId, (id) => {
  if (id) expanded.value.add(id)
}, { immediate: true })

function toggleWorkspace(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
}
</script>

<template>
  <aside
    ref="sidebar"
    class="workspace-sidebar"
    @pointerdown.capture="cancelRowClick"
  >
    <h2>Workspaces</h2>
    <nav
      aria-label="Workspaces"
      aria-keyshortcuts="Alt+Shift+ArrowUp Alt+Shift+ArrowDown"
      title="Switch workspace · Alt+Shift+↑ / ↓"
    >
      <ul class="workspace-list">
        <li
          v-for="workspace in workspaces"
          :key="workspace.id"
        >
          <div class="sidebar-row">
            <form
              v-if="renaming?.entry.id === workspace.id"
              class="rename-field"
              @submit.prevent="submitRename"
              @keydown.esc.stop.prevent="cancelRename"
            >
              <input
                v-model="nameDraft"
                class="name-input"
                aria-label="Workspace name"
                :aria-invalid="!!renameError"
                :readonly="savingName"
                maxlength="120"
                @input="renameError = ''"
              >
              <span
                v-if="renameError"
                role="alert"
              >
                {{ renameError }}
              </span>
            </form>
            <button
              v-else
              class="workspace-row entry-name"
              :class="{ 'is-current': workspace.id === workspaceId }"
              type="button"
              :aria-expanded="expanded.has(workspace.id)"
              :aria-controls="expanded.has(workspace.id) ? 'boards-' + workspace.id : undefined"
              title="Double-click to rename"
              aria-keyshortcuts="F2"
              @click="activateRow($event, () => toggleWorkspace(workspace.id))"
              @dblclick.prevent="startRename({ kind: 'workspace', entry: workspace })"
              @keydown.f2.prevent="startRename({ kind: 'workspace', entry: workspace })"
            >
              <ChevronRight
                :size="15"
                aria-hidden="true"
              />
              <span>{{ workspace.name }}</span>
            </button>
            <button
              class="delete-action"
              type="button"
              :aria-label="'Delete workspace ' + workspace.name"
              title="Delete workspace"
              @click="emit('requestDelete', { kind: 'workspace', entry: workspace })"
            >
              <Trash2
                :size="14"
                aria-hidden="true"
              />
            </button>
          </div>
          <div
            v-if="expanded.has(workspace.id)"
            :id="'boards-' + workspace.id"
            class="workspace-boards"
            role="group"
            :aria-label="'Boards in ' + workspace.name"
            aria-keyshortcuts="Alt+Shift+ArrowLeft Alt+Shift+ArrowRight"
            title="Switch board · Alt+Shift+← / →"
          >
            <ul class="board-list">
              <li
                v-for="board in workspace.boards"
                :key="board.id"
                class="sidebar-row"
                :class="{ 'is-current-board': board.id === boardId }"
              >
                <form
                  v-if="renaming?.entry.id === board.id"
                  class="rename-field"
                  @submit.prevent="submitRename"
                  @keydown.esc.stop.prevent="cancelRename"
                >
                  <input
                    v-model="nameDraft"
                    class="name-input"
                    aria-label="Board name"
                    :aria-invalid="!!renameError"
                    :readonly="savingName"
                    maxlength="120"
                    @input="renameError = ''"
                  >
                  <span
                    v-if="renameError"
                    role="alert"
                  >
                    {{ renameError }}
                  </span>
                </form>
                <button
                  v-else
                  class="entry-name"
                  type="button"
                  :aria-current="board.id === boardId ? 'page' : undefined"
                  title="Double-click to rename"
                  aria-keyshortcuts="F2"
                  @click="activateRow($event, () => emit('board', board))"
                  @dblclick.prevent="startRename({ kind: 'board', entry: board })"
                  @keydown.f2.prevent="startRename({ kind: 'board', entry: board })"
                >
                  {{ board.name }}
                </button>
                <button
                  class="delete-action"
                  type="button"
                  :aria-label="'Delete board ' + board.name"
                  title="Delete board"
                  @click="emit('requestDelete', { kind: 'board', entry: board })"
                >
                  <Trash2
                    :size="14"
                    aria-hidden="true"
                  />
                </button>
              </li>
            </ul>
            <button
              class="add-action"
              type="button"
              :aria-label="'Add board to ' + workspace.name"
              @click="emit('newBoard', workspace.id)"
            >
              <Plus
                :size="15"
                aria-hidden="true"
              />
              Add board
            </button>
          </div>
        </li>
      </ul>
    </nav>
    <button
      class="add-action add-workspace"
      type="button"
      aria-keyshortcuts="Alt+Shift+W"
      title="Alt+Shift+W"
      @click="emit('newWorkspace')"
    >
      <Plus
        :size="16"
        aria-hidden="true"
      />
      Add workspace
    </button>
    <div
      v-if="boardId"
      class="context-actions"
    >
      <button
        type="button"
        @click="emit('brief')"
      >
        Workspace brief
      </button>
      <button
        type="button"
        @click="emit('instructions')"
      >
        Board instructions
      </button>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.workspace-sidebar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-block-size: 0;
  padding: 14px;
  overflow: auto;
  border-inline-end: 1px solid var(--color-border);
  background: var(--color-surface);
  font-size: 0.875rem;
}

h2 {
  margin: 0 0 2px;
  font-size: 0.8rem;
  font-weight: 650;
}

.workspace-list,
.board-list {
  display: grid;
  gap: 3px;
  margin: 0;
  padding: 0;
  list-style: none;
}

button {
  inline-size: 100%;
  min-inline-size: 0;
  padding: 7px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  overflow-wrap: anywhere;
  cursor: pointer;

  &:hover {
    background: var(--color-paper);
  }

  &[aria-current] {
    color: #35523d;
    font-weight: 600;
  }
}

.sidebar-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 2px;
  border-radius: 6px;

  &:hover,
  &:focus-within {
    background: var(--color-paper);
  }

  &.is-current-board {
    background: #e0eadb;
  }

  > button:hover {
    background: transparent;
  }

  &:hover .delete-action,
  &:focus-within .delete-action {
    opacity: 1;
    pointer-events: auto;
  }
}

.rename-field {
  min-inline-size: 0;

  span {
    display: block;
    padding-inline: 8px;
    color: #a32e2e;
    font-size: 0.75rem;
  }
}

.name-input {
  inline-size: 100%;
  min-inline-size: 0;
  padding: 6px 7px;
  border: 1px solid #426b55;
  border-radius: 6px;
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
}

.delete-action {
  display: grid;
  place-items: center;
  inline-size: 26px;
  block-size: 26px;
  padding: 0;
  color: #a32e2e;

  opacity: 0;
  pointer-events: none;

  @media (hover: none) and (pointer: coarse) {
    opacity: 1;
    pointer-events: auto;
  }

  &:hover {
    color: #812424;
  }
}

.workspace-row,
.add-action {
  display: flex;
  align-items: center;
  gap: 6px;

  svg {
    flex: none;
  }
}

.workspace-row {
  font-weight: 550;

  &[aria-expanded='true'] svg {
    transform: rotate(90deg);
  }

  &.is-current {
    color: #35523d;
    font-weight: 700;
  }
}

.workspace-boards {
  display: grid;
  gap: 2px;
  margin: 2px 0 4px 15px;
  padding-inline-start: 7px;
  border-inline-start: 1px solid var(--color-border);
}

.add-action {
  color: #35523d;
}

.add-workspace {
  border: 1px solid var(--color-border);
}

.context-actions {
  display: grid;
  gap: 3px;
  margin-block-start: auto;
  padding-block-start: 8px;
  border-block-start: 1px solid var(--color-border);
}
</style>

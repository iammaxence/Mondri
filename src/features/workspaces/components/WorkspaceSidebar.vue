<script setup lang="ts">
import { ChevronRight, FileText, Folder, Info, Palette, Plus, RectangleHorizontal, Trash2 } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import LiquidComposition from '../../../shared/liquid-composition/LiquidComposition.vue'
import { resolveWorkspacePigments, workspaceIdentityTokens, workspacePigmentColor } from '../domain/workspaceIdentity'
import type { BoardSummary, WorkspaceEntry, Workspace } from '../domain/workspaceTypes'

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
  editIdentity: [workspaceId: string]
}>()

const activeWorkspace = computed(() => props.workspaces.find(workspace => workspace.id === props.workspaceId))
const bannerColors = computed(() => resolveWorkspacePigments(activeWorkspace.value?.pigments).map(workspacePigmentColor))
const identityStyles = computed(() => new Map(props.workspaces.map(workspace =>
  [workspace.id, workspaceIdentityTokens(workspace.pigments)],
)))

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
  if (!renaming.value || !(event.target instanceof Node)) {
    return
  }

  const form = sidebar.value?.querySelector<HTMLFormElement>('.rename-field')
  if (form && !form.contains(event.target)) {
    void saveRename(form, false)
  }
}

onMounted(() => document.addEventListener('click', saveOnOutsideClick))
onUnmounted(() => {
  cancelRowClick()
  document.removeEventListener('click', saveOnOutsideClick)
})

function activateRow(event: MouseEvent, action: () => void) {
  cancelRowClick()
  if (event.detail === 0) {
    action()
  }
  if (event.detail === 1) {
    rowClick = setTimeout(action, 250)
  }
}

async function startRename(target: WorkspaceEntry) {
  cancelRowClick()
  if (savingName.value) {
    return
  }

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
  if (!restoreFocus) {
    return
  }

  await nextTick()
  row?.querySelector<HTMLElement>('.entry-name')?.focus()
}

async function saveRename(form: HTMLFormElement, restoreFocus: boolean) {
  const target = renaming.value
  if (!target || savingName.value) {
    return
  }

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
  if (saved) {
    await endRename(row, restoreFocus)
  }
}

function submitRename(event: SubmitEvent) {
  void saveRename(event.currentTarget as HTMLFormElement, true)
}

function cancelRename(event: KeyboardEvent) {
  if (!savingName.value) {
    void endRename((event.currentTarget as HTMLElement).closest<HTMLElement>('.sidebar-row'))
  }
}

watch([() => props.workspaceId, () => props.boardId], ([workspaceId]) => {
  if (workspaceId) {
    expanded.value.add(workspaceId)
  }
}, { immediate: true })

watch(() => props.revealWorkspaceId, (id) => {
  if (id) {
    expanded.value.add(id)
  }
}, { immediate: true })

function toggleWorkspace(id: string) {
  if (expanded.value.has(id)) {
    expanded.value.delete(id)
  } else {
    expanded.value.add(id)
  }
}
</script>

<template>
  <aside
    ref="sidebar"
    class="workspace-sidebar"
    @pointerdown.capture="cancelRowClick"
  >
    <button
      v-if="activeWorkspace"
      class="workspace-pigment"
      type="button"
      :aria-label="'Edit Liquid Identity for ' + activeWorkspace.name"
      title="Edit Liquid Identity"
      @click="emit('editIdentity', activeWorkspace.id)"
    >
      <LiquidComposition
        :colors="bannerColors"
        :seed="activeWorkspace.id"
      />
      <span class="banner-edit">
        <Palette aria-hidden="true" />
      </span>
    </button>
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
          data-workspace-identity
          :style="identityStyles.get(workspace.id)"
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
              :aria-current="workspace.id === workspaceId ? 'true' : undefined"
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
              <Folder
                class="workspace-icon"
                aria-hidden="true"
              />
              <span>{{ workspace.name }}</span>
            </button>
            <div class="workspace-row-actions">
              <button
                v-if="workspace.id !== workspaceId"
                class="identity-action"
                type="button"
                :aria-label="'Edit Liquid Identity for ' + workspace.name"
                title="Edit Liquid Identity"
                @click="emit('editIdentity', workspace.id)"
              >
                <Palette aria-hidden="true" />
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
                  class="entry-name board-row"
                  type="button"
                  :aria-current="board.id === boardId ? 'page' : undefined"
                  title="Double-click to rename"
                  aria-keyshortcuts="F2"
                  @click="activateRow($event, () => emit('board', board))"
                  @dblclick.prevent="startRename({ kind: 'board', entry: board })"
                  @keydown.f2.prevent="startRename({ kind: 'board', entry: board })"
                >
                  <RectangleHorizontal aria-hidden="true" />
                  <span>{{ board.name }}</span>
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
        <FileText aria-hidden="true" />
        Workspace brief
      </button>
      <button
        type="button"
        @click="emit('instructions')"
      >
        <Info aria-hidden="true" />
        Board instructions
      </button>
    </div>
  </aside>
</template>

<style scoped lang="scss">
@use '../../../app/styles/abstracts';
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';

.workspace-sidebar {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-block-size: 0;
  padding: var(--space-4) var(--space-5) var(--space-7);
  overflow: auto;
  border-inline-end: var(--border-width) solid var(--sidebar-line);
  background: var(--sidebar-surface);
  font-size: var(--font-size-body);
}

.workspace-pigment {
  position: relative;
  flex: none;
  padding: 0;
  border-color: var(--glass-edge);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-subtle);
}

.banner-edit {
  position: absolute;
  inset: auto var(--space-2) var(--space-2) auto;
  display: grid;
  place-items: center;
  inline-size: var(--size-target-min);
  block-size: var(--size-target-min);
  border-radius: var(--radius-sm);
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
  box-shadow: var(--shadow-subtle);
}

.workspace-row-actions {
  display: flex;
}

h2 {
  margin: 0;
  padding-inline: var(--space-2);
  color: var(--color-text-secondary);
  font-size: var(--font-size-ui);
  font-weight: var(--font-weight-semibold);
  letter-spacing: var(--tracking-title);
  line-height: var(--line-tight);
}

.workspace-list,
.board-list {
  display: grid;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.workspace-list > li + li {
  margin-block-start: var(--space-3);
  padding-block-start: var(--space-3);
  border-block-start: var(--border-width) solid var(--sidebar-line);
}

button {
  @include controls.control;

  inline-size: 100%;
  min-inline-size: 0;
  padding: var(--space-2);
  background: transparent;
  text-align: start;
  overflow-wrap: anywhere;

  svg {
    flex: none;
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
    stroke-width: 1.8;
  }
}

.sidebar-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-1);
  border-radius: var(--radius-md);
  transition: background-color var(--duration-fast) var(--easing-standard);

  &:hover,
  &:focus-within {
    background: var(--sidebar-row-hover);
  }

  &.is-current-board {
    background: var(--workspace-selection-background);
    color: var(--workspace-selection-foreground);
    font-weight: var(--font-weight-semibold);
  }

  &:hover :is(.delete-action, .identity-action),
  &:focus-within :is(.delete-action, .identity-action) {
    opacity: 1;
    pointer-events: auto;
  }
}

.rename-field {
  min-inline-size: 0;

  span {
    display: block;
    padding-inline: var(--space-3);
    color: var(--color-danger);
    font-size: var(--font-size-caption);
  }
}

.name-input {
  @include controls.input;

  padding-inline: var(--space-3);
}

.delete-action,
.identity-action {
  display: grid;
  place-items: center;
  inline-size: var(--size-target-min);
  min-block-size: var(--size-target-min);
  margin-inline-end: var(--space-2);
  padding: 0;
  color: var(--color-danger);
  opacity: 0;
  pointer-events: none;

  @media (hover: none) and (pointer: coarse) {
    opacity: 1;
    pointer-events: auto;
  }

  &:hover {
    color: var(--color-danger-hover);
  }
}

.identity-action {
  color: var(--workspace-indicator-color);

  &:hover {
    color: var(--workspace-selection-foreground);
  }
}

.workspace-row,
.board-row,
.add-action,
.context-actions button {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.workspace-row {
  font-weight: var(--font-weight-semibold);

  > svg:first-child {
    color: var(--color-text-secondary);
    transition: transform var(--duration-fast) var(--easing-standard);
  }

  .workspace-icon {
    color: var(--workspace-indicator-color);
  }

  &[aria-expanded='true'] > svg:first-child {
    transform: rotate(90deg);
  }

  &.is-current {
    font-weight: var(--font-weight-bold);

    &::after {
      @include liquid.chip(var(--workspace-accent), var(--workspace-indicator-color));

      flex: none;
      inline-size: var(--space-2);
      block-size: var(--space-4);
      margin-inline-start: auto;
      border-radius: var(--radius-round);
      content: '';
    }
  }
}

.workspace-boards {
  display: grid;
  gap: var(--space-1);
  margin-block-start: var(--space-1);
  padding-inline-start: var(--space-6);
}

.board-row {
  position: relative;
  padding-inline-start: var(--space-7);
  color: inherit;

  &[aria-current]::before {
    @include liquid.chip(var(--workspace-accent), var(--workspace-indicator-color));

    position: absolute;
    inset-inline-start: var(--space-3);
    inline-size: var(--space-3);
    block-size: var(--space-3);
    border-radius: var(--radius-round);
    content: '';
  }
}

.add-action,
.context-actions button {
  color: var(--color-text-secondary);

  &:hover {
    background-color: var(--sidebar-row-hover);
    color: var(--color-primary-active);
  }
}

.workspace-boards .add-action {
  padding-inline-start: var(--space-7);
}

.add-workspace {
  min-block-size: var(--size-control);
  padding-inline: var(--space-3);
  border-color: var(--color-accent-border);
  background: var(--color-accent-surface);
  color: var(--color-text-primary);
  font-weight: var(--font-weight-semibold);

  &:hover {
    border-color: var(--color-accent);
    background-color: var(--color-accent-surface);
    color: var(--color-text-primary);
  }
}

.context-actions {
  display: grid;
  gap: var(--space-1);
  margin-block-start: auto;
  padding-block-start: var(--space-3);
  border-block-start: var(--border-width) solid var(--sidebar-line);
}

@include abstracts.at-most(compact) {
  .workspace-sidebar {
    gap: var(--space-3);
    padding: var(--space-3);
    font-size: var(--font-size-label);
  }

  .workspace-boards {
    padding-inline-start: var(--space-2);
  }

  .workspace-icon {
    display: none;
  }

  .board-row,
  .workspace-boards .add-action {
    padding-inline-start: var(--space-3);
  }

  .board-row[aria-current]::before {
    display: none;
  }

  .delete-action, .identity-action {
    margin-inline-end: 0;
  }
}

@media (pointer: coarse) {
  .entry-name, .add-action, .context-actions button {
    min-block-size: var(--size-touch);
  }

  .delete-action, .identity-action {
    min-block-size: var(--size-control);
    inline-size: var(--size-control-sm);
  }
}
</style>

<script setup lang="ts">
import { ChevronRight, Plus } from '@lucide/vue'
import { ref, watch } from 'vue'
import type { BoardSummary, Workspace } from './workspaceTypes'

const props = defineProps<{
  workspaces: readonly Workspace[]
  workspaceId?: string
  boardId?: string
}>()
const emit = defineEmits<{
  board: [board: BoardSummary]
  newWorkspace: []
  newBoard: [workspaceId: string]
  brief: []
  instructions: []
}>()

const expanded = ref(new Set<string>())

watch([() => props.workspaceId, () => props.boardId], ([workspaceId]) => {
  if (workspaceId) expanded.value.add(workspaceId)
}, { immediate: true })

function toggleWorkspace(id: string) {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
}
</script>

<template>
  <aside class="workspace-sidebar">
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
          <button
            class="workspace-row"
            :class="{ 'is-current': workspace.id === workspaceId }"
            type="button"
            :aria-expanded="expanded.has(workspace.id)"
            :aria-controls="expanded.has(workspace.id) ? 'boards-' + workspace.id : undefined"
            @click="toggleWorkspace(workspace.id)"
          >
            <ChevronRight
              :size="15"
              aria-hidden="true"
            />
            <span>{{ workspace.name }}</span>
          </button>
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
              >
                <button
                  type="button"
                  :aria-current="board.id === boardId ? 'page' : undefined"
                  @click="emit('board', board)"
                >
                  {{ board.name }}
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
    background: #e0eadb;
    color: #35523d;
    font-weight: 600;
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

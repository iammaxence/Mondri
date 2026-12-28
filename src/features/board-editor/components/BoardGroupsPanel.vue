<script setup lang="ts">
import { ChevronRight, Pencil, X } from '@lucide/vue'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { boardName } from '../domain/boardNames'
import type { BoardElement, BoardGroup, BoardScene } from '../../../shared/boardScene'

const props = defineProps<{
  scene: BoardScene
  groups: readonly BoardGroup[]
  selectedIds: ReadonlySet<string>
  canAdd: boolean
  canAddToGroup?: (id: string) => boolean
}>()
const emit = defineEmits<{
  close: []
  reveal: [ids: readonly string[], member?: string]
  rename: [kind: 'group' | 'element', id: string, value: string]
  add: [id: string]
  fuse: [id: string]
  remove: [id: string]
}>()
const panel = useTemplateRef<HTMLElement>('panel')
const expanded = ref<ReadonlySet<string>>(new Set())
const editing = ref<{ kind: 'group' | 'element'; id: string; trigger: HTMLElement }>()
const value = ref('')

const sections = computed(() => {
  const members = new Map<string | undefined, BoardElement[]>()
  for (const element of props.scene) {
    const list = members.get(element.groupId)
    if (list) {
      list.push(element)
    } else {
      members.set(element.groupId, [element])
    }
  }
  return [
    ...props.groups.map(group => ({ key: 'group:' + group.id, group, members: members.get(group.id) ?? [] })),
    { key: 'ungrouped', group: undefined, members: members.get(undefined) ?? [] },
  ]
})

function toggle(id: string) {
  const next = new Set(expanded.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  expanded.value = next
}

function startRename(kind: 'group' | 'element', id: string, name: string, event: MouseEvent) {
  editing.value = { kind, id, trigger: event.currentTarget as HTMLElement }
  value.value = name
  void nextTick(() => {
    const input = panel.value?.querySelector<HTMLInputElement>('.group-name-input')
    input?.focus()
    input?.select()
  })
}

function finishRename(save: boolean, restoreFocus = false) {
  const current = editing.value
  if (!current) {
    return
  }

  const name = boardName(value.value)
  if (save && !name && restoreFocus) {
    panel.value?.querySelector<HTMLInputElement>('.group-name-input')?.reportValidity()
    return
  }
  editing.value = undefined
  if (save && name) {
    emit('rename', current.kind, current.id, name)
  }
  if (restoreFocus) {
    current.trigger.focus()
  }
}

function revealMembers(members: BoardScene, id?: string) {
  emit('reveal', members.map(element => element.id), id)
}
</script>

<template>
  <aside
    id="board-groups-panel"
    ref="panel"
    class="board-groups-panel"
    aria-label="Board groups"
  >
    <header>
      <h2>Groups</h2>
      <button
        type="button"
        class="icon-action"
        aria-label="Close groups"
        @click="emit('close')"
      >
        <X aria-hidden="true" />
      </button>
    </header>
    <p v-if="!scene.length">
      This board has no elements yet.
    </p>
    <section
      v-for="section in sections"
      :key="section.key"
    >
      <div
        v-if="section.group"
        class="row group-row"
      >
        <button
          type="button"
          class="icon-action disclosure"
          :aria-label="'Members of ' + section.group.name"
          :aria-expanded="expanded.has(section.group.id)"
          @click="toggle(section.group.id)"
        >
          <ChevronRight aria-hidden="true" />
        </button>
        <input
          v-if="editing?.kind === 'group' && editing.id === section.group.id"
          v-model="value"
          class="group-name-input"
          aria-label="Group name"
          pattern=".*\S.*"
          maxlength="120"
          required
          @blur="finishRename(true)"
          @keydown.enter.prevent.stop="finishRename(true, true)"
          @keydown.esc.prevent.stop="finishRename(false, true)"
        >
        <button
          v-else
          type="button"
          class="row-title"
          :title="section.group.name"
          @click="revealMembers(section.members)"
        >
          {{ section.group.name }}
        </button>
        <span class="member-count">{{ section.members.length }}</span>
        <button
          type="button"
          class="icon-action"
          :aria-label="'Rename group ' + section.group.name"
          @click="startRename('group', section.group.id, section.group.name, $event)"
        >
          <Pencil aria-hidden="true" />
        </button>
      </div>
      <h3 v-else-if="section.members.length">
        Ungrouped
      </h3>
      <button
        v-if="section.group && canAdd && (canAddToGroup?.(section.group.id) ?? true)"
        type="button"
        class="add-action"
        :aria-label="'Add selected to ' + section.group.name"
        @click="emit('add', section.group.id)"
      >
        Add selected here
      </button>
      <button
        v-if="section.group && section.members.length > 1 && expanded.has(section.group.id)"
        type="button"
        class="add-action"
        :aria-label="'Fuse group ' + section.group.name"
        @click="emit('fuse', section.group.id)"
      >
        Fuse group
      </button>
      <ul
        v-if="section.members.length && (!section.group || expanded.has(section.group.id))"
        :class="{ 'group-members': section.group }"
      >
        <li
          v-for="member in section.members"
          :key="member.id"
          class="row"
          :class="{ 'is-selected': selectedIds.has(member.id) }"
        >
          <input
            v-if="editing?.kind === 'element' && editing.id === member.id"
            v-model="value"
            class="group-name-input"
            aria-label="Element name"
            pattern=".*\S.*"
            maxlength="120"
            required
            @blur="finishRename(true)"
            @keydown.enter.prevent.stop="finishRename(true, true)"
            @keydown.esc.prevent.stop="finishRename(false, true)"
          >
          <button
            v-else
            type="button"
            class="row-title"
            :title="member.name"
            :aria-pressed="selectedIds.has(member.id)"
            @click="revealMembers(section.group ? section.members : [member], member.id)"
          >
            {{ member.name }}
          </button>
          <button
            type="button"
            class="icon-action"
            :aria-label="'Rename element ' + member.name"
            @click="startRename('element', member.id, member.name ?? '', $event)"
          >
            <Pencil aria-hidden="true" />
          </button>
          <button
            v-if="section.group"
            type="button"
            class="icon-action"
            :aria-label="'Remove ' + member.name + ' from ' + section.group.name"
            @click="emit('remove', member.id)"
          >
            <X aria-hidden="true" />
          </button>
        </li>
      </ul>
    </section>
  </aside>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';

.board-groups-panel {
  background: var(--color-surface);
  border-inline-start: 1px solid var(--color-border);
  overflow: auto;
  padding: var(--space-3);
}

header, .row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

header { justify-content: space-between; }

h2, h3, p { margin: 0; }

h2 { font-size: var(--font-size-heading); }

h3, p, .member-count {
  color: var(--color-text-secondary);
  font-size: var(--font-size-label);
}

section { margin-block-start: var(--space-3); }

ul {
  list-style: none;
  padding: 0;
  margin: 0;
}

.group-members { padding-inline-start: var(--space-4); }

.row { border-radius: var(--radius-md); }

.is-selected { background: var(--color-selection); }

.row-title, .icon-action, .add-action {
  @include controls.control;

  background: transparent;
  color: var(--color-text-primary);

  &:hover { background: var(--color-selection); }
}

.row-title, .group-name-input {
  flex: 1;
  min-inline-size: 0;
  font-size: var(--font-size-label);
}

.row-title {
  padding: var(--space-2);
  text-align: start;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.group-name-input {
  @include controls.input;

  padding: var(--space-2);
}

.icon-action {
  display: grid;
  place-items: center;
  padding: var(--space-2);

  svg {
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
  }
}

.disclosure[aria-expanded='true'] svg { transform: rotate(90deg); }

.add-action {
  padding: var(--space-2);
  color: var(--color-primary);
  font-size: var(--font-size-label);
}
</style>

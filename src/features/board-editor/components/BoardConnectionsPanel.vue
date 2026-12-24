<script setup lang="ts">
import { ArrowLeftRight, LocateFixed, Trash2, X } from '@lucide/vue'
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import type { BoardElement, BoardRelationship, BoardScene } from '../../../shared/boardScene'

const props = defineProps<{
  element: BoardElement
  scene: BoardScene
  relationships: readonly BoardRelationship[]
  message: string
}>()
const emit = defineEmits<{
  close: []
  connect: [from: string, to: string]
  reveal: [id: string]
  label: [id: string, value: string]
  reverse: [id: string]
  remove: [id: string]
}>()
const panel = useTemplateRef<HTMLElement>('panel')
const query = ref('')
const targetId = ref('')
const direction = ref<'before' | 'after'>('after')
const matches = computed(() => {
  const match = query.value.trim().toLocaleLowerCase()
  return props.scene.filter(element =>
    element.id !== props.element.id && element.name?.toLocaleLowerCase().includes(match))
})
const target = computed(() => matches.value.find(element => element.id === targetId.value) ?? matches.value[0])
const sections = computed(() => {
  const byId = new Map(props.scene.map(element => [element.id, element]))
  return [
    { title: 'Comes before this element', entries: props.relationships.filter(edge => edge.toElementId === props.element.id)
      .map(edge => ({ edge, peer: byId.get(edge.fromElementId) })) },
    { title: 'Comes after this element', entries: props.relationships.filter(edge => edge.fromElementId === props.element.id)
      .map(edge => ({ edge, peer: byId.get(edge.toElementId) })) },
  ]
})

function addConnection() {
  const id = target.value?.id
  if (id) {
    if (direction.value === 'before') {
      emit('connect', id, props.element.id)
    } else {
      emit('connect', props.element.id, id)
    }
  }
}

onMounted(() => panel.value?.focus({ preventScroll: true }))
</script>

<template>
  <aside
    ref="panel"
    class="board-connections-panel"
    aria-label="Element connections"
    tabindex="-1"
    @keydown.esc.stop="emit('close')"
  >
    <header>
      <div>
        <h2>Connections</h2>
        <p>{{ element.name }}</p>
      </div>
      <button
        type="button"
        aria-label="Close connections"
        @click="emit('close')"
      >
        <X aria-hidden="true" />
      </button>
    </header>
    <form @submit.prevent="addConnection">
      <label>
        Order
        <select v-model="direction">
          <option value="before">Add element before</option>
          <option value="after">Add element after</option>
        </select>
      </label>
      <label>
        Find an element
        <input
          v-model="query"
          type="search"
        >
      </label>
      <label>
        Target element
        <select
          :value="target?.id ?? ''"
          @change="targetId = ($event.target as HTMLSelectElement).value"
        >
          <option
            v-if="!matches.length"
            value=""
          >No matching elements</option>
          <option
            v-for="match in matches"
            :key="match.id"
            :value="match.id"
          >
            {{ match.name }} · {{ match.kind }}
          </option>
        </select>
      </label>
      <button
        class="add-connection"
        type="submit"
        :disabled="!target"
      >
        Add connection
      </button>
    </form>
    <p
      v-if="message"
      role="status"
    >
      {{ message }}
    </p>
    <section
      v-for="section in sections"
      :key="section.title"
    >
      <h3>{{ section.title }}</h3>
      <p v-if="!section.entries.length">
        None
      </p>
      <ul v-else>
        <li
          v-for="{ edge, peer } in section.entries"
          :key="edge.id"
        >
          <div class="connection-actions">
            <button
              type="button"
              :aria-label="'Locate ' + peer?.name"
              @click="emit('reveal', peer!.id)"
            >
              <LocateFixed aria-hidden="true" />
              {{ peer?.name }}
            </button>
            <button
              type="button"
              :aria-label="'Reverse connection with ' + peer?.name"
              @click="emit('reverse', edge.id)"
            >
              <ArrowLeftRight aria-hidden="true" />
            </button>
            <button
              type="button"
              :aria-label="'Remove connection with ' + peer?.name"
              @click="emit('remove', edge.id)"
            >
              <Trash2 aria-hidden="true" />
            </button>
          </div>
          <label>
            Connection label
            <input
              :value="edge.label ?? ''"
              maxlength="120"
              @change="emit('label', edge.id, ($event.target as HTMLInputElement).value)"
              @keydown.enter.prevent="($event.target as HTMLInputElement).blur()"
            >
          </label>
        </li>
      </ul>
    </section>
  </aside>
</template>

<style scoped lang="scss">
.board-connections-panel {
  display: grid;
  align-content: start;
  gap: var(--space-4);
  padding: var(--space-4);
  min-block-size: 0;
  overflow: auto;
  border-inline-start: var(--border-width) solid var(--color-border);
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
  font-size: var(--font-size-label);

  header, .connection-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-1);
  }

  h2, h3, p, ul {
    margin: 0;
    overflow-wrap: anywhere;
  }

  h2, h3 {
    font-size: var(--font-size-label);
  }

  form, label, li, ul, section {
    display: grid;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  ul {
    padding: 0;
    list-style: none;
  }

  li {
    padding: var(--space-2);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-sm);
  }

  button, input, select {
    min-block-size: 2rem;
    padding: var(--space-1) var(--space-2);
    min-inline-size: 0;
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: inherit;
    font: inherit;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    overflow-wrap: anywhere;

    &:hover:not(:disabled) {
      background: var(--color-selection);
    }

    &:disabled {
      opacity: 0.6;
    }
  }

  svg {
    inline-size: 1rem;
    block-size: 1rem;
    flex-shrink: 0;
  }

  .add-connection {
    justify-content: center;
    background: var(--color-primary);
    color: var(--color-on-primary);

    &:hover:not(:disabled) {
      background: var(--color-primary-hover);
    }
  }
}
</style>

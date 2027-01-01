<script setup lang="ts">
import { ArrowDown, ArrowLeftRight, ArrowUp, Link2, LocateFixed, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'
import type { BoardElement, BoardRelationship, BoardScene } from '../../../shared/boardScene'

const props = defineProps<{
  element: BoardElement
  scene: BoardScene
  relationships: readonly BoardRelationship[]
  message: string
}>()
const emit = defineEmits<{
  connect: [from: string, to: string]
  reveal: [id: string]
  label: [id: string, value: string]
  reverse: [id: string]
  remove: [id: string]
}>()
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
    { title: 'Incoming connections', icon: ArrowUp, entries: props.relationships.filter(edge => edge.toElementId === props.element.id)
      .map(edge => ({ edge, peer: byId.get(edge.fromElementId) })) },
    { title: 'Outgoing connections', icon: ArrowDown, entries: props.relationships.filter(edge => edge.fromElementId === props.element.id)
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
</script>

<template>
  <section
    class="board-connections-panel"
    aria-label="Element connections"
  >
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
        <Link2 aria-hidden="true" /> Add connection
      </button>
    </form>
    <p
      v-if="message"
      class="connection-message"
      role="status"
    >
      {{ message }}
    </p>
    <section
      v-for="section in sections"
      :key="section.title"
    >
      <h3>
        <component
          :is="section.icon"
          aria-hidden="true"
        />
        {{ section.title }}
      </h3>
      <p
        v-if="!section.entries.length"
        class="connection-empty"
      >
        No connections
      </p>
      <ul v-else>
        <li
          v-for="{ edge, peer } in section.entries"
          :key="edge.id"
        >
          <div class="connection-actions">
            <button
              class="connection-peer"
              type="button"
              :title="peer?.name"
              :aria-label="'Locate ' + peer?.name"
              @click="emit('reveal', peer!.id)"
            >
              <LocateFixed aria-hidden="true" />
              <span>{{ peer?.name }} · {{ edge.kind }}</span>
            </button>
            <button
              class="inspector-icon"
              type="button"
              title="Reverse connection"
              :aria-label="'Reverse connection with ' + peer?.name"
              @click="emit('reverse', edge.id)"
            >
              <ArrowLeftRight aria-hidden="true" />
            </button>
            <button
              class="inspector-icon inspector-remove"
              type="button"
              title="Remove connection"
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
  </section>
</template>

<style scoped lang="scss">
.board-connections-panel {
  display: grid;
  align-content: start;
  gap: var(--space-5);
  padding-block-end: var(--space-4);

  h3, p, ul {
    margin: 0;
    overflow-wrap: anywhere;
  }

  h3 {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    color: var(--color-text-primary);
    font-size: var(--font-size-label);

    svg { color: var(--color-primary-active); }
  }

  form, label, li, ul, section {
    display: grid;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  form, ul {
    gap: var(--space-3);
  }

  section {
    padding-block-start: var(--space-3);
    border-block-start: var(--border-width) solid var(--color-border);
  }

  ul {
    padding: 0;
    list-style: none;
  }

  li {
    padding: var(--space-3);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
  }

  .connection-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
  }

  .connection-peer {
    flex: 1;
    justify-content: flex-start;
    border-color: transparent;
    color: var(--color-primary-active);

    span {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .connection-empty {
    padding-inline-start: calc(var(--size-icon) + var(--space-3));
    color: var(--color-text-secondary);
  }

  .connection-message {
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-selection);
    color: var(--color-primary-active);
  }
}
</style>

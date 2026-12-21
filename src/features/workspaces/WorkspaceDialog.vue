<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { findEntries } from './finder'
import type { FinderResult } from './finder'
import type { DialogMode, Workspace } from './workspaceTypes'

const titles: Record<DialogMode, string> = {
  workspace: 'New workspace',
  board: 'New board',
  finder: 'Find a workspace or board',
  brief: 'Workspace brief',
  instructions: 'Board instructions',
}
const props = defineProps<{
  mode: DialogMode
  workspaces: readonly Workspace[]
  currentText: string
  workspaceName?: string
  busy: boolean
  error: string
}>()
const emit = defineEmits<{ close: []; submit: [text: string]; open: [result: FinderResult] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const field = useTemplateRef<HTMLElement>('field')
const id = useId()
const text = ref(props.currentText)
const highlighted = ref(0)
const title = computed(() => props.mode === 'board' && props.workspaceName
  ? `New board in ${props.workspaceName}`
  : titles[props.mode])
const results = computed(() => findEntries(props.workspaces, text.value))
const context = computed(() => props.mode === 'brief' || props.mode === 'instructions')
const resultId = (index: number) => `${id}-result-${index}`

watch(text, () => { highlighted.value = 0 })

function openResult(result?: FinderResult) {
  if (result && !props.busy) emit('open', result)
}

function searchKey(event: KeyboardEvent) {
  if (event.isComposing || props.busy) return
  if (event.key === 'Enter') {
    event.preventDefault()
    openResult(results.value[highlighted.value])
  }
  if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.value.length) {
    event.preventDefault()
    const delta = event.key === 'ArrowDown' ? 1 : -1
    highlighted.value = (highlighted.value + delta + results.value.length) % results.value.length
    void nextTick(() => document.getElementById(resultId(highlighted.value))?.scrollIntoView?.({ block: 'nearest' }))
  }
}

function submit() {
  if (!props.busy && (context.value || text.value.trim())) emit('submit', text.value)
}

function submitName(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  submit()
}

function close() {
  if (!props.busy) emit('close')
}

onMounted(() => {
  dialog.value?.showModal()
  field.value?.focus()
})

onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog"
    class="workspace-dialog"
    :aria-labelledby="id"
    @cancel.prevent="close"
  >
    <h2 :id="id">
      {{ title }}
    </h2>
    <div v-if="mode === 'finder'">
      <input
        ref="field"
        v-model="text"
        type="search"
        role="combobox"
        aria-label="Search workspaces and boards"
        aria-autocomplete="list"
        aria-expanded="true"
        :aria-controls="id + '-results'"
        :aria-activedescendant="results.length ? resultId(highlighted) : undefined"
        placeholder="Search workspaces and boards"
        @keydown="searchKey"
      >
      <div
        :id="id + '-results'"
        class="finder-results"
        role="listbox"
        aria-label="Search results"
      >
        <button
          v-for="(result, index) in results"
          :id="resultId(index)"
          :key="result.kind + result.entry.id"
          type="button"
          role="option"
          tabindex="-1"
          :aria-selected="index === highlighted"
          :disabled="busy"
          @mouseenter="highlighted = index"
          @click="openResult(result)"
        >
          <strong>{{ result.entry.name }}</strong>
          <span>{{ result.kind === 'board' ? result.workspaceName : 'Workspace' }}</span>
        </button>
      </div>
      <p v-if="!results.length">
        No matching workspaces or boards.
      </p>
    </div>
    <form
      v-else
      @submit.prevent="submit"
    >
      <label :for="id + '-field'">{{ context ? titles[mode] : mode === 'workspace' ? 'Workspace name' : 'Board name' }}</label>
      <textarea
        v-if="context"
        :id="id + '-field'"
        ref="field"
        v-model="text"
        rows="6"
        maxlength="20000"
      />
      <input
        v-else
        :id="id + '-field'"
        ref="field"
        v-model="text"
        required
        maxlength="120"
        @keydown.enter="submitName"
      >
      <div class="actions">
        <button
          type="button"
          :disabled="busy"
          @click="close"
        >
          Cancel
        </button>
        <button
          class="primary"
          type="submit"
          :disabled="busy || (!context && !text.trim())"
        >
          {{ context ? 'Save' : 'Create' }}
        </button>
      </div>
    </form>
    <p
      v-if="error"
      class="dialog-error"
      role="alert"
    >
      {{ error }}
    </p>
  </dialog>
</template>

<style scoped lang="scss">
.workspace-dialog {
  inline-size: min(29rem, calc(100vw - 32px));
  padding: 20px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: 0 16px 55px rgb(29 39 35 / 21%);

  &::backdrop {
    background: rgb(29 39 35 / 28%);
  }
}

h2 {
  margin: 0 0 12px;
  font-size: 1.15rem;
}

label {
  display: block;
  margin-block-end: 6px;
  font-size: 0.875rem;
}

input, textarea, button {
  padding: 8px 10px;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
  color: inherit;
  font: inherit;
}

input, textarea {
  inline-size: 100%;
}

textarea {
  resize: vertical;
}

button:enabled {
  cursor: pointer;
}

.actions {
  display: flex;
  justify-content: end;
  gap: 8px;
  margin-block-start: 14px;
}

.primary {
  background: #35523d;
  color: white;
}

.finder-results {
  display: grid;
  gap: 2px;
  max-block-size: min(45dvh, 23rem);
  margin-block-start: 7px;
  overflow: auto;

  button {
    display: grid;
    text-align: start;
    border-color: transparent;
    overflow-wrap: anywhere;

    &[aria-selected='true'] {
      background: #e0eadb;
    }
  }

  span {
    font-size: 0.8rem;
  }
}

.dialog-error {
  color: #a32e2e;
}
</style>

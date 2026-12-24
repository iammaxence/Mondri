<script setup lang="ts">
import { Search } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import WorkspaceIdentityEditor from './WorkspaceIdentityEditor.vue'
import type { WorkspacePigment } from '../domain/workspaceIdentity'
import { findEntries } from '../domain/finder'
import type { FinderResult } from '../domain/finder'
import type { WorkspaceEntry, DialogMode, Workspace } from '../domain/workspaceTypes'

const titles: Record<DialogMode, string> = {
  workspace: 'New workspace',
  board: 'New board',
  finder: 'Find a workspace or board',
  brief: 'Workspace brief',
  instructions: 'Board instructions',
  delete: 'Confirm deletion',
  identity: 'Liquid Identity',
}
const props = defineProps<{
  mode: DialogMode
  workspaces: readonly Workspace[]
  currentText: string
  workspaceName?: string
  deletion?: WorkspaceEntry
  identityPigments?: readonly WorkspacePigment[]
  identitySeed?: string
  busy: boolean
  error: string
}>()
const emit = defineEmits<{
  close: []
  submit: [text: string]
  open: [result: FinderResult]
  confirmDelete: []
  saveIdentity: [pigments: readonly WorkspacePigment[]]
}>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const field = useTemplateRef<HTMLElement>('field')
const id = useId()
const text = ref(props.currentText)
const highlighted = ref(0)
const title = computed(() => {
  if (props.deletion) {
    return `Delete ${props.deletion.kind}?`
  }
  if (props.mode === 'identity' && props.workspaceName) {
    return `Liquid Identity for ${props.workspaceName}`
  }
  if (props.mode === 'board' && props.workspaceName) {
    return `New board in ${props.workspaceName}`
  }
  return titles[props.mode]
})
const boardCount = computed(() => props.deletion?.kind === 'workspace' ? props.deletion.entry.boards.length : 0)
const results = computed(() => findEntries(props.workspaces, text.value))
const context = computed(() => props.mode === 'brief' || props.mode === 'instructions')
const resultId = (index: number) => `${id}-result-${index}`

watch(text, () => { highlighted.value = 0 })

function openResult(result?: FinderResult) {
  if (result && !props.busy) {
    emit('open', result)
  }
}

function searchKey(event: KeyboardEvent) {
  if (event.isComposing || props.busy) {
    return
  }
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
  if (!props.busy && (context.value || text.value.trim())) {
    emit('submit', text.value)
  }
}

function submitName(event: KeyboardEvent) {
  if (event.isComposing) {
    return
  }
  event.preventDefault()
  submit()
}

function close() {
  if (!props.busy) {
    emit('close')
  }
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
    :class="{ 'is-finder': mode === 'finder' }"
    :aria-labelledby="id"
    :aria-describedby="deletion ? id + '-description' : undefined"
    @cancel.prevent="close"
  >
    <h2 :id="id">
      {{ title }}
    </h2>
    <WorkspaceIdentityEditor
      v-if="mode === 'identity'"
      :pigments="identityPigments"
      :seed="identitySeed ?? ''"
      :busy="busy"
      @close="close"
      @save="emit('saveIdentity', $event)"
    />
    <template v-else-if="deletion">
      <p :id="id + '-description'">
        <template v-if="deletion.kind === 'workspace'">
          Permanently delete “{{ deletion.entry.name }}” and its
          {{ boardCount }} {{ boardCount === 1 ? 'board' : 'boards' }}?
        </template>
        <template v-else>
          Permanently delete the board “{{ deletion.entry.name }}”?
        </template>
      </p>
      <div class="actions">
        <button
          ref="field"
          type="button"
          :disabled="busy"
          @click="close"
        >
          Cancel
        </button>
        <button
          class="danger"
          type="button"
          :disabled="busy"
          @click="emit('confirmDelete')"
        >
          Delete {{ deletion.kind }}
        </button>
      </div>
    </template>
    <div v-else-if="mode === 'finder'">
      <div class="finder-input">
        <Search aria-hidden="true" />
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
      </div>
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
@use '../../../app/styles/abstracts';
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';

.workspace-dialog {
  @include liquid.surface(var(--shadow-overlay));

  inline-size: min(var(--size-dialog), calc(100vw - 2 * var(--space-5)));
  max-block-size: calc(100dvh - 2 * var(--space-5));
  padding: var(--space-6);
  border-radius: var(--dialog-radius);
  color: var(--color-text-primary);

  &::backdrop {
    background: var(--glass-overlay);
  }

  &.is-finder {
    inset: clamp(var(--space-7), 12dvh, 8rem) 0 auto;
    inline-size: min(var(--size-finder), calc(100vw - 2 * var(--space-5)));
    margin: 0 auto;
    background-image: radial-gradient(ellipse at 98% 0%, var(--color-selection), transparent 58%);
  }
}

h2 {
  margin: 0 0 var(--space-4);
  font-size: var(--font-size-heading);
  font-weight: var(--font-weight-semibold);
  letter-spacing: var(--tracking-title);
  line-height: var(--line-tight);
}

p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-body);
}

label {
  display: block;
  margin-block-end: var(--space-3);
  color: var(--color-text-secondary);
  font-size: var(--font-size-label);
  font-weight: var(--font-weight-medium);
}

input, textarea {
  @include controls.input;

  font-size: var(--font-size-body);
}

textarea {
  resize: vertical;
}

button {
  @include controls.button;
}

.actions {
  display: flex;
  justify-content: end;
  gap: var(--space-3);
  margin-block-start: var(--space-5);
}

.primary {
  border-color: var(--color-primary-active);
  background: var(--color-primary);
  color: var(--color-on-primary);

  &:enabled:hover,
  &:enabled:active {
    background: var(--color-primary-hover);
    color: var(--color-on-primary);
  }

  &:disabled {
    border-color: var(--color-border);
    background: var(--color-hover);
    color: var(--color-text-muted);
  }
}

.danger {
  border-color: var(--color-danger);
  background: var(--color-danger);
  color: var(--color-on-danger);

  &:enabled:hover,
  &:enabled:active {
    background: var(--color-danger-hover);
    color: var(--color-on-danger);
  }
}

.finder-input {
  position: relative;

  svg {
    position: absolute;
    inset: 50% auto auto var(--space-4);
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
    color: var(--color-text-muted);
    transform: translateY(-50%);
    pointer-events: none;
  }

  input {
    min-block-size: var(--size-touch);
    padding-inline-start: var(--space-9);
  }
}

.finder-results {
  display: grid;
  gap: var(--space-1);
  max-block-size: min(45dvh, 23rem);
  margin-block-start: var(--space-3);
  overflow: auto;

  + p {
    padding: var(--space-3) var(--space-4);
  }

  button {
    display: grid;
    padding: var(--space-3) var(--space-4);
    border-color: transparent;
    background: transparent;
    text-align: start;
    overflow-wrap: anywhere;

    &[aria-selected='true'] {
      border-color: var(--color-selection-border);
      background: var(--color-selection);
      color: var(--color-selection-ink);
    }
  }

  strong {
    color: var(--color-text-primary);
    font-size: var(--font-size-body);
    font-weight: var(--font-weight-semibold);
  }

  span {
    color: var(--color-text-secondary);
    font-size: var(--font-size-caption);
  }
}

.dialog-error {
  margin-block-start: var(--space-3);
  color: var(--color-danger);
}

@include abstracts.at-most(compact) {
  .workspace-dialog {
    padding: var(--space-5);
  }
}
</style>

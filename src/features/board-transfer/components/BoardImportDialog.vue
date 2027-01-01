<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { boardTransferApi } from '../services/boardTransferApi'
import type { ImportSummary, ImportedBoard } from '../services/boardTransferApi'

const props = defineProps<{
  workspaces: readonly { id: string; name: string }[]
  initialWorkspaceId?: string
  commit: (create: () => Promise<ImportedBoard>) => Promise<boolean>
  saveError: string
}>()
const emit = defineEmits<{ close: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const workspaceId = ref(props.initialWorkspaceId ?? props.workspaces[0]?.id ?? '')
const file = shallowRef<File>()
const approved = shallowRef<{ file: File; workspaceId: string; summary: ImportSummary }>()
const applyInstructions = ref(false)
const busy = ref(false)
const problem = ref('')
const workspaceName = computed(() => props.workspaces.find(workspace => workspace.id === workspaceId.value)?.name)
onMounted(() => dialog.value?.showModal())

function changeFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0]
  resetApproval()
}

function resetApproval() {
  approved.value = undefined
  applyInstructions.value = false
  problem.value = ''
}

async function submit() {
  if (!file.value || !workspaceId.value || busy.value) {
    return
  }
  busy.value = true
  problem.value = ''
  try {
    const current = approved.value
    if (current?.file === file.value && current.workspaceId === workspaceId.value) {
      const useInstructions = applyInstructions.value
      if (await props.commit(() => boardTransferApi.import(current.workspaceId, current.file, useInstructions))) {
        emit('close')
      }
    } else {
      const selectedFile = file.value
      const selectedWorkspace = workspaceId.value
      const summary = await boardTransferApi.inspect(selectedWorkspace, selectedFile)
      approved.value = { file: selectedFile, workspaceId: selectedWorkspace, summary }
    }
  } catch (error) {
    problem.value = error instanceof Error ? error.message : 'Mondri could not open this archive.'
  } finally {
    busy.value = false
  }
}

function cancel() {
  if (!busy.value) {
    emit('close')
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="board-import"
    aria-labelledby="board-import-title"
    @cancel.prevent="cancel"
  >
    <form
      :aria-busy="busy"
      @submit.prevent="submit"
    >
      <h2 id="board-import-title">
        Import board
      </h2>
      <label>
        Archive
        <input
          type="file"
          accept=".zip,application/zip"
          :disabled="busy"
          @change="changeFile"
        >
      </label>
      <label>
        Destination workspace
        <select
          v-model="workspaceId"
          :disabled="busy"
          @change="resetApproval"
        >
          <option
            v-for="workspace in workspaces"
            :key="workspace.id"
            :value="workspace.id"
          >
            {{ workspace.name }}
          </option>
        </select>
      </label>
      <dl v-if="approved">
        <dt>New board</dt><dd>{{ approved.summary.name }}</dd>
        <dt>Workspace</dt><dd>{{ workspaceName }}</dd>
        <dt>Elements</dt><dd>{{ approved.summary.elements }}</dd>
        <dt>Connections</dt><dd>{{ approved.summary.connections }}</dd>
        <dt>Images</dt><dd>{{ approved.summary.images }}</dd>
      </dl>
      <fieldset v-if="approved?.summary.instructions.trim()">
        <legend>Instructions from the archive</legend>
        <pre tabindex="0">{{ approved.summary.instructions }}</pre>
        <label class="instruction-choice">
          <input
            v-model="applyInstructions"
            type="checkbox"
            :disabled="busy"
          >
          Use these instructions in future LLM exports
        </label>
      </fieldset>
      <p
        v-if="problem || saveError"
        role="alert"
      >
        {{ problem || saveError }}
      </p>
      <footer>
        <button
          type="button"
          :disabled="busy"
          @click="cancel"
        >
          Cancel
        </button>
        <button
          type="submit"
          :disabled="busy || !file || !workspaceId"
        >
          {{ approved ? (busy ? 'Importing…' : 'Confirm import') : (busy ? 'Validating…' : 'Validate archive') }}
        </button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';

.board-import {
  @include liquid.surface(var(--shadow-overlay));
  inline-size: min(var(--size-dialog), calc(100% - var(--space-7)));
  padding: var(--space-6);
  border-radius: var(--dialog-radius);
  color: var(--color-text-primary);

  &::backdrop { background: var(--glass-overlay); }

  form, label {
    display: grid;
    gap: var(--space-3);
  }

  form { gap: var(--space-5); }
  h2, p, dl, dd { margin: 0; }
  p { color: var(--color-danger); }

  dl {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: var(--space-2) var(--space-4);
    overflow-wrap: anywhere;
  }

  fieldset {
    display: grid;
    min-inline-size: 0;
    margin: 0;
    padding: var(--space-3);
    gap: var(--space-3);
    border: 0;
  }

  pre {
    max-block-size: var(--size-dialog);
    overflow: auto;
    margin: 0;
    font: inherit;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .instruction-choice {
    grid-template-columns: auto 1fr;
    align-items: start;
  }

  input[type='file'], select { @include controls.input; }
  button { @include controls.button; }
  button[type='submit']:enabled { @include liquid.active; }

  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-3);
  }
}
</style>

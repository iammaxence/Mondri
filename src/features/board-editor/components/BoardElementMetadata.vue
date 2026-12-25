<script setup lang="ts">
import { Plus, Settings2, Trash2 } from '@lucide/vue'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import type { BoardElement } from '../../../shared/boardScene'
import type { ElementField, ElementMetadata, ElementType, ElementTypeDraft, FieldKind } from '../../../shared/elementMetadata'
import { applyElementType, emptyMetadata, fieldKinds, maxElementFields, sameElementMetadata } from '../domain/boardMetadata'
import { elementTypeApi } from '../services/elementTypeApi'
import ElementTypeEditor from './ElementTypeEditor.vue'

const props = defineProps<{ element: BoardElement }>()
const emit = defineEmits<{ save: [name: string, metadata: ElementMetadata] }>()
const name = ref('')
const details = shallowRef(emptyMetadata)
const types = shallowRef<readonly ElementType[]>([])
const loadState = ref<'loading' | 'ready' | 'failed'>('loading')
const editingTypes = ref(false)
const typeError = ref('')
const valid = computed(() => Boolean(name.value.trim()) && details.value.fields.length <= maxElementFields &&
  details.value.fields.every(field => field.name.trim()))
const dirty = computed(() => name.value.trim() !== (props.element.name ?? '') ||
  !sameElementMetadata(details.value, props.element.metadata ?? emptyMetadata))

watch([() => props.element.name, () => props.element.metadata] as const, ([currentName, metadata]) => {
  name.value = currentName ?? ''
  details.value = metadata ?? emptyMetadata
}, { immediate: true })

async function loadTypes() {
  loadState.value = 'loading'
  try {
    types.value = await elementTypeApi.list()
    loadState.value = 'ready'
  } catch {
    loadState.value = 'failed'
  }
}

async function saveType(draft: ElementTypeDraft, id?: string) {
  const type = await elementTypeApi.save(draft, id)
  types.value = [...types.value.filter(item => item.id !== type.id), type]
    .sort((left, right) => left.name.localeCompare(right.name))
}

function chooseType(select: HTMLSelectElement) {
  const type = types.value.find(item => item.id === select.value)
  const next = applyElementType(details.value, type)
  if (next.fields.length <= maxElementFields) {
    details.value = next
    typeError.value = ''
  } else {
    select.value = details.value.type?.id ?? ''
    typeError.value = 'Remove some fields before applying this type. An element can have up to 50 fields.'
  }
}

function addField() {
  const field: ElementField = { id: crypto.randomUUID(), name: '', kind: 'text', value: null }
  details.value = { ...details.value, fields: [...details.value.fields, field] }
}

function editField(id: string, patch: Partial<Omit<ElementField, 'id'>>) {
  details.value = { ...details.value, fields: details.value.fields.map(field => field.id === id ? { ...field, ...patch } : field) }
}

function removeField(id: string) {
  details.value = { ...details.value, fields: details.value.fields.filter(field => field.id !== id) }
  typeError.value = ''
}

function editValue(field: ElementField, input: HTMLInputElement) {
  if (field.kind === 'number' && input.validity.badInput) {
    return
  }
  const value = input.value === '' ? null : field.kind === 'number' ? input.valueAsNumber : input.value
  editField(field.id, { value })
}

function submit() {
  if (valid.value) {
    emit('save', name.value, details.value)
  }
}

onMounted(loadTypes)
</script>

<template>
  <div class="board-element-metadata">
    <ElementTypeEditor
      v-if="editingTypes"
      :types="types"
      :save-type="saveType"
      @close="editingTypes = false"
    />
    <form
      v-show="!editingTypes"
      @submit.prevent="submit"
    >
      <label>
        Name
        <input
          v-model="name"
          maxlength="120"
          required
        >
      </label>
      <label>
        Notes
        <textarea
          :value="details.notes"
          rows="3"
          maxlength="20000"
          @input="details = { ...details, notes: ($event.target as HTMLTextAreaElement).value }"
        />
      </label>
      <div class="metadata-type">
        <div class="metadata-section-heading">
          <h3>Element type</h3>
          <button
            class="metadata-secondary"
            type="button"
            :disabled="loadState !== 'ready'"
            @click="editingTypes = true"
          >
            <Settings2 aria-hidden="true" /> Manage types
          </button>
        </div>
        <select
          aria-label="Element type"
          :value="details.type?.id ?? ''"
          :disabled="loadState !== 'ready'"
          @change="chooseType($event.target as HTMLSelectElement)"
        >
          <option value="">
            No type
          </option>
          <option
            v-if="details.type && !types.some(type => type.id === details.type?.id)"
            :value="details.type.id"
          >
            {{ details.type.name }}
          </option>
          <option
            v-for="type in types"
            :key="type.id"
            :value="type.id"
          >
            {{ details.type?.id === type.id ? details.type.name : type.name }}
          </option>
        </select>
        <p
          v-if="loadState === 'failed'"
          class="metadata-error"
          role="alert"
        >
          Could not load reusable types.
          <button
            type="button"
            @click="loadTypes"
          >
            Retry
          </button>
        </p>
        <p
          v-if="typeError"
          class="metadata-error"
          role="alert"
        >
          {{ typeError }}
        </p>
      </div>
      <div class="metadata-section-heading">
        <h3>Fields</h3>
        <button
          class="metadata-secondary"
          type="button"
          :disabled="details.fields.length >= maxElementFields"
          @click="addField"
        >
          <Plus aria-hidden="true" /> Add field
        </button>
      </div>
      <fieldset
        v-for="(field, index) in details.fields"
        :key="field.id"
        class="metadata-field"
      >
        <legend>{{ field.name || 'Field ' + (index + 1) }}</legend>
        <label>
          Field name
          <input
            :value="field.name"
            maxlength="120"
            required
            @input="editField(field.id, { name: ($event.target as HTMLInputElement).value })"
          >
        </label>
        <label>
          Field type
          <select
            :value="field.kind"
            @change="editField(field.id, { kind: ($event.target as HTMLSelectElement).value as FieldKind, value: null })"
          >
            <option
              v-for="kind in fieldKinds"
              :key="kind"
              :value="kind"
            >{{ kind }}</option>
          </select>
        </label>
        <label class="metadata-value">
          Value
          <select
            v-if="field.kind === 'boolean'"
            :key="field.kind"
            :value="field.value === null ? '' : String(field.value)"
            @change="editField(field.id, { value: ($event.target as HTMLSelectElement).value === '' ? null : ($event.target as HTMLSelectElement).value === 'true' })"
          >
            <option value="">Unset</option>
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
          <input
            v-else
            :key="field.kind"
            :type="field.kind"
            :value="field.value ?? ''"
            maxlength="20000"
            step="any"
            @input="editValue(field, $event.target as HTMLInputElement)"
          >
        </label>
        <button
          class="inspector-icon inspector-remove"
          type="button"
          :aria-label="'Remove field ' + (field.name || index + 1)"
          @click="removeField(field.id)"
        >
          <Trash2 aria-hidden="true" />
        </button>
      </fieldset>
      <div class="metadata-actions">
        <button
          class="metadata-primary"
          type="submit"
          :disabled="!valid || !dirty"
        >
          Save details
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/abstracts';

.board-element-metadata {
  :deep(form), :deep(fieldset), :deep(label), .metadata-type {
    display: grid;
    gap: var(--space-2);
    min-inline-size: 0;
  }

  :deep(form) {
    gap: var(--space-4);
  }

  :deep(fieldset) {
    margin: 0;
    padding: 0;
    border: 0;
  }

  :deep(legend), h3 {
    margin: 0;
    overflow-wrap: anywhere;
    color: var(--color-text-primary);
    font-size: var(--font-size-label);
    font-weight: var(--font-weight-semibold);
  }

  .metadata-section-heading {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-2);

    .metadata-secondary {
      min-block-size: var(--size-control-sm);
      border-color: transparent;
      background: transparent;
      color: var(--color-primary-active);

      &:disabled { color: var(--color-text-disabled); }
      &:enabled:hover { background: var(--color-selection); }
    }
  }

  .metadata-type {
    padding-block: var(--space-3);
    border-block: var(--border-width) solid var(--color-border);
  }

  :deep(.metadata-field) {
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto;
    align-items: end;
    gap: var(--space-3) var(--space-2);
    padding: var(--space-3);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-raised);
  }

  :deep(.metadata-field legend) {
    max-inline-size: 100%;
    padding-inline: var(--space-2);
  }

  .metadata-field > label:nth-of-type(2), .metadata-value {
    grid-column: span 2;
  }

  @include abstracts.at-most(compact) {
    :deep(.metadata-field) {
      grid-template-columns: minmax(0, 1fr) auto;

      > label { grid-column: 1 / -1; }
    }

    :deep(.metadata-field .inspector-remove) {
      grid-column: 2;
    }
  }

  :deep(textarea) {
    max-inline-size: 100%;
    resize: vertical;
  }

  :deep(.metadata-actions) {
    position: sticky;
    inset-block-end: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-3);
    margin-inline: calc(-1 * var(--inspector-gutter));
    padding: var(--space-3) var(--inspector-gutter);
    border-block-start: var(--border-width) solid var(--color-border);
    background: var(--color-surface);
  }

  :deep(.metadata-error) {
    margin: 0;
    color: var(--color-danger);
  }
}
</style>

<script setup lang="ts">
import { Plus, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'
import type { ElementType, ElementTypeDraft, FieldDefinition } from '../../../shared/elementMetadata'
import { fieldKinds, maxElementFields } from '../domain/boardMetadata'

const props = defineProps<{
  types: readonly ElementType[]
  saveType: (draft: ElementTypeDraft, id?: string) => Promise<void>
}>()
const emit = defineEmits<{ close: [] }>()

const selectedId = ref('')
const name = ref('')
const fields = ref<FieldDefinition[]>([])
const saving = ref(false)
const error = ref('')
const valid = computed(() => Boolean(name.value.trim()) && fields.value.every(field => field.name.trim()))

function selectType(id: string) {
  const type = props.types.find(type => type.id === id)
  selectedId.value = id
  name.value = type?.name ?? ''
  fields.value = type ? [...type.fields] : []
  error.value = ''
}

function addField() {
  fields.value = [...fields.value, { id: crypto.randomUUID(), name: '', kind: 'text' }]
}

function editField(id: string, patch: Partial<Pick<FieldDefinition, 'name' | 'kind'>>) {
  fields.value = fields.value.map(field => field.id === id ? { ...field, ...patch } : field)
}

async function submit() {
  if (!valid.value || saving.value) {
    return
  }
  saving.value = true
  error.value = ''
  try {
    await props.saveType({ name: name.value, fields: fields.value }, selectedId.value || undefined)
    emit('close')
  } catch (failure) {
    error.value = failure instanceof Error ? failure.message : 'Could not save the element type.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form
    class="element-type-editor"
    @submit.prevent="submit"
  >
    <fieldset :disabled="saving">
      <legend>Manage reusable types</legend>
      <label>
        Type to edit
        <select
          :value="selectedId"
          @change="selectType(($event.target as HTMLSelectElement).value)"
        >
          <option value="">New type</option>
          <option
            v-for="type in types"
            :key="type.id"
            :value="type.id"
          >{{ type.name }}</option>
        </select>
      </label>
      <label>
        Type name
        <input
          v-model="name"
          required
          maxlength="120"
        >
      </label>
      <fieldset
        v-for="(field, index) in fields"
        :key="field.id"
        class="metadata-field"
      >
        <legend>Preset field {{ index + 1 }}</legend>
        <label>
          Field name
          <input
            :value="field.name"
            required
            maxlength="120"
            @input="editField(field.id, { name: ($event.target as HTMLInputElement).value })"
          >
        </label>
        <label>
          Field type
          <select
            :value="field.kind"
            @change="editField(field.id, { kind: ($event.target as HTMLSelectElement).value as FieldDefinition['kind'] })"
          >
            <option
              v-for="kind in fieldKinds"
              :key="kind"
              :value="kind"
            >{{ kind }}</option>
          </select>
        </label>
        <button
          class="inspector-icon inspector-remove"
          type="button"
          :aria-label="'Remove preset field ' + (field.name || index + 1)"
          @click="fields = fields.filter(item => item.id !== field.id)"
        >
          <Trash2 aria-hidden="true" />
        </button>
      </fieldset>
      <button
        type="button"
        :disabled="fields.length >= maxElementFields"
        @click="addField"
      >
        <Plus aria-hidden="true" /> Add preset field
      </button>
    </fieldset>
    <p
      v-if="error"
      class="metadata-error"
      role="alert"
    >
      {{ error }}
    </p>
    <div class="metadata-actions">
      <button
        type="button"
        :disabled="saving"
        @click="emit('close')"
      >
        Cancel
      </button>
      <button
        class="metadata-primary"
        type="submit"
        :disabled="!valid || saving"
      >
        {{ saving ? 'Saving…' : 'Save type' }}
      </button>
    </div>
  </form>
</template>

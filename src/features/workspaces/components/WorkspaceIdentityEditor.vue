<script setup lang="ts">
import { Check } from '@lucide/vue'
import { computed, shallowRef } from 'vue'
import LiquidComposition from '../../../shared/liquid-composition/LiquidComposition.vue'
import { resolveWorkspacePigments, toggleWorkspacePigment, workspaceIdentityPresets, workspacePigmentColor, workspacePigments } from '../domain/workspaceIdentity'
import type { WorkspacePigment } from '../domain/workspaceIdentity'

const props = defineProps<{
  pigments?: readonly WorkspacePigment[]
  seed: string
  busy: boolean
}>()
const emit = defineEmits<{ close: []; save: [pigments: readonly WorkspacePigment[]] }>()
const selected = shallowRef(resolveWorkspacePigments(props.pigments))
const colors = computed(() => selected.value.map(workspacePigmentColor))

function matchesPreset(pigments: readonly WorkspacePigment[]) {
  return selected.value.length === pigments.length && pigments.every((pigment, index) => selected.value[index] === pigment)
}

function save() {
  if (!props.busy) {
    emit('save', selected.value)
  }
}
</script>

<template>
  <form
    class="identity-form"
    @submit.prevent="save"
  >
    <LiquidComposition
      :colors="colors"
      :seed="seed"
    />
    <fieldset :disabled="busy">
      <legend>Presets</legend>
      <div class="identity-presets">
        <button
          v-for="preset in workspaceIdentityPresets"
          :key="preset.name"
          type="button"
          :aria-pressed="matchesPreset(preset.pigments)"
          @click="selected = preset.pigments"
        >
          <span
            class="preset-swatches"
            aria-hidden="true"
          >
            <i
              v-for="pigment in preset.pigments"
              :key="pigment"
              :style="{ backgroundColor: workspacePigmentColor(pigment) }"
            />
          </span>
          {{ preset.name }}
        </button>
      </div>
    </fieldset>
    <fieldset :disabled="busy">
      <legend>Pigments</legend>
      <div class="identity-pigments">
        <button
          v-for="pigment in workspacePigments"
          :key="pigment.id"
          type="button"
          :aria-pressed="selected.includes(pigment.id)"
          :disabled="selected.length === 1 && selected[0] === pigment.id"
          @click="selected = toggleWorkspacePigment(selected, pigment.id)"
        >
          <span
            class="pigment-swatch"
            :style="{ backgroundColor: workspacePigmentColor(pigment.id) }"
            aria-hidden="true"
          />
          {{ pigment.label }}
          <Check
            v-if="selected.includes(pigment.id)"
            class="pigment-check"
            aria-hidden="true"
          />
        </button>
      </div>
      <p class="identity-accent">
        Navigation accent
        <strong>{{ workspacePigments.find(pigment => pigment.id === selected[0])?.label }}</strong>
      </p>
    </fieldset>
    <div class="identity-actions">
      <button
        type="button"
        :disabled="busy"
        @click="emit('close')"
      >
        Cancel
      </button>
      <button
        class="save-identity"
        type="submit"
        :disabled="busy"
      >
        Save identity
      </button>
    </div>
  </form>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';

.identity-form {
  display: grid;
  gap: var(--space-5);
}

fieldset {
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: none;

  &:disabled {
    opacity: 0.65;
  }
}

legend {
  margin-block-end: var(--space-2);
  padding: 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-label);
  font-weight: var(--font-weight-semibold);
}

.identity-presets,
.identity-pigments {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

button {
  @include controls.button;

  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

button[aria-pressed='true'] {
  border-color: var(--color-selection-outline);
  background: var(--color-selection);
  color: var(--color-selection-ink);
}

.preset-swatches {
  display: flex;
  gap: var(--space-1);
}

.preset-swatches i,
.pigment-swatch {
  inline-size: var(--space-3);
  block-size: var(--space-3);
  border-radius: var(--radius-round);
}

.pigment-check {
  inline-size: var(--size-icon);
  block-size: var(--size-icon);
}

.identity-accent {
  margin: var(--space-3) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);

  strong {
    margin-inline-start: var(--space-1);
    color: var(--color-text-primary);
  }
}

.identity-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-3);
}

.save-identity {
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
</style>

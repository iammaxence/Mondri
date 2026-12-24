<script setup lang="ts">
import { headingSizes } from '../domain/boardText'
import type { TextAlignment, TextStyle } from '../../../shared/boardScene'

const style = defineModel<TextStyle>({ required: true })
const alignments: readonly TextAlignment[] = ['left', 'center', 'right']

function changeSize(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.validity.valid && input.valueAsNumber > 0) {
    style.value = { ...style.value, fontSize: input.valueAsNumber }
  }
}

function restoreSize(event: FocusEvent) {
  const input = event.target as HTMLInputElement
  input.value = String(style.value.fontSize)
}
</script>

<template>
  <div class="text-controls">
    <div
      class="text-options"
      role="group"
      aria-label="Heading size"
    >
      <button
        v-for="heading in headingSizes"
        :key="heading.label"
        type="button"
        :title="heading.size + ' px'"
        :aria-pressed="style.fontSize === heading.size"
        @click="style = { ...style, fontSize: heading.size }"
      >
        {{ heading.label }}
      </button>
    </div>
    <label class="text-size">
      Size in px
      <input
        type="number"
        min="1"
        max="512"
        :value="style.fontSize"
        @input="changeSize"
        @blur="restoreSize"
      >
    </label>
    <div
      class="text-options"
      role="group"
      aria-label="Text alignment"
    >
      <button
        v-for="alignment in alignments"
        :key="alignment"
        type="button"
        :aria-pressed="alignment === style.alignment"
        @click="style = { ...style, alignment }"
      >
        {{ alignment }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';

.text-controls {
  display: grid;
  gap: var(--space-3);
}

.text-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-1);

  button {
    @include controls.control;

    padding: var(--space-1);
    background: transparent;
    font-size: var(--font-size-label);
    text-transform: capitalize;

    &:hover,
    &[aria-pressed='true'] {
      background: var(--color-selection);
      color: var(--color-selection-ink);
    }

    &[aria-pressed='true'] {
      border-color: var(--color-selection-outline);
      font-weight: var(--font-weight-semibold);
    }
  }
}

.text-size {
  display: grid;
  grid-template-columns: 1fr minmax(4rem, 5rem);
  align-items: center;
  gap: var(--space-3);
  padding-inline: var(--space-1);
  color: var(--color-text-secondary);
  font-size: var(--font-size-label);

  input {
    @include controls.input;

    min-block-size: var(--size-control-sm);
    padding: var(--space-1) var(--space-2);
    color: var(--color-text-primary);
  }
}
</style>

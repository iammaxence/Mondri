<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { ref, useId } from 'vue'

defineProps<{ label: string }>()
const expanded = ref(false)
const contentId = useId()
</script>

<template>
  <div class="appearance-section">
    <button
      class="appearance-toggle"
      type="button"
      :aria-expanded="expanded"
      :aria-controls="contentId"
      @click="expanded = !expanded"
    >
      {{ label }}
      <span
        class="appearance-preview"
        aria-hidden="true"
      >
        <slot name="preview" />
      </span>
      <ChevronDown aria-hidden="true" />
    </button>
    <div
      :id="contentId"
      class="appearance-content"
      :class="{ 'is-expanded': expanded }"
      :inert="!expanded || undefined"
    >
      <div class="appearance-clip">
        <div class="appearance-fields">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.appearance-section {
  border-block-start: var(--border-width) solid var(--color-border);
}

.appearance-toggle {
  --button-border: transparent;
  --button-surface: transparent;
  --button-text: var(--color-text-primary);

  justify-content: flex-start;
  inline-size: 100%;
  min-block-size: var(--size-control);
  text-align: start;
  transition: background-color var(--duration-fast) var(--easing-standard);

  svg {
    color: var(--color-text-secondary);
    transition: transform var(--duration-standard) var(--easing-standard), color var(--duration-fast) var(--easing-standard);
  }

  &[aria-expanded='true'] svg {
    color: var(--color-primary-active);
    transform: rotate(180deg);
  }
}

.appearance-preview {
  display: inline-flex;
  margin-inline-start: auto;
}

.appearance-content {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows var(--duration-standard) var(--easing-standard);

  &.is-expanded {
    grid-template-rows: 1fr;
  }
}

.appearance-clip {
  min-block-size: 0;
  overflow: hidden;
}

.appearance-fields {
  display: grid;
  gap: var(--space-4);
  padding: var(--space-2) var(--space-3) var(--space-4);
}
</style>

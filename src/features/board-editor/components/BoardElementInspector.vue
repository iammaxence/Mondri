<script setup lang="ts">
import { Link2, SlidersHorizontal, X } from '@lucide/vue'
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import type { BoardElement } from '../../../shared/boardScene'

defineProps<{ element: BoardElement }>()
const emit = defineEmits<{ close: [] }>()
const tab = defineModel<'details' | 'connections'>('tab', { required: true })
const detailsOpened = ref(tab.value === 'details')
const panel = useTemplateRef<HTMLElement>('panel')

watch(tab, value => {
  if (value === 'details') {
    detailsOpened.value = true
  }
})
onMounted(() => panel.value?.focus({ preventScroll: true }))
</script>

<template>
  <aside
    ref="panel"
    class="board-element-inspector"
    aria-label="Element inspector"
    tabindex="-1"
    @keydown.esc.stop="emit('close')"
  >
    <div class="inspector-header">
      <header class="inspector-heading">
        <div>
          <p>Element inspector</p>
          <h2 :title="element.name">
            {{ element.name }}
          </h2>
        </div>
        <button
          class="inspector-icon"
          type="button"
          aria-label="Close inspector"
          title="Close inspector"
          @click="emit('close')"
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div
        class="inspector-switch"
        role="group"
        aria-label="Inspector section"
      >
        <button
          type="button"
          :aria-pressed="tab === 'details'"
          @click="tab = 'details'"
        >
          <SlidersHorizontal aria-hidden="true" />
          Details
        </button>
        <button
          type="button"
          :aria-pressed="tab === 'connections'"
          @click="tab = 'connections'"
        >
          <Link2 aria-hidden="true" />
          Connections
        </button>
      </div>
    </div>
    <div
      v-if="detailsOpened"
      v-show="tab === 'details'"
      class="inspector-body"
    >
      <slot name="details" />
    </div>
    <div
      v-show="tab === 'connections'"
      class="inspector-body"
    >
      <slot name="connections" />
    </div>
  </aside>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';
@use '../../../app/styles/abstracts';

.board-element-inspector {
  --inspector-gutter: var(--space-5);

  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-block-size: 0;
  min-inline-size: 0;
  border-inline-start: var(--border-width) solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text-primary);
  font-size: var(--font-size-label);

  @include abstracts.at-most(compact) {
    --inspector-gutter: var(--space-4);
  }

  :deep(button) {
    @include controls.button;
    @include abstracts.focus-ring;

    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-3);
    min-inline-size: 0;
    padding: var(--space-2) var(--space-3);
    overflow-wrap: anywhere;
  }

  :deep(label) {
    color: var(--color-text-secondary);
    font-weight: var(--font-weight-medium);
  }

  :deep(input), :deep(select), :deep(textarea) {
    @include controls.input;
    @include abstracts.focus-ring;

    padding: var(--space-2) var(--space-3);
    color: var(--color-text-primary);
    font-weight: var(--font-weight-regular);
  }

  :deep(svg) {
    flex: none;
    inline-size: var(--size-icon);
    block-size: var(--size-icon);
  }

  :deep(.inspector-icon) {
    inline-size: var(--size-control);
    min-block-size: var(--size-control);
    flex: none;
    padding: 0;
    border-color: transparent;
    background: transparent;
  }

  :deep(.inspector-remove:enabled:hover) {
    background: var(--color-danger-surface);
    color: var(--color-danger);
  }

  :deep(.metadata-primary:enabled), :deep(.add-connection:enabled) {
    @include liquid.active;
    border-color: var(--color-primary-active);

    &:hover {
      background-image: none;
      background-color: var(--color-primary-hover);
      color: var(--color-on-primary);
    }
  }

  @media (pointer: coarse) {
    :deep(button), :deep(input), :deep(select) {
      min-block-size: var(--size-touch);
    }

    :deep(.inspector-icon) {
      inline-size: var(--size-touch);
    }
  }
}

.inspector-header {
  @include liquid.surface(var(--shadow-subtle));

  display: grid;
  gap: var(--space-4);
  padding: var(--space-4) var(--inspector-gutter);
  border-width: 0 0 var(--border-width);
}

.inspector-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-3);

  > div {
    position: relative;
    min-inline-size: 0;
    padding-inline-start: var(--space-4);

    &::before {
      @include liquid.chip(var(--color-primary), var(--pigment-cobalt-depth));

      position: absolute;
      inset: var(--space-1) auto var(--space-1) 0;
      inline-size: var(--space-2);
      border-radius: var(--radius-xs);
      content: '';
    }
  }

  h2, p {
    margin: 0;
  }

  p {
    color: var(--color-text-secondary);
    font-size: var(--font-size-caption);
  }

  h2 {
    overflow: hidden;
    font-size: var(--font-size-heading);
    font-weight: var(--font-weight-semibold);
    letter-spacing: var(--tracking-title);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.inspector-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1);
  padding: var(--space-1);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-background);

  button {
    min-block-size: var(--size-control-sm);
    border-color: transparent;
    background: transparent;
  }

  button[aria-pressed='true'] {
    border-color: var(--color-border-control);
    background: var(--color-surface-raised);
    color: var(--color-primary-active);
    box-shadow: var(--shadow-subtle);
  }

  @include abstracts.at-most(compact) {
    button {
      padding-inline: var(--space-1);
      font-size: var(--font-size-caption);
      white-space: nowrap;
    }

    svg { display: none; }
  }
}

.inspector-body {
  min-block-size: 0;
  overflow: auto;
  overscroll-behavior: contain;
  padding: var(--space-4) var(--inspector-gutter) 0;
}
</style>

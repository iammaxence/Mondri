<script setup lang="ts">
import { Link2, SlidersHorizontal, X } from '@lucide/vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { BoardElement, ShapeStyle } from '../../../shared/boardScene'
import { defaultShapeStyle, isBoardShape, readShapeStyle, shapeRadiusPresets } from '../domain/shapes'

const props = defineProps<{ element: BoardElement }>()
const emit = defineEmits<{ close: []; shapeStyle: [style: ShapeStyle] }>()
const tab = defineModel<'details' | 'connections'>('tab', { required: true })
const detailsOpened = ref(tab.value === 'details')
const panel = useTemplateRef<HTMLElement>('panel')
const shapeStyle = computed(() => isBoardShape(props.element) ? readShapeStyle(props.element) : undefined)

function changeShapeStyle(patch: Partial<ShapeStyle>) {
  if (shapeStyle.value) {
    emit('shapeStyle', { ...shapeStyle.value, ...patch })
  }
}

function changeCornerRadius(input: HTMLInputElement) {
  const cornerRadius = input.valueAsNumber
  if (Number.isFinite(cornerRadius) && cornerRadius >= 0) {
    changeShapeStyle({ cornerRadius })
  } else if (shapeStyle.value) {
    input.value = String(shapeStyle.value.cornerRadius)
  }
}

watch(tab, value => {
  if (value === 'details') {
    detailsOpened.value = true
  }
})
defineExpose({ focus: () => panel.value?.focus({ preventScroll: true }) })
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
      <section
        v-if="shapeStyle"
        class="shape-appearance"
        aria-label="Shape appearance"
      >
        <h3>Appearance</h3>
        <label>
          Background
          <input
            type="color"
            :value="shapeStyle.background ?? defaultShapeStyle.background"
            @change="changeShapeStyle({ background: ($event.target as HTMLInputElement).value })"
          >
        </label>
        <div class="appearance-options">
          <button
            type="button"
            :aria-pressed="shapeStyle.background === defaultShapeStyle.background"
            @click="changeShapeStyle({ background: defaultShapeStyle.background })"
          >
            White
          </button>
          <button
            type="button"
            :aria-pressed="shapeStyle.background === null"
            @click="changeShapeStyle({ background: null })"
          >
            Transparent
          </button>
        </div>
        <template v-if="element.kind === 'rectangle' || element.kind === 'diamond'">
          <label>
            Border radius (px)
            <input
              type="number"
              min="0"
              step="any"
              :value="shapeStyle.cornerRadius"
              @change="changeCornerRadius($event.target as HTMLInputElement)"
            >
          </label>
          <div
            class="appearance-options"
            role="group"
            aria-label="Border radius presets"
          >
            <button
              v-for="radius in shapeRadiusPresets"
              :key="radius"
              type="button"
              :aria-pressed="shapeStyle.cornerRadius === radius"
              @click="changeShapeStyle({ cornerRadius: radius })"
            >
              {{ radius }} px
            </button>
          </div>
        </template>
      </section>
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

.shape-appearance {
  display: grid;
  gap: var(--space-3);
  margin-block-end: var(--space-4);
  padding-block-end: var(--space-4);
  border-block-end: var(--border-width) solid var(--color-border);

  h3 {
    margin: 0;
    font-size: var(--font-size-body);
    font-weight: var(--font-weight-semibold);
  }

  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  input[type='color'] {
    inline-size: var(--size-touch);
    block-size: var(--size-control);
    padding: var(--space-2);
    cursor: pointer;
  }

  input[type='number'] {
    inline-size: var(--space-11);
  }
}

.appearance-options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);

  button[aria-pressed='true'] {
    border-color: var(--color-focus);
    background: var(--color-selection);
    color: var(--color-selection-ink);
  }
}
</style>

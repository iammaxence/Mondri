<script setup lang="ts">
import { Link2, SlidersHorizontal, X } from '@lucide/vue'
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { BoardElement, ShapeStyle } from '../../../shared/boardScene'
import { pencilColors } from '../domain/pencil'
import { defaultShapeStyle, isBoardShape, readShapeStyle, shapeRadiusPresets } from '../domain/shapes'
import BoardAppearanceSection from './BoardAppearanceSection.vue'

const props = defineProps<{ element: BoardElement }>()
const emit = defineEmits<{ close: []; nameVisibility: [visible: boolean]; shapeStyle: [style: ShapeStyle] }>()
const tab = defineModel<'details' | 'connections'>('tab', { required: true })
const detailsOpened = ref(tab.value === 'details')
const panel = useTemplateRef<HTMLElement>('panel')
const shapeStyle = computed(() => isBoardShape(props.element) ? readShapeStyle(props.element) : undefined)
const borderColors = [{ label: 'Black', value: defaultShapeStyle.borderColor }, ...pencilColors]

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
      <button
        class="name-visibility"
        type="button"
        role="switch"
        :aria-checked="element.showName !== false"
        @click="emit('nameVisibility', element.showName === false)"
      >
        Show name on board
        <span
          class="name-visibility-track"
          aria-hidden="true"
        />
      </button>
      <section
        v-if="shapeStyle"
        class="shape-appearance"
        aria-label="Shape appearance"
      >
        <h3>Appearance</h3>
        <BoardAppearanceSection label="Background">
          <template #preview>
            <span
              class="appearance-swatch"
              :class="{ 'is-transparent': shapeStyle.background === null }"
              :style="{ '--swatch-color': shapeStyle.background ?? undefined }"
            />
          </template>
          <label>
            Color
            <input
              type="color"
              aria-label="Custom background color"
              :value="shapeStyle.background ?? defaultShapeStyle.background"
              @change="changeShapeStyle({ background: ($event.target as HTMLInputElement).value })"
            >
          </label>
          <div
            class="appearance-presets"
            role="group"
            aria-label="Background presets"
          >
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
        </BoardAppearanceSection>
        <BoardAppearanceSection label="Border">
          <template #preview>
            <span
              class="appearance-swatch"
              :style="{ '--swatch-color': shapeStyle.borderColor }"
            />
          </template>
          <label>
            Color
            <input
              type="color"
              aria-label="Custom border color"
              :value="shapeStyle.borderColor"
              @change="changeShapeStyle({ borderColor: ($event.target as HTMLInputElement).value })"
            >
          </label>
          <div
            class="border-colors"
            role="group"
            aria-label="Border color palette"
          >
            <button
              v-for="color in borderColors"
              :key="color.value"
              type="button"
              :aria-label="color.label"
              :title="color.label"
              :aria-pressed="shapeStyle.borderColor.toLowerCase() === color.value"
              @click="changeShapeStyle({ borderColor: color.value })"
            >
              <span
                class="appearance-swatch"
                :style="{ '--swatch-color': color.value }"
              />
            </button>
          </div>
          <div
            v-if="element.kind === 'rectangle' || element.kind === 'diamond'"
            class="border-radius"
          >
            <label>
              Radius (px)
              <input
                type="number"
                min="0"
                step="any"
                :value="shapeStyle.cornerRadius"
                @change="changeCornerRadius($event.target as HTMLInputElement)"
              >
            </label>
            <div
              class="appearance-presets"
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
          </div>
        </BoardAppearanceSection>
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

button.name-visibility {
  --button-border: var(--color-border);
  --button-surface: transparent;
  --button-text: var(--color-text-primary);

  justify-content: space-between;
  inline-size: 100%;
  margin-block-end: var(--space-4);
  text-align: start;

  &[aria-checked='true'] .name-visibility-track {
    background: var(--color-primary-active);

    &::before {
      transform: translateX(var(--space-4));
    }
  }
}

.name-visibility-track {
  flex: none;
  inline-size: var(--size-control-sm);
  block-size: var(--space-5);
  padding: var(--space-1);
  border-radius: var(--radius-round);
  background: var(--color-border-control);
  transition: background-color var(--duration-fast) var(--easing-standard);

  &::before {
    display: block;
    inline-size: var(--space-4);
    block-size: var(--space-4);
    border-radius: var(--radius-round);
    background: var(--color-surface-raised);
    content: '';
    transition: transform var(--duration-fast) var(--easing-standard);
  }
}

.shape-appearance {
  display: grid;
  margin-block-end: var(--space-4);
  border-block-end: var(--border-width) solid var(--color-border);

  h3 {
    margin: 0 0 var(--space-3);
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
    inline-size: var(--size-control-sm);
    min-block-size: var(--size-control-sm);
    block-size: var(--size-control-sm);
    padding: var(--space-1);
    border-radius: var(--radius-round);
    cursor: pointer;

    &::-webkit-color-swatch-wrapper {
      padding: 0;
    }

    &::-webkit-color-swatch {
      border: 0;
      border-radius: var(--radius-round);
    }

    &::-moz-color-swatch {
      border: 0;
      border-radius: var(--radius-round);
    }
  }

  input[type='number'] {
    inline-size: var(--space-11);
  }
}

.appearance-presets {
  display: flex;
  gap: var(--space-1);
  padding: var(--space-1);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-background);

  button {
    --button-surface: transparent;
    --button-border: transparent;

    flex: 1;
    min-block-size: var(--size-control-sm);
    padding-inline: var(--space-2);
  }

  button[aria-pressed='true'] {
    --button-surface: var(--color-surface-raised);
    --button-border: var(--color-border);
    --button-text: var(--color-primary-active);

    box-shadow: var(--shadow-subtle);
  }
}

.appearance-swatch {
  display: block;
  inline-size: var(--size-icon);
  block-size: var(--size-icon);
  border: var(--border-width) solid var(--color-border-hover);
  border-radius: var(--radius-round);
  background-color: var(--swatch-color, var(--color-surface-raised));

  &.is-transparent {
    background-image: linear-gradient(135deg, transparent 44%, var(--color-text-secondary) 46% 54%, transparent 56%);
  }
}

.border-colors {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);

  button {
    --button-surface: transparent;
    --button-border: transparent;

    inline-size: var(--size-control-sm);
    min-block-size: var(--size-control-sm);
    padding: 0;
    border-radius: var(--radius-round);

    &[aria-pressed='true'] {
      --button-surface: var(--color-selection);
      --button-border: var(--color-selection-border);

      .appearance-swatch {
        outline: var(--focus-width) solid var(--color-focus);
        outline-offset: var(--border-width);
      }
    }
  }

  .appearance-swatch {
    inline-size: var(--size-icon-tool);
    block-size: var(--size-icon-tool);
  }
}

.border-radius {
  display: grid;
  gap: var(--space-3);
  padding-block-start: var(--space-3);
  border-block-start: var(--border-width) solid var(--color-border);
}
</style>

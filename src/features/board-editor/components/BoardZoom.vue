<script setup lang="ts">
import { Minus, Plus } from '@lucide/vue'
import { maximumZoom, minimumZoom } from '../domain/viewportGeometry'

defineProps<{ zoom: number }>()
const emit = defineEmits<{ zoomBy: [factor: number]; reset: [] }>()
</script>

<template>
  <div
    class="board-zoom"
    role="group"
    aria-label="Canvas zoom"
  >
    <button
      type="button"
      aria-label="Zoom out"
      title="Zoom out"
      :disabled="zoom <= minimumZoom"
      @click="emit('zoomBy', 1 / 1.25)"
    >
      <Minus
        :size="16"
        aria-hidden="true"
      />
    </button>
    <button
      class="zoom-level"
      type="button"
      aria-label="Reset zoom"
      title="Reset zoom to 100%"
      @click="emit('reset')"
    >
      {{ Math.round(zoom * 100) }}%
    </button>
    <button
      type="button"
      aria-label="Zoom in"
      title="Zoom in"
      :disabled="zoom >= maximumZoom"
      @click="emit('zoomBy', 1.25)"
    >
      <Plus
        :size="16"
        aria-hidden="true"
      />
    </button>
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/liquid';
@use '../../../app/styles/components/controls';

.board-zoom {
  @include liquid.surface(var(--shadow-raised));

  position: absolute;
  inset: auto var(--space-4) var(--space-4) auto;
  z-index: var(--layer-tools);
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1);
  border-radius: var(--radius-lg);

  button {
    @include controls.control;

    display: grid;
    place-items: center;
    min-inline-size: var(--size-control-sm);
    min-block-size: var(--size-control-sm);
    padding: var(--space-1) var(--space-2);
    background: transparent;
    font-size: var(--font-size-label);
    font-variant-numeric: tabular-nums;

    &:enabled:hover {
      background: var(--color-hover);
    }

    &:disabled {
      color: var(--color-text-disabled);
    }
  }

  .zoom-level {
    min-inline-size: var(--space-10);
  }
}
</style>

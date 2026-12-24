<script setup lang="ts">
import { Map } from '@lucide/vue'
import { computed, ref, shallowRef, useId, useTemplateRef } from 'vue'
import { elementBounds, fitMinimap, fromMinimap, minimapSize, sceneBounds, toMinimap } from '../domain/minimapGeometry'
import type { MinimapProjection, Size } from '../domain/minimapGeometry'
import type { BoardScene, Point, ShapeBounds } from '../../../shared/boardScene'

const props = defineProps<{ scene: BoardScene; offset: Point; viewportSize: Size }>()
const emit = defineEmits<{ navigate: [offset: Point]; wheel: [event: WheelEvent] }>()
const isOpen = ref(true)
const panelId = useId()
const surface = useTemplateRef<HTMLElement>('surface')

type Gesture = Readonly<{
  id: number
  start: Point
  offset: Point
  projection: MinimapProjection
  viewport: boolean
}>

const gesture = shallowRef<Gesture>()
const bounds = computed(() => sceneBounds(props.scene))
const viewport = computed(() => ({ x: -props.offset.x, y: -props.offset.y, ...props.viewportSize }))
const projection = computed(() => gesture.value?.projection ?? fitMinimap(bounds.value, viewport.value))
const origin = computed(() => positionStyle(toMinimap({ x: 0, y: 0 }, projection.value)))
const box = computed(() => boundsStyle(viewport.value))
const previews = computed(() => props.scene.map(shape => {
  const diamond = shape.kind === 'diamond'
  const ellipse = shape.kind === 'ellipse'
  return {
    id: shape.id,
    rounded: shape.kind === 'circle' || ellipse,
    diamond,
    style: {
      ...boundsStyle(diamond || ellipse ? shape : elementBounds(shape)),
      backgroundColor: shape.kind === 'stroke' ? shape.color : undefined,
      background: shape.kind === 'frame' ? 'transparent' : undefined,
      border: shape.kind === 'frame' ? '1px solid var(--color-selection-outline)' : undefined,
      transform: (diamond || ellipse) && shape.rotation ? `rotate(${shape.rotation}deg)` : undefined,
    },
  }
}))

function positionStyle({ x, y }: Point) {
  return { left: `${100 * x / minimapSize.width}%`, top: `${100 * y / minimapSize.height}%` }
}

function boundsStyle(rect: ShapeBounds) {
  const map = projection.value
  return {
    ...positionStyle(toMinimap(rect, map)),
    width: `${100 * rect.width * map.scale / minimapSize.width}%`,
    height: `${100 * rect.height * map.scale / minimapSize.height}%`,
  }
}

function pointerPosition(event: PointerEvent): Point {
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return {
    x: (event.clientX - bounds.left) * minimapSize.width / bounds.width,
    y: (event.clientY - bounds.top) * minimapSize.height / bounds.height,
  }
}

function begin(event: PointerEvent) {
  if (event.button !== 0 || gesture.value) {
    return
  }

  const surface = event.currentTarget as HTMLElement
  const target = event.target as HTMLElement
  surface.setPointerCapture(event.pointerId)
  gesture.value = {
    id: event.pointerId,
    start: pointerPosition(event),
    offset: props.offset,
    projection: projection.value,
    viewport: target.closest('.minimap-viewport') !== null,
  }
}

function move(event: PointerEvent) {
  const current = gesture.value
  if (current?.id !== event.pointerId || !current.viewport) {
    return
  }

  const point = pointerPosition(event)
  emit('navigate', {
    x: current.offset.x - (point.x - current.start.x) / current.projection.scale,
    y: current.offset.y - (point.y - current.start.y) / current.projection.scale,
  })
}

function finish(event: PointerEvent) {
  const current = gesture.value
  if (current?.id !== event.pointerId) {
    return
  }

  if (current.viewport) {
    move(event)
  } else {
    const point = pointerPosition(event)
    if (Math.hypot(point.x - current.start.x, point.y - current.start.y) <= 4) {
      const center = fromMinimap(point, current.projection)
      emit('navigate', {
        x: props.viewportSize.width / 2 - center.x,
        y: props.viewportSize.height / 2 - center.y,
      })
    }
  }

  cancel(event)
}

function cancel(event: PointerEvent) {
  if (gesture.value?.id !== event.pointerId) {
    return
  }

  stopGesture()
}

function stopGesture() {
  const pointerId = gesture.value?.id
  gesture.value = undefined
  if (pointerId !== undefined && surface.value?.hasPointerCapture(pointerId)) {
    surface.value.releasePointerCapture(pointerId)
  }
}

function toggleMinimap() {
  if (isOpen.value) {
    stopGesture()
  }
  isOpen.value = !isOpen.value
}

function navigateByKey(event: KeyboardEvent) {
  if (gesture.value || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return
  }

  const { width, height } = props.viewportSize
  const steps: Partial<Record<string, Point>> = {
    ArrowLeft: { x: width / 2, y: 0 },
    ArrowRight: { x: -width / 2, y: 0 },
    ArrowUp: { x: 0, y: height / 2 },
    ArrowDown: { x: 0, y: -height / 2 },
  }
  const step = steps[event.key]
  if (!step) {
    return
  }

  event.preventDefault()
  emit('navigate', { x: props.offset.x + step.x, y: props.offset.y + step.y })
}
</script>

<template>
  <div class="board-minimap">
    <button
      type="button"
      class="minimap-toggle"
      :aria-label="isOpen ? 'Collapse minimap' : 'Open minimap'"
      :aria-expanded="isOpen"
      :aria-controls="panelId"
      :title="isOpen ? 'Collapse minimap' : 'Open minimap'"
      @click="toggleMinimap"
    >
      <Map
        :size="18"
        aria-hidden="true"
      />
    </button>
    <div
      v-show="isOpen"
      :id="panelId"
      class="minimap-panel"
    >
      <div
        ref="surface"
        class="minimap-surface"
        :class="{ 'is-dragging': gesture?.viewport }"
        role="region"
        aria-label="Board minimap"
        aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
        tabindex="0"
        @pointerdown="begin"
        @pointermove="move"
        @pointerup="finish"
        @pointercancel="cancel"
        @lostpointercapture="cancel"
        @keydown="navigateByKey"
        @wheel="emit('wheel', $event)"
      >
        <div
          v-for="preview in previews"
          :key="preview.id"
          class="minimap-shape"
          :class="{ 'is-rounded': preview.rounded, 'is-diamond': preview.diamond }"
          :style="preview.style"
          aria-hidden="true"
        />
        <div
          class="minimap-origin"
          :style="origin"
          aria-hidden="true"
        />
        <div
          class="minimap-viewport"
          :style="box"
          aria-hidden="true"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/abstracts';
@use '../../../app/styles/components/liquid';

.board-minimap {
  position: absolute;
  inset: var(--space-4) var(--space-4) auto auto;
  display: grid;
  justify-items: end;
  gap: var(--space-2);
  max-inline-size: calc(100% - 2 * var(--space-4));
  z-index: var(--layer-canvas);
  pointer-events: none;
}

.minimap-panel,
.minimap-toggle {
  @include liquid.surface(var(--shadow-raised));

  border-radius: var(--radius-lg);
  pointer-events: auto;
}

.minimap-panel {
  inline-size: var(--size-minimap);
  max-inline-size: 100%;
}

.minimap-toggle {
  display: grid;
  place-items: center;
  inline-size: var(--size-control);
  block-size: var(--size-control);
  padding: 0;
  color: var(--color-text-primary);
  cursor: pointer;

  &:hover {
    background: var(--color-hover);
  }

  &:focus-visible {
    outline: var(--focus-width) solid var(--color-focus);
    outline-offset: calc(-1 * var(--focus-width));
  }
}

.minimap-surface {
  position: relative;
  aspect-ratio: 3 / 2;
  overflow: hidden;
  border-radius: inherit;
  touch-action: none;
  cursor: crosshair;

  &:focus-visible {
    outline: var(--focus-width) solid var(--color-focus);
    outline-offset: calc(-1 * var(--focus-width));
  }

  &.is-dragging,
  &.is-dragging .minimap-viewport {
    cursor: grabbing;
  }
}

.minimap-shape,
.minimap-origin,
.minimap-viewport {
  position: absolute;
}

.minimap-shape {
  min-inline-size: 1px;
  min-block-size: 1px;
  background: var(--minimap-shape);
  pointer-events: none;

  &.is-rounded {
    border-radius: 50%;
  }

  &.is-diamond {
    clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
    transform-origin: top left;
  }
}

.minimap-origin {
  inline-size: 4px;
  block-size: 4px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--color-text-primary);
  pointer-events: none;
}

.minimap-viewport {
  border-radius: var(--radius-xs);
  outline: var(--border-width) solid var(--minimap-viewport);
  background: var(--minimap-viewport-tint);
  cursor: grab;
}

@include abstracts.at-most(compact) {
  .board-minimap {
    --size-minimap: 8.25rem;
    max-inline-size: calc(100% - var(--toolbar-min-inline) - 3 * var(--space-3));
  }
}

@media (pointer: coarse) {
  .minimap-toggle {
    inline-size: var(--size-touch);
    block-size: var(--size-touch);
  }
}
</style>

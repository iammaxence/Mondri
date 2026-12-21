<script setup lang="ts">
import { Grip, Hand, MousePointer2, RotateCw, Shapes, Type } from '@lucide/vue'
import { nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef } from 'vue'

type Point = Readonly<{ x: number; y: number }>
type Drag = Readonly<{ pointerId: number; start: Point; origin: Point }>

const tools = [
  { label: 'Select', icon: MousePointer2 },
  { label: 'Shapes', icon: Shapes },
  { label: 'Text', icon: Type },
  { label: 'Pan', icon: Hand },
]
const keyOffsets: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -10, y: 0 },
  ArrowRight: { x: 10, y: 0 },
  ArrowUp: { x: 0, y: -10 },
  ArrowDown: { x: 0, y: 10 },
}
const toolbar = useTemplateRef<HTMLDivElement>('toolbar')
const orientation = ref<'vertical' | 'horizontal'>('vertical')
const position = shallowRef<Point>()
let drag: Drag | undefined
let observer: ResizeObserver | undefined

function fit(candidate = position.value) {
  const bar = toolbar.value
  const viewport = bar?.parentElement
  if (!bar || !viewport || !viewport.clientWidth || !viewport.clientHeight) return

  const { offsetWidth: width, offsetHeight: height } = bar
  const start = candidate ?? { x: 12, y: (viewport.clientHeight - height) / 2 }
  position.value = {
    x: Math.max(0, Math.min(start.x, viewport.clientWidth - width)),
    y: Math.max(0, Math.min(start.y, viewport.clientHeight - height)),
  }
}

function startDrag(event: PointerEvent) {
  if (event.button !== 0 || drag || !position.value) return
  const grip = event.currentTarget as HTMLButtonElement
  grip.setPointerCapture(event.pointerId)
  drag = {
    pointerId: event.pointerId,
    start: { x: event.clientX, y: event.clientY },
    origin: position.value,
  }
}

function moveDrag(event: PointerEvent) {
  if (drag?.pointerId !== event.pointerId) return
  fit({
    x: drag.origin.x + event.clientX - drag.start.x,
    y: drag.origin.y + event.clientY - drag.start.y,
  })
}

function stopDrag(event: PointerEvent) {
  if (drag?.pointerId === event.pointerId) drag = undefined
}

function moveByKey(event: KeyboardEvent) {
  const offset = keyOffsets[event.key]
  if (!offset || !position.value) return
  event.preventDefault()
  fit({ x: position.value.x + offset.x, y: position.value.y + offset.y })
}

async function toggleOrientation() {
  orientation.value = orientation.value === 'vertical' ? 'horizontal' : 'vertical'
  await nextTick()
  fit()
}

onMounted(() => {
  const viewport = toolbar.value?.parentElement
  if (!viewport) return
  fit()
  observer = new ResizeObserver(() => fit())
  observer.observe(viewport)
})

onUnmounted(() => observer?.disconnect())
</script>

<template>
  <div
    ref="toolbar"
    class="board-toolbar"
    role="group"
    aria-label="Board toolbar"
    :data-orientation="orientation"
    :style="position && { left: `${position.x}px`, top: `${position.y}px` }"
  >
    <button
      type="button"
      class="toolbar-grip"
      aria-label="Move toolbar"
      title="Move toolbar"
      @pointerdown="startDrag"
      @pointermove="moveDrag"
      @pointerup="stopDrag"
      @pointercancel="stopDrag"
      @lostpointercapture="stopDrag"
      @keydown="moveByKey"
    >
      <Grip
        :size="18"
        aria-hidden="true"
      />
    </button>
    <div class="toolbar-tools">
      <button
        v-for="tool in tools"
        :key="tool.label"
        type="button"
        :aria-label="tool.label"
        :title="tool.label"
        disabled
      >
        <component
          :is="tool.icon"
          :size="19"
          aria-hidden="true"
        />
      </button>
    </div>
    <button
      type="button"
      :aria-label="orientation === 'vertical' ? 'Make toolbar horizontal' : 'Make toolbar vertical'"
      :title="orientation === 'vertical' ? 'Make toolbar horizontal' : 'Make toolbar vertical'"
      @click="toggleOrientation"
    >
      <RotateCw
        :size="17"
        aria-hidden="true"
      />
    </button>
  </div>
</template>

<style scoped lang="scss">
.board-toolbar {
  position: absolute;
  z-index: 1;
  inset: 0 auto auto 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  max-inline-size: 100%;
  max-block-size: 100%;
  padding: 5px;
  overflow: auto;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: 0 3px 14px rgb(29 39 35 / 11%);

  &[data-orientation='horizontal'] {
    flex-direction: row;

    .toolbar-tools {
      flex-direction: row;
      padding: 0 4px;
      border-block: 0;
      border-inline: 1px solid var(--color-border);
    }
  }

  button {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: inherit;

    &:enabled {
      cursor: pointer;
    }

    &:enabled:hover {
      background: var(--color-paper);
    }

    &:disabled {
      color: #58635c;
    }

    &:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: -2px;
    }
  }

  .toolbar-grip {
    touch-action: none;
    &:enabled {
      cursor: grab;
    }

    &:enabled:active {
      cursor: grabbing;
    }
  }
}

.toolbar-tools {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 2px;
  padding: 4px 0;
  border-block: 1px solid var(--color-border);
}
</style>

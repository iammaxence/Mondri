<script setup lang="ts">
import { Circle, Grip, Hand, MousePointer2, Pencil, RotateCw, Shapes, Square, Type } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useId, useTemplateRef } from 'vue'

import { defaultPencilStyle, pencilColors } from './pencil'
import type { PencilStyle } from '../../shared/boardScene'
import { shapeDefinitions, shapeKinds } from './shapes'
import type { Point, ShapeKind } from './shapes'
type Drag = Readonly<{ pointerId: number; start: Point; origin: Point }>

const shapeIcons = { rectangle: Square, circle: Circle } satisfies Record<ShapeKind, unknown>
defineProps<{ selectActive: boolean; panActive: boolean; pencilActive?: boolean }>()
const pencilStyle = defineModel<PencilStyle>('pencilStyle', { default: () => defaultPencilStyle })
const emit = defineEmits<{ choosePencil: []; chooseSelect: []; choosePan: []; chooseShape: [kind: ShapeKind] }>()
const keyOffsets: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -10, y: 0 },
  ArrowRight: { x: 10, y: 0 },
  ArrowUp: { x: 0, y: -10 },
  ArrowDown: { x: 0, y: 10 },
}
const toolbar = useTemplateRef<HTMLDivElement>('toolbar')
const shapeButton = useTemplateRef<HTMLButtonElement>('shapeButton')
const pencilButton = useTemplateRef<HTMLButtonElement>('pencilButton')
const picker = useTemplateRef<HTMLDivElement>('picker')
const pickerId = useId()
const openPanel = ref<'shape' | 'pencil'>()
const pickerOpen = computed(() => openPanel.value === 'shape')
const pencilOpen = computed(() => openPanel.value === 'pencil')

function panelAnchor() {
  return pencilOpen.value ? pencilButton.value : shapeButton.value
}
const pickerPosition = shallowRef<Point>({ x: 0, y: 0 })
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

function fitPicker() {
  const panel = picker.value
  const anchor = panelAnchor()
  const viewport = toolbar.value?.parentElement
  if (!panel || !anchor || !viewport) return

  const area = viewport.getBoundingClientRect()
  const button = anchor.getBoundingClientRect()
  const left = button.left - area.left
  const top = button.top - area.top
  const gap = 8
  const maxX = area.width - panel.offsetWidth
  const maxY = area.height - panel.offsetHeight
  const right = button.right - area.left + gap
  const bottom = button.bottom - area.top + gap
  const beside = right <= maxX ? right : left - panel.offsetWidth - gap
  const below = bottom <= maxY ? bottom : top - panel.offsetHeight - gap
  const horizontal = orientation.value === 'horizontal'
  const x = horizontal ? left : beside
  const y = horizontal ? below : top

  pickerPosition.value = { x: Math.max(0, Math.min(x, maxX)), y: Math.max(0, Math.min(y, maxY)) }
}

function closePicker(restoreFocus = false) {
  const anchor = panelAnchor()
  openPanel.value = undefined
  if (restoreFocus) anchor?.focus()
}

async function togglePicker() {
  if (pickerOpen.value) {
    closePicker()
    return
  }

  openPanel.value = 'shape'
  await nextTick()
  fitPicker()
  picker.value?.querySelector('button')?.focus()
}

async function togglePencil() {
  emit('choosePencil')
  if (pencilOpen.value) {
    closePicker()
    return
  }

  openPanel.value = 'pencil'
  await nextTick()
  fitPicker()
  picker.value?.querySelector('input')?.focus()
}

function changeWidth(event: Event) {
  pencilStyle.value = { ...pencilStyle.value, strokeWidth: (event.target as HTMLInputElement).valueAsNumber }
}

function chooseSelect() {
  closePicker()
  emit('chooseSelect')
}

function choosePan() {
  closePicker()
  emit('choosePan')
}

function chooseShape(kind: ShapeKind) {
  closePicker()
  emit('chooseShape', kind)
}

function dismissPickerOnFocusExit(event: FocusEvent) {
  const target = event.relatedTarget
  if (!(target instanceof Node) || !picker.value?.contains(target)) {
    closePicker()
  }
}

function dismissOutsidePicker(event: PointerEvent) {
  if (!openPanel.value || !(event.target instanceof Node)) return
  if (!picker.value?.contains(event.target) && !panelAnchor()?.contains(event.target)) {
    closePicker()
  }
}

function startDrag(event: PointerEvent) {
  if (event.button !== 0 || drag || !position.value) return
  closePicker()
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
  closePicker()
  fit({ x: position.value.x + offset.x, y: position.value.y + offset.y })
}

async function toggleOrientation() {
  closePicker()
  orientation.value = orientation.value === 'vertical' ? 'horizontal' : 'vertical'
  await nextTick()
  fit()
}

onMounted(() => {
  const viewport = toolbar.value?.parentElement
  if (!viewport) return
  fit()
  observer = new ResizeObserver(() => {
    fit()
    if (openPanel.value) void nextTick(fitPicker)
  })
  observer.observe(viewport)
  document.addEventListener('pointerdown', dismissOutsidePicker)
})

onUnmounted(() => {
  observer?.disconnect()
  document.removeEventListener('pointerdown', dismissOutsidePicker)
})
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
        type="button"
        aria-label="Select"
        title="Select"
        :aria-pressed="selectActive"
        @click="chooseSelect"
      >
        <MousePointer2
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        ref="shapeButton"
        type="button"
        aria-label="Shapes"
        title="Shapes"
        :aria-expanded="pickerOpen"
        :aria-pressed="!selectActive && !panActive && !pencilActive"
        :aria-controls="pickerOpen ? pickerId : undefined"
        @click="togglePicker"
      >
        <Shapes
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        ref="pencilButton"
        type="button"
        aria-label="Pencil"
        title="Pencil"
        :aria-pressed="pencilActive ?? false"
        :aria-expanded="pencilOpen"
        :aria-controls="pencilOpen ? pickerId : undefined"
        @click="togglePencil"
      >
        <Pencil
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        aria-label="Text"
        title="Text"
        disabled
      >
        <Type
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        aria-label="Pan"
        title="Pan"
        :aria-pressed="panActive"
        @click="choosePan"
      >
        <Hand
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
  <div
    v-if="openPanel"
    :id="pickerId"
    ref="picker"
    class="shape-picker"
    :class="{ 'pencil-settings': pencilOpen }"
    role="group"
    :aria-label="pencilOpen ? 'Pencil settings' : 'Choose a shape'"
    :style="{ left: `${pickerPosition.x}px`, top: `${pickerPosition.y}px` }"
    @keydown.esc.stop="closePicker(true)"
    @focusout="dismissPickerOnFocusExit"
  >
    <template v-if="pencilOpen">
      <label class="pencil-width">
        Stroke width
        <output>{{ pencilStyle.strokeWidth }} px</output>
        <input
          type="range"
          aria-label="Stroke width"
          min="1"
          max="32"
          :value="pencilStyle.strokeWidth"
          @input="changeWidth"
        >
      </label>
      <div
        class="pencil-preview"
        aria-hidden="true"
      >
        <span :style="{ height: pencilStyle.strokeWidth + 'px', backgroundColor: pencilStyle.color }" />
      </div>
      <div
        class="pencil-colors"
        role="group"
        aria-label="Stroke color"
      >
        <button
          v-for="color in pencilColors"
          :key="color.value"
          type="button"
          :aria-label="color.label"
          :aria-pressed="pencilStyle.color === color.value"
          :style="{ backgroundColor: color.value }"
          @click="pencilStyle = { ...pencilStyle, color: color.value }"
        />
      </div>
    </template>
    <template v-else>
      <button
        v-for="kind in shapeKinds"
        :key="kind"
        type="button"
        :aria-keyshortcuts="shapeDefinitions[kind].shortcut"
        @click="chooseShape(kind)"
      >
        <component
          :is="shapeIcons[kind]"
          :size="18"
          aria-hidden="true"
        />
        <span>{{ shapeDefinitions[kind].label }}</span>
        <kbd aria-hidden="true">{{ shapeDefinitions[kind].shortcut }}</kbd>
      </button>
    </template>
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

    &:enabled:hover,
    &[aria-expanded='true'],
    &[aria-pressed='true'] {
      background: var(--color-paper);
    }

    &[aria-pressed='true'] {
      background: #e0eadb;
      color: #35523d;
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

.shape-picker {
  position: absolute;
  z-index: 2;
  display: grid;
  gap: 2px;
  inline-size: 154px;
  max-inline-size: 100%;
  max-block-size: 100%;
  overflow: auto;
  padding: 5px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: 0 3px 14px rgb(29 39 35 / 11%);

  kbd {
    margin-inline-start: auto;
    color: #58635c;
    font: inherit;
    font-size: 0.75rem;
  }

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 36px;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: var(--color-paper);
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
.pencil-settings {
  inline-size: 198px;
  padding: 10px;
}

.pencil-width {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 5px;
  font-size: 0.875rem;

  input {
    grid-column: 1 / -1;
    inline-size: 100%;
    margin: 0;
    accent-color: #426b55;
  }
}

.pencil-preview {
  display: grid;
  place-items: center;
  min-block-size: 34px;

  span {
    inline-size: 65%;
    border-radius: 999px;
  }
}

.pencil-colors {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;

  button {
    inline-size: 22px;
    block-size: 22px;
    padding: 0;
    border-radius: 50%;

    &[aria-pressed='true'] {
      outline: 2px solid currentColor;
      outline-offset: 1px;
    }
  }
}
</style>

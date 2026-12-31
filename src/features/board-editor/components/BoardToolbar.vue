<script setup lang="ts">
import { Circle, Diamond, Ellipse, Frame, Grip, Hand, ImagePlus, MoveRight, MousePointer2, Pencil, RotateCw, Shapes, Square, Type } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'

import BoardTextSettings from './BoardTextSettings.vue'
import { defaultTextStyle } from '../domain/boardText'
import { defaultPencilStyle, pencilColors } from '../domain/pencil'
import type { FramePreset, PencilStyle, TextStyle } from '../../../shared/boardScene'
import { defaultFrameBackground, framePresets } from '../domain/boardFrames'
import { shapeDefinitions, shapeKindForShortcut, shapeKinds } from '../domain/shapes'
import type { Point, ShapeKind } from '../domain/shapes'
import { boardImageTypes } from '../services/boardImages'
type Drag = Readonly<{ pointerId: number; start: Point; origin: Point }>

const shapeIcons = { rectangle: Square, circle: Circle, ellipse: Ellipse, diamond: Diamond } satisfies Record<ShapeKind, unknown>
const props = defineProps<{
  selectActive: boolean
  panActive: boolean
  pencilActive?: boolean
  textActive?: boolean
  frameActive?: boolean
  connectActive?: boolean
  imageImporting?: boolean
  selectedFrame?: { background?: string | null }
  textSettingsTarget?: string
}>()
const pencilStyle = defineModel<PencilStyle>('pencilStyle', { default: () => defaultPencilStyle })
const textStyle = defineModel<TextStyle>('textStyle', { default: () => defaultTextStyle })
const emit = defineEmits<{
  chooseText: []
  choosePencil: []
  chooseSelect: []
  choosePan: []
  chooseConnect: []
  chooseShape: [kind: ShapeKind]
  chooseFrame: [preset: FramePreset]
  frameBackground: [color: string | null]
  importImage: [file: File]
}>()
const frameBackground = computed(() => props.selectedFrame?.background === undefined
  ? defaultFrameBackground : props.selectedFrame.background)
const keyOffsets: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -10, y: 0 },
  ArrowRight: { x: 10, y: 0 },
  ArrowUp: { x: 0, y: -10 },
  ArrowDown: { x: 0, y: 10 },
}
const toolbar = useTemplateRef<HTMLDivElement>('toolbar')
const imageInput = useTemplateRef<HTMLInputElement>('imageInput')
const shapeButton = useTemplateRef<HTMLButtonElement>('shapeButton')
const frameButton = useTemplateRef<HTMLButtonElement>('frameButton')
const textButton = useTemplateRef<HTMLButtonElement>('textButton')
const pencilButton = useTemplateRef<HTMLButtonElement>('pencilButton')
const picker = useTemplateRef<HTMLDivElement>('picker')
const pickerId = useId()
const openPanel = ref<'shape' | 'pencil' | 'text' | 'frame'>()
const pickerOpen = computed(() => openPanel.value === 'shape')
const pencilOpen = computed(() => openPanel.value === 'pencil')
const textOpen = computed(() => openPanel.value === 'text')
const frameOpen = computed(() => openPanel.value === 'frame')
const hoveredFrame = ref<FramePreset>()
const focusedFrame = ref<FramePreset>()
const frameDetailsId = useId()
const describedFrame = computed(() => framePresets.find(preset => preset.id === (hoveredFrame.value ?? focusedFrame.value)))
const frameOptions = framePresets.map(preset => {
  const { width, height } = preset.size ?? { width: 1, height: 1 }
  const longest = Math.max(width, height)
  return {
    ...preset,
    glyphStyle: { inlineSize: `${100 * width / longest}%`, blockSize: `${100 * height / longest}%` },
    glyphText: preset.id.startsWith('a4-') ? 'A4' : preset.id.startsWith('letter-') ? 'US' : '',
  }
})

function panelAnchor() {
  return frameOpen.value ? frameButton.value : textOpen.value ? textButton.value : pencilOpen.value ? pencilButton.value : shapeButton.value
}
const pickerPosition = shallowRef<Point>({ x: 0, y: 0 })
const orientation = ref<'vertical' | 'horizontal'>('vertical')
const position = shallowRef<Point>()
let drag: Drag | undefined
let observer: ResizeObserver | undefined

function fit(candidate = position.value) {
  const bar = toolbar.value
  const viewport = bar?.parentElement
  if (!bar || !viewport || !viewport.clientWidth || !viewport.clientHeight) {
    return
  }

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
  if (!panel || !anchor || !viewport) {
    return
  }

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
  hoveredFrame.value = undefined
  focusedFrame.value = undefined
  openPanel.value = undefined
  if (restoreFocus) {
    anchor?.focus()
  }
}

function pickImage() {
  closePicker()
  imageInput.value?.click()
}

function chooseImage(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) {
    emit('importImage', file)
  }
}

async function togglePicker(panel: 'shape' | 'frame' = 'shape') {
  if (openPanel.value === panel) {
    closePicker()
    return
  }

  openPanel.value = panel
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

async function showTextSettings(focus = false) {
  openPanel.value = 'text'
  await nextTick()
  fitPicker()
  if (focus) {
    picker.value?.querySelector('button')?.focus()
  }
}

async function toggleText() {
  const close = props.textActive && textOpen.value
  emit('chooseText')
  if (close) {
    closePicker()
  } else {
    await showTextSettings(true)
  }
}

watch(() => props.textSettingsTarget, (target) => {
  if (target) {
    void showTextSettings()
  } else if (!props.textActive && textOpen.value) {
    closePicker()
  }
})

function changeWidth(event: Event) {
  pencilStyle.value = { ...pencilStyle.value, strokeWidth: (event.target as HTMLInputElement).valueAsNumber }
}

function chooseSelect() {
  closePicker()
  emit('chooseSelect')
}

function chooseConnect() {
  closePicker()
  emit('chooseConnect')
}

function choosePan() {
  closePicker()
  emit('choosePan')
}

function chooseShape(kind: ShapeKind) {
  closePicker()
  emit('chooseShape', kind)
}

function chooseFrame(preset: FramePreset) {
  closePicker()
  emit('chooseFrame', preset)
}

const toolShortcuts = {
  select: { key: 'V', activate: chooseSelect },
  shapes: { key: 'S', activate: togglePicker },
  frame: { key: 'F', activate: () => togglePicker('frame') },
  pencil: {
    key: 'P',
    activate() {
      closePicker()
      emit('choosePencil')
    },
  },
  text: {
    key: 'T',
    activate() {
      closePicker()
      emit('chooseText')
    },
  },
  connect: { key: 'C', activate: chooseConnect },
  pan: { key: 'H', activate: choosePan },
}

function activateShortcut(key: string) {
  const tool = Object.values(toolShortcuts).find(tool => tool.key === key.toUpperCase())
  if (tool) {
    void tool.activate()
    return true
  }

  const shape = shapeKindForShortcut(key)
  if (shape) {
    chooseShape(shape)
  }
  return Boolean(shape)
}

defineExpose({ activateShortcut, showTextSettings })

function dismissPickerOnFocusExit(event: FocusEvent) {
  if (textOpen.value && props.textSettingsTarget) {
    return
  }

  const target = event.relatedTarget
  if (!target && event.target instanceof HTMLInputElement && event.target.type === 'color') {
    return
  }
  if (!(target instanceof Node) || !picker.value?.contains(target)) {
    closePicker()
  }
}

function dismissOutsidePicker(event: PointerEvent) {
  if (!openPanel.value || (textOpen.value && props.textSettingsTarget) || !(event.target instanceof Node)) {
    return
  }
  if (!picker.value?.contains(event.target) && !panelAnchor()?.contains(event.target)) {
    closePicker()
  }
}

function startDrag(event: PointerEvent) {
  if (event.button !== 0 || drag || !position.value) {
    return
  }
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
  if (drag?.pointerId !== event.pointerId) {
    return
  }
  fit({
    x: drag.origin.x + event.clientX - drag.start.x,
    y: drag.origin.y + event.clientY - drag.start.y,
  })
}

function stopDrag(event: PointerEvent) {
  if (drag?.pointerId === event.pointerId) {
    drag = undefined
  }
}

function moveByKey(event: KeyboardEvent) {
  const offset = keyOffsets[event.key]
  if (!offset || !position.value) {
    return
  }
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
  if (!viewport) {
    return
  }
  fit()
  observer = new ResizeObserver(() => {
    fit()
    if (openPanel.value) {
      void nextTick(fitPicker)
    }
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
      title="Move toolbar (arrow keys when focused)"
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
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
        :title="`Select (${toolShortcuts.select.key})`"
        :aria-keyshortcuts="toolShortcuts.select.key"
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
        :title="`Shapes (${toolShortcuts.shapes.key})`"
        :aria-keyshortcuts="toolShortcuts.shapes.key"
        :aria-expanded="pickerOpen"
        :aria-pressed="!selectActive && !panActive && !pencilActive && !textActive && !frameActive && !connectActive"
        :aria-controls="pickerOpen ? pickerId : undefined"
        @click="togglePicker()"
      >
        <Shapes
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        aria-label="Import image"
        title="Import image"
        :disabled="imageImporting"
        @click="pickImage"
      >
        <ImagePlus
          :size="19"
          aria-hidden="true"
        />
      </button>
      <input
        ref="imageInput"
        type="file"
        :accept="boardImageTypes.join(',')"
        hidden
        @change="chooseImage"
      >
      <button
        ref="frameButton"
        type="button"
        aria-label="Frame"
        :title="`Frame (${toolShortcuts.frame.key})`"
        :aria-keyshortcuts="toolShortcuts.frame.key"
        :aria-pressed="frameActive ?? false"
        :aria-expanded="frameOpen"
        :aria-controls="frameOpen ? pickerId : undefined"
        @click="togglePicker('frame')"
      >
        <Frame
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        ref="pencilButton"
        type="button"
        aria-label="Pencil"
        :title="`Pencil (${toolShortcuts.pencil.key})`"
        :aria-keyshortcuts="toolShortcuts.pencil.key"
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
        ref="textButton"
        type="button"
        aria-label="Text"
        :title="`Text (${toolShortcuts.text.key})`"
        :aria-keyshortcuts="toolShortcuts.text.key"
        :aria-pressed="textActive ?? false"
        :aria-expanded="textOpen"
        :aria-controls="textOpen ? pickerId : undefined"
        @click="toggleText"
      >
        <Type
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        aria-label="Connect"
        :title="`Connect (${toolShortcuts.connect.key})`"
        :aria-keyshortcuts="toolShortcuts.connect.key"
        :aria-pressed="connectActive ?? false"
        @click="chooseConnect"
      >
        <MoveRight
          :size="19"
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        aria-label="Pan"
        :title="`Pan (${toolShortcuts.pan.key})`"
        :aria-keyshortcuts="toolShortcuts.pan.key"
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
    :class="{ 'tool-settings': pencilOpen || textOpen }"
    role="group"
    :aria-label="frameOpen ? 'Choose a frame preset' : textOpen ? 'Text settings' : pencilOpen ? 'Pencil settings' : 'Choose a shape'"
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
    <BoardTextSettings
      v-else-if="textOpen"
      v-model="textStyle"
    />
    <template v-else-if="frameOpen">
      <div
        v-if="selectedFrame"
        class="frame-background"
        role="group"
        aria-label="Frame background settings"
      >
        <label>
          Background
          <input
            type="color"
            :value="frameBackground ?? defaultFrameBackground"
            @change="emit('frameBackground', ($event.target as HTMLInputElement).value)"
          >
        </label>
        <div class="frame-background-options">
          <button
            type="button"
            :aria-pressed="frameBackground === defaultFrameBackground"
            @click="emit('frameBackground', defaultFrameBackground)"
          >
            White
          </button>
          <button
            type="button"
            :aria-pressed="frameBackground === null"
            @click="emit('frameBackground', null)"
          >
            Transparent
          </button>
        </div>
      </div>
      <div
        class="frame-options"
        @pointerleave="hoveredFrame = undefined"
      >
        <button
          v-for="preset in frameOptions"
          :key="preset.id"
          type="button"
          :aria-label="preset.label"
          :aria-describedby="describedFrame?.id === preset.id ? frameDetailsId : undefined"
          @pointerenter="hoveredFrame = preset.id"
          @focus="focusedFrame = preset.id"
          @blur="focusedFrame = undefined"
          @click="chooseFrame(preset.id)"
        >
          <span
            class="frame-glyph"
            aria-hidden="true"
          >
            <span
              :class="{ 'frame-glyph-free': preset.id === 'free' }"
              :style="preset.glyphStyle"
            >{{ preset.glyphText }}</span>
          </span>
        </button>
      </div>
      <div class="frame-preset-details">
        <div
          v-if="describedFrame"
          :id="frameDetailsId"
          role="tooltip"
        >
          <strong>{{ describedFrame.label }}</strong>
          <span v-if="describedFrame.size">{{ Math.round(describedFrame.size.width) }} × {{ Math.round(describedFrame.size.height) }} px</span>
          <span v-else>Drag to draw a custom frame</span>
        </div>
      </div>
    </template>
    <template v-else>
      <button
        v-for="kind in shapeKinds"
        :key="kind"
        type="button"
        :title="`${shapeDefinitions[kind].label} (${shapeDefinitions[kind].shortcut})`"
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
@use '../../../app/styles/abstracts';
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';

.board-toolbar {
  @include liquid.surface;

  position: absolute;
  z-index: var(--layer-tools);
  inset: 0 auto auto var(--space-4);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  max-inline-size: 100%;
  max-block-size: 100%;
  padding: var(--space-2);
  overflow: auto;
  border-radius: var(--toolbar-radius);
  color: var(--color-text-primary);

  &[data-orientation='horizontal'] {
    flex-direction: row;

    .toolbar-tools {
      flex-direction: row;
      padding: 0 var(--space-2);
      border-block: 0;
      border-inline: var(--border-width) solid var(--color-border);
    }
  }

  button {
    @include abstracts.focus-ring(-2px);

    display: grid;
    flex: none;
    place-items: center;
    inline-size: var(--toolbar-button-size);
    block-size: var(--toolbar-button-size);
    padding: 0;
    border: 0;
    border-radius: var(--toolbar-tool-radius);
    background: transparent;
    color: inherit;
    transition: background-color var(--duration-fast) var(--easing-standard), color var(--duration-fast) var(--easing-standard);

    svg {
      inline-size: var(--size-icon-tool);
      block-size: var(--size-icon-tool);
      stroke-width: 1.8;
    }

    &:enabled:hover,
    &[aria-expanded='true'] {
      background-color: var(--color-hover);
    }

    &:enabled:active {
      background-color: var(--color-pressed);
    }

    &[aria-pressed='true'] {
      @include liquid.active;

      &:focus-visible {
        outline-color: var(--color-on-primary);
      }
    }

    &:disabled {
      color: var(--color-text-disabled);
    }
  }

  .toolbar-grip {
    touch-action: none;

    &:enabled {
      color: var(--color-text-muted);
      cursor: grab;
    }

    &:enabled:active {
      cursor: grabbing;
    }
  }
}

.shape-picker {
  @include liquid.surface(var(--shadow-raised));

  position: absolute;
  z-index: var(--layer-popover);
  display: grid;
  gap: var(--space-1);
  inline-size: var(--size-menu);
  max-inline-size: 100%;
  max-block-size: 100%;
  overflow: auto;
  padding: var(--space-2);
  border-radius: var(--radius-lg);
  color: var(--color-text-primary);

  kbd {
    margin-inline-start: auto;
    color: var(--color-text-muted);
    font-size: var(--font-size-caption);
  }

  button {
    @include controls.control;

    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    background: transparent;
    font-size: var(--font-size-label);

    &:hover,
    &:focus-visible {
      background: var(--color-selection);
      color: var(--color-selection-ink);
    }
  }
}

.toolbar-tools {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2) 0;
  border-block: var(--border-width) solid var(--color-border);
}

.frame-options {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-1);

  button {
    justify-content: center;
    min-block-size: var(--size-target-min);
    padding: var(--space-1);
  }
}

.frame-background {
  display: grid;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2) var(--space-2);
  border-block-end: var(--border-width) solid var(--color-border);
  font-size: var(--font-size-label);

  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  input {
    inline-size: var(--size-control-sm);
    block-size: var(--size-target-min);
    padding: var(--space-1);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-xs);
    background: var(--color-surface);
    cursor: pointer;
  }
}

.frame-background-options {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);

  button[aria-pressed='true'] {
    background: var(--color-selection);
    color: var(--color-selection-ink);
  }
}

.frame-glyph {
  display: grid;
  place-items: center;
  inline-size: var(--space-7);
  block-size: var(--space-7);

  span {
    display: grid;
    place-items: center;
    border: var(--border-width) solid currentColor;
    border-radius: var(--radius-xs);
    font-size: calc(var(--font-size-caption) * 0.75);
    line-height: 1;
  }

  .frame-glyph-free {
    border-style: dashed;
  }
}

.frame-preset-details {
  min-block-size: var(--space-10);
  padding: var(--space-1) var(--space-2);
  color: var(--color-text-secondary);
  font-size: var(--font-size-caption);

  strong,
  span {
    display: block;
  }

  strong {
    color: var(--color-text-primary);
  }
}

.tool-settings {
  inline-size: var(--size-pencil-menu);
  padding: var(--space-3);
}

.pencil-width {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--space-2);
  font-size: var(--font-size-body);

  output {
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  input {
    grid-column: 1 / -1;
    inline-size: 100%;
    margin: 0;
    accent-color: var(--color-primary);
  }
}

.pencil-preview {
  display: grid;
  place-items: center;
  min-block-size: var(--size-control);

  span {
    inline-size: 65%;
    border-radius: var(--radius-round);
  }
}

.pencil-colors {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);

  button {
    inline-size: var(--size-target-min);
    min-block-size: var(--size-target-min);
    padding: 0;
    border-radius: var(--radius-round);

    &[aria-pressed='true'] {
      outline: var(--focus-width) solid var(--color-focus);
      outline-offset: var(--border-width);
    }
  }
}

@media (pointer: coarse) {
  .board-toolbar {
    --toolbar-button-size: var(--size-touch);
  }
}
</style>

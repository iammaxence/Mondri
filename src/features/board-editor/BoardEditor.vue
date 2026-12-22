<script setup lang="ts">
import Konva from 'konva'
import { computed, ref, onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import BoardMinimap from './BoardMinimap.vue'
import BoardTextInput from './BoardTextInput.vue'
import BoardToolbar from './BoardToolbar.vue'
import ShapeContextMenu from './ShapeContextMenu.vue'
import { useBoardShapes } from './useBoardShapes'
import { shapeKindForShortcut } from './shapes'
import { createBoardText, defaultTextStyle } from './boardText'
import { defaultPencilStyle } from './pencil'
import { useBoardPencil } from './useBoardPencil'
import { useBoardViewport } from './useBoardViewport'
import type { Point, ShapeKind } from './shapes'
import type { BoardScene, BoardText, PencilStyle, TextStyle } from '../../shared/boardScene'

const props = withDefaults(defineProps<{ initialShapes?: BoardScene; initialOffset?: Point }>(), {
  initialShapes: () => [],
  initialOffset: () => ({ x: 0, y: 0 }),
})
const pencilStyle = defineModel<PencilStyle>('pencilStyle', { default: () => defaultPencilStyle })
const textStyle = defineModel<TextStyle>('textStyle', { default: () => defaultTextStyle })
const isText = ref(false)
const textDraft = shallowRef<BoardText>()
const textValue = ref('')
const isPencil = ref(false)
const emit = defineEmits<{ edit: [scene: BoardScene]; viewportMove: [offset: Point] }>()
const editor = useTemplateRef<HTMLDivElement>('editor')
const toolbar = useTemplateRef<InstanceType<typeof BoardToolbar>>('toolbar')
const host = useTemplateRef<HTMLDivElement>('host')
const viewportSize = shallowRef({ width: 0, height: 0 })
const {
  offset, setOffset, isPanning, isDragging, attachViewport, leavePan, startDrag, moveDrag, stopDrag, scroll,
} = useBoardViewport(props.initialOffset, (offset) => {
  closeShapeMenu()
  emit('viewportMove', offset)
})
const {
  scene,
  selectedText,
  isPlacingShape,
  prepareShape,
  cancelShapePlacement,
  attachShapes,
  addStroke,
  saveText,
  setTextVisible,
  deleteSelectedShape,
  closeShapeMenu,
  shapeMenuPosition,
} = useBoardShapes(props.initialShapes, computed(() => isPanning.value || isPencil.value || isText.value), scene => emit('edit', scene))
const toolbarTextStyle = computed({
  get: () => selectedText.value
    ? { fontSize: selectedText.value.fontSize, alignment: selectedText.value.alignment }
    : textStyle.value,
  set: (format: TextStyle) => {
    const text = selectedText.value
    if (!text) textStyle.value = format
    else if (text.fontSize !== format.fontSize || text.alignment !== format.alignment) {
      saveText({ ...text, ...format })
    }
  },
})
const pencil = useBoardPencil(pencilStyle, offset, addStroke)
let stage: Konva.Stage | undefined
let observer: ResizeObserver | undefined

function focusCanvas() {
  host.value?.focus({ preventScroll: true })
}

function leavePencil() {
  pencil.cancel()
  isPencil.value = false
}

function chooseText() {
  leavePencil()
  leavePan()
  cancelShapePlacement()
  isText.value = true
}

function openTextEditor(element: BoardText) {
  chooseText()
  textStyle.value = { fontSize: element.fontSize, alignment: element.alignment }
  textValue.value = element.text
  textDraft.value = element
  if (element.text) setTextVisible(element.id, false)
}

function finishText(save = true) {
  const draft = textDraft.value
  textDraft.value = undefined
  isText.value = false
  if (!draft) return

  if (draft.text) setTextVisible(draft.id, true)
  const { fontSize, alignment } = textStyle.value
  const text = textValue.value
  const changed = text !== draft.text || fontSize !== draft.fontSize || alignment !== draft.alignment
  if (save && text.trim() && changed) saveText({ ...draft, text, fontSize, alignment })
}

function commitText() {
  finishText()
  focusCanvas()
}

function cancelText() {
  finishText(false)
  focusCanvas()
}

function handleTextClick(event: MouseEvent) {
  if (!isText.value || textDraft.value || event.button !== 0 || !host.value) return

  const { left, top } = host.value.getBoundingClientRect()
  const position = { x: event.clientX - left, y: event.clientY - top }
  const id = stage?.getIntersection(position)?.id()
  const existing = scene.value.find(item => item.id === id)
  openTextEditor(existing?.kind === 'text' ? existing : createBoardText(
    crypto.randomUUID(),
    { x: position.x - offset.value.x, y: position.y - offset.value.y },
    textStyle.value,
    viewportSize.value.width - position.x,
  ))
}

function finishTextOnOutsideClick(event: PointerEvent) {
  if (!textDraft.value || !(event.target instanceof Element)) return

  const control = event.target.closest('.board-text-input, .board-toolbar, .shape-picker')
  if (!control || !editor.value?.contains(control)) finishText()
}

function choosePencil() {
  finishText()
  leavePan()
  cancelShapePlacement()
  isPencil.value = true
}

function chooseSelect() {
  finishText()
  leavePencil()
  leavePan()
  cancelShapePlacement()
}

function choosePan() {
  finishText()
  leavePencil()
  isPanning.value = true
  focusCanvas()
}

function handleCanvasPointerdown(event: PointerEvent) {
  if (event.button !== 0) return

  focusCanvas()
  if (isPencil.value) pencil.begin(event)
  else if (selectedText.value) void toolbar.value?.showTextSettings()
  else startDrag(event)
}

function movePointer(event: PointerEvent) {
  if (isPencil.value) pencil.move(event)
  else moveDrag(event)
}

function finishPointer(event: PointerEvent) {
  if (isPencil.value) pencil.finish(event)
  else stopDrag(event)
}

function cancelPointer(event: PointerEvent) {
  pencil.cancel(event)
  stopDrag(event)
}

function handleScroll(event: WheelEvent) {
  if (pencil.drawing()) {
    if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) event.preventDefault()
    return
  }

  scroll(event)
}

function queueShape(kind: ShapeKind) {
  finishText()
  leavePencil()
  leavePan()
  prepareShape(kind)
  focusCanvas()
}

function handleShapeShortcut(event: KeyboardEvent) {
  if (
    event.defaultPrevented || event.isComposing || event.repeat ||
    event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
  ) return

  const target = event.target
  if (document.querySelector('dialog[open]')) return
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')) return
  }

  const kind = shapeKindForShortcut(event.key)
  if (!kind) return

  event.preventDefault()
  queueShape(kind)
}

function handleCanvasKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    chooseSelect()
  } else if (event.key === 'Delete') {
    event.preventDefault()
    deleteSelectedShape()
  }
}

function cancelContextMenu() {
  closeShapeMenu()
  focusCanvas()
}

function deleteFromContextMenu() {
  deleteSelectedShape()
  focusCanvas()
}

onMounted(() => {
  const container = host.value
  if (!container) return

  viewportSize.value = { width: container.clientWidth, height: container.clientHeight }
  const canvas = new Konva.Stage({ container, ...viewportSize.value })
  const selectionColor = getComputedStyle(container).getPropertyValue('--color-selection-outline').trim()
  const content = attachShapes(canvas, selectionColor || undefined, openTextEditor)
  attachViewport(content)
  pencil.attachPencil(content)
  stage = canvas

  observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container
    if (canvas.width() !== width || canvas.height() !== height) {
      viewportSize.value = { width, height }
      canvas.size(viewportSize.value)
      closeShapeMenu()
    }
  })
  observer.observe(container)
  document.addEventListener('keydown', handleShapeShortcut)
  document.addEventListener('pointerdown', finishTextOnOutsideClick, true)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleShapeShortcut)
  document.removeEventListener('pointerdown', finishTextOnOutsideClick, true)
  pencil.cancel()
  stopDrag()
  observer?.disconnect()
  stage?.destroy()
})
</script>

<template>
  <div
    ref="editor"
    class="board-editor"
  >
    <div
      ref="host"
      class="board-canvas"
      :style="{ '--board-grid-x': offset.x + 'px', '--board-grid-y': offset.y + 'px' }"
      :class="{ 'is-placing': isPlacingShape || isPencil, 'is-text': isText, 'is-panning': isPanning, 'is-dragging': isDragging }"
      role="region"
      aria-label="Board canvas"
      tabindex="0"
      @pointerdown="handleCanvasPointerdown"
      @click="handleTextClick"
      @pointermove="movePointer"
      @pointerup="finishPointer"
      @pointercancel="cancelPointer"
      @lostpointercapture="cancelPointer"
      @wheel="handleScroll"
      @keydown="handleCanvasKeydown"
    />
    <BoardTextInput
      v-if="textDraft"
      :key="textDraft.id"
      v-model="textValue"
      :element="textDraft"
      :offset="offset"
      :format="textStyle"
      @finish="commitText"
      @cancel="cancelText"
    />
    <BoardMinimap
      v-if="viewportSize.width && viewportSize.height"
      :scene="scene"
      :offset="offset"
      :viewport-size="viewportSize"
      @navigate="setOffset"
    />
    <BoardToolbar
      ref="toolbar"
      v-model:pencil-style="pencilStyle"
      v-model:text-style="toolbarTextStyle"
      :select-active="!isPlacingShape && !isPanning && !isPencil && !isText"
      :text-active="isText"
      :text-settings-target="selectedText?.id ?? (textDraft?.text ? textDraft.id : undefined)"
      :pencil-active="isPencil"
      :pan-active="isPanning"
      @choose-text="chooseText"
      @choose-pencil="choosePencil"
      @choose-select="chooseSelect"
      @choose-pan="choosePan"
      @choose-shape="queueShape"
    />
    <ShapeContextMenu
      v-if="shapeMenuPosition"
      :position="shapeMenuPosition"
      @cancel="cancelContextMenu"
      @dismiss="closeShapeMenu"
      @remove="deleteFromContextMenu"
    />
  </div>
</template>

<style scoped lang="scss">
.board-editor {
  position: relative;
  inline-size: 100%;
  block-size: 100%;
  overflow: hidden;
}

.board-canvas {
  inline-size: 100%;
  block-size: 100%;
  background:
    radial-gradient(circle, var(--color-canvas-grid) var(--size-grid-dot), transparent var(--size-grid-dot))
    var(--board-grid-x) var(--board-grid-y) / var(--size-grid-step) var(--size-grid-step)
    var(--color-canvas);
  touch-action: none;

  &.is-placing {
    cursor: crosshair;
  }

  &.is-text {
    cursor: text;
  }

  &.is-panning {
    cursor: grab;
  }

  &.is-dragging {
    cursor: grabbing;
  }
}
</style>

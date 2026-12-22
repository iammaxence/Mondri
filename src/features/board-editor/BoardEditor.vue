<script setup lang="ts">
import Konva from 'konva'
import { onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'
import BoardMinimap from './BoardMinimap.vue'
import BoardToolbar from './BoardToolbar.vue'
import ShapeContextMenu from './ShapeContextMenu.vue'
import { useBoardShapes } from './useBoardShapes'
import { shapeKindForShortcut } from './shapes'
import { useBoardViewport } from './useBoardViewport'
import type { Point, ShapeKind } from './shapes'
import type { BoardScene } from '../../shared/boardScene'

const props = withDefaults(defineProps<{ initialShapes?: BoardScene; initialOffset?: Point }>(), {
  initialShapes: () => [],
  initialOffset: () => ({ x: 0, y: 0 }),
})
const emit = defineEmits<{ edit: [scene: BoardScene]; viewportMove: [offset: Point] }>()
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
  isPlacingShape,
  prepareShape,
  cancelShapePlacement,
  attachShapes,
  deleteSelectedShape,
  closeShapeMenu,
  shapeMenuPosition,
} = useBoardShapes(props.initialShapes, isPanning, scene => emit('edit', scene))
let stage: Konva.Stage | undefined
let observer: ResizeObserver | undefined

function focusCanvas() {
  host.value?.focus({ preventScroll: true })
}

function chooseSelect() {
  leavePan()
  cancelShapePlacement()
}

function choosePan() {
  isPanning.value = true
  focusCanvas()
}

function handleCanvasPointerdown(event: PointerEvent) {
  if (event.button !== 0) return

  focusCanvas()
  startDrag(event)
}

function queueShape(kind: ShapeKind) {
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
  attachViewport(attachShapes(canvas))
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
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleShapeShortcut)
  stopDrag()
  observer?.disconnect()
  stage?.destroy()
})
</script>

<template>
  <div class="board-editor">
    <div
      ref="host"
      class="board-canvas"
      :class="{ 'is-placing': isPlacingShape, 'is-panning': isPanning, 'is-dragging': isDragging }"
      role="region"
      aria-label="Board canvas"
      tabindex="0"
      @pointerdown="handleCanvasPointerdown"
      @pointermove="moveDrag"
      @pointerup="stopDrag"
      @pointercancel="stopDrag"
      @lostpointercapture="stopDrag"
      @wheel="scroll"
      @keydown="handleCanvasKeydown"
    />
    <BoardMinimap
      v-if="viewportSize.width && viewportSize.height"
      :scene="scene"
      :offset="offset"
      :viewport-size="viewportSize"
      @navigate="setOffset"
    />
    <BoardToolbar
      :select-active="!isPlacingShape && !isPanning"
      :pan-active="isPanning"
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
  touch-action: none;

  &.is-placing {
    cursor: crosshair;
  }

  &.is-panning {
    cursor: grab;
  }

  &.is-dragging {
    cursor: grabbing;
  }
}
</style>

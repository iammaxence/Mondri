<script setup lang="ts">
import Konva from 'konva'
import { onMounted, onUnmounted, useTemplateRef } from 'vue'
import BoardToolbar from './BoardToolbar.vue'
import ShapeContextMenu from './ShapeContextMenu.vue'
import { useBoardShapes } from './useBoardShapes'
import { shapeKindForShortcut } from './shapes'
import type { ShapeKind } from './shapes'
import type { BoardScene } from '../../shared/boardScene'

const props = withDefaults(defineProps<{ initialShapes?: BoardScene }>(), { initialShapes: () => [] })
const emit = defineEmits<{ edit: [scene: BoardScene] }>()
const host = useTemplateRef<HTMLDivElement>('host')
const {
  isPlacingShape,
  prepareShape,
  cancelShapePlacement,
  attachShapes,
  deleteSelectedShape,
  closeShapeMenu,
  shapeMenuPosition,
} = useBoardShapes(props.initialShapes, scene => emit('edit', scene))
let stage: Konva.Stage | undefined
let observer: ResizeObserver | undefined

function focusCanvas() {
  host.value?.focus({ preventScroll: true })
}

function queueShape(kind: ShapeKind) {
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
    cancelShapePlacement()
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

  const canvas = new Konva.Stage({
    container,
    width: container.clientWidth,
    height: container.clientHeight,
  })
  attachShapes(canvas)
  stage = canvas

  observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container
    if (canvas.width() !== width || canvas.height() !== height) {
      canvas.size({ width, height })
      closeShapeMenu()
    }
  })
  observer.observe(container)
  document.addEventListener('keydown', handleShapeShortcut)
})

onUnmounted(() => {
  document.removeEventListener('keydown', handleShapeShortcut)
  observer?.disconnect()
  stage?.destroy()
})
</script>

<template>
  <div class="board-editor">
    <div
      ref="host"
      class="board-canvas"
      :class="{ 'is-placing': isPlacingShape }"
      role="region"
      aria-label="Board canvas"
      tabindex="0"
      @pointerdown.left="focusCanvas"
      @keydown="handleCanvasKeydown"
    />
    <BoardToolbar
      :select-active="!isPlacingShape"
      @choose-select="cancelShapePlacement"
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
}
</style>

<script setup lang="ts">
import Konva from 'konva'
import { onMounted, onUnmounted, useTemplateRef } from 'vue'
import BoardToolbar from './BoardToolbar.vue'

const host = useTemplateRef<HTMLDivElement>('host')
let stage: Konva.Stage | undefined
let observer: ResizeObserver | undefined

onMounted(() => {
  const container = host.value
  if (!container) return

  const canvas = new Konva.Stage({
    container,
    width: container.clientWidth,
    height: container.clientHeight,
  })
  canvas.add(new Konva.Layer())
  stage = canvas

  observer = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container
    if (canvas.width() !== width || canvas.height() !== height) {
      canvas.size({ width, height })
    }
  })
  observer.observe(container)
})

onUnmounted(() => {
  observer?.disconnect()
  stage?.destroy()
})
</script>

<template>
  <div class="board-editor">
    <div
      ref="host"
      class="board-canvas"
      role="region"
      aria-label="Board canvas"
    />
    <BoardToolbar />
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
}
</style>

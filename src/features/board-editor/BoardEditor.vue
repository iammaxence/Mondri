<script setup lang="ts">
import Konva from 'konva'
import { onMounted, onUnmounted, useTemplateRef } from 'vue'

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
  <div
    ref="host"
    class="board-editor"
    role="region"
    aria-label="Board canvas"
  />
</template>

<style scoped lang="scss">
.board-editor {
  inline-size: 100%;
  block-size: 100%;
  overflow: hidden;
}
</style>

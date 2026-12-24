<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'
import { maximumTextLength, textFontFamily, textLineHeight } from '../domain/boardText'
import type { BoardText, Point, TextStyle } from '../../../shared/boardScene'

const props = defineProps<{ element: BoardText; offset: Point; zoom?: number; format: TextStyle }>()
const value = defineModel<string>({ required: true })
const emit = defineEmits<{ finish: []; cancel: [] }>()
const input = useTemplateRef<HTMLTextAreaElement>('input')

function fitHeight() {
  const field = input.value
  if (!field) {
    return
  }

  field.style.height = '0px'
  field.style.height = Math.max(field.scrollHeight, props.format.fontSize * textLineHeight) + 'px'
}

function handleKeydown(event: KeyboardEvent) {
  if (event.isComposing) {
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel')
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    emit('finish')
  }
}

watch([value, () => props.format.fontSize], fitHeight, { flush: 'post' })
onMounted(() => {
  fitHeight()
  input.value?.focus({ preventScroll: true })
  input.value?.setSelectionRange(value.value.length, value.value.length)
})
</script>

<template>
  <textarea
    ref="input"
    v-model="value"
    class="board-text-input"
    aria-label="Board text"
    aria-keyshortcuts="Control+Enter Meta+Enter Escape"
    :maxlength="maximumTextLength"
    rows="1"
    :style="{
      left: element.x * (zoom ?? 1) + offset.x + 'px',
      top: element.y * (zoom ?? 1) + offset.y + 'px',
      width: element.width + 'px',
      fontFamily: textFontFamily,
      fontSize: format.fontSize + 'px',
      textAlign: format.alignment,
      lineHeight: textLineHeight,
      transform: 'scale(' + (zoom ?? 1) + ') rotate(' + (element.rotation ?? 0) + 'deg)',
    }"
    @keydown.stop="handleKeydown"
  />
</template>

<style scoped lang="scss">
.board-text-input {
  position: absolute;
  z-index: var(--layer-tools);
  display: block;
  max-block-size: 90%;
  padding: 0;
  border: none;
  outline: var(--border-width) solid var(--color-selection-outline);
  outline-offset: var(--border-width);
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
  resize: none;
  transform-origin: top left;

  &:focus-visible {
    outline-offset: var(--border-width);
  }
}
</style>

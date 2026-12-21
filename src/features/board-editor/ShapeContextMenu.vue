<script setup lang="ts">
import { Trash2 } from '@lucide/vue'
import { onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import type { Point } from './shapes'

const props = defineProps<{ position: Point }>()
const emit = defineEmits<{ remove: []; dismiss: []; cancel: [] }>()
const menu = useTemplateRef<HTMLDivElement>('menu')
const action = useTemplateRef<HTMLButtonElement>('action')
const position = shallowRef(props.position)

function fitMenu() {
  const panel = menu.value
  const viewport = panel?.parentElement
  if (!panel || !viewport) return

  position.value = {
    x: Math.max(0, Math.min(props.position.x, viewport.clientWidth - panel.offsetWidth)),
    y: Math.max(0, Math.min(props.position.y, viewport.clientHeight - panel.offsetHeight)),
  }
}

function dismissOutside(event: PointerEvent) {
  if (event.target instanceof Node && !menu.value?.contains(event.target)) {
    emit('dismiss')
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel')
  } else if (event.key === 'Delete') {
    event.preventDefault()
    emit('remove')
  }
}

watch(() => props.position, fitMenu, { flush: 'post' })

onMounted(() => {
  fitMenu()
  action.value?.focus({ preventScroll: true })
  document.addEventListener('pointerdown', dismissOutside)
})

onUnmounted(() => document.removeEventListener('pointerdown', dismissOutside))
</script>

<template>
  <div
    ref="menu"
    class="shape-context-menu"
    role="group"
    aria-label="Shape actions"
    :style="{ left: `${position.x}px`, top: `${position.y}px` }"
    @keydown="handleKeydown"
    @contextmenu.prevent
  >
    <button
      ref="action"
      type="button"
      @click="emit('remove')"
    >
      <Trash2
        :size="18"
        aria-hidden="true"
      />
      Delete
    </button>
  </div>
</template>

<style scoped lang="scss">
.shape-context-menu {
  position: absolute;
  z-index: 3;
  inline-size: 154px;
  max-inline-size: 100%;
  padding: 5px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: 0 3px 14px rgb(29 39 35 / 11%);

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    inline-size: 100%;
    min-block-size: 36px;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #a32e2e;
    font: inherit;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: var(--color-paper);
    }
  }
}
</style>

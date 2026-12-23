<script setup lang="ts">
import { Group, Plus, Trash2, Ungroup } from '@lucide/vue'
import { onMounted, onUnmounted, shallowRef, useTemplateRef, watch } from 'vue'
import type { Point } from './shapes'

const props = defineProps<{
  position: Point
  selectionSize: number
  canGroup: boolean
  canUngroup: boolean
  canAddToGroup: boolean
}>()
const emit = defineEmits<{ remove: []; dismiss: []; cancel: []; group: []; ungroup: []; addToGroup: [] }>()
const menu = useTemplateRef<HTMLDivElement>('menu')
const position = shallowRef(props.position)

function fitMenu() {
  const panel = menu.value
  const viewport = panel?.parentElement
  if (!panel || !viewport) {
    return
  }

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
  } else if (
    event.key.toLowerCase() === 'g' && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.isComposing && !event.repeat
  ) {
    event.preventDefault()
    if (event.shiftKey && props.canUngroup) {
      emit('ungroup')
    } else if (!event.shiftKey && props.canGroup) {
      emit('group')
    }
  }
}

watch(() => props.position, fitMenu, { flush: 'post' })

onMounted(() => {
  fitMenu()
  menu.value?.querySelector('button')?.focus({ preventScroll: true })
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
      v-if="canGroup"
      type="button"
      aria-keyshortcuts="G"
      @click="emit('group')"
    >
      <Group
        :size="18"
        aria-hidden="true"
      />
      Group
    </button>
    <button
      v-if="canAddToGroup"
      type="button"
      @click="emit('addToGroup')"
    >
      <Plus
        :size="18"
        aria-hidden="true"
      />
      Add to group
    </button>
    <button
      v-if="canUngroup"
      type="button"
      aria-keyshortcuts="Shift+G"
      @click="emit('ungroup')"
    >
      <Ungroup
        :size="18"
        aria-hidden="true"
      />
      Ungroup
    </button>
    <button
      class="delete-action"
      type="button"
      @click="emit('remove')"
    >
      <Trash2
        :size="18"
        aria-hidden="true"
      />
      {{ selectionSize > 1 ? `Delete ${selectionSize} elements` : 'Delete' }}
    </button>
  </div>
</template>

<style scoped lang="scss">
@use '../../app/styles/components/controls';
@use '../../app/styles/components/liquid';

.shape-context-menu {
  @include liquid.surface(var(--shadow-raised));

  position: absolute;
  z-index: var(--layer-menu);
  inline-size: var(--size-menu);
  max-inline-size: 100%;
  padding: var(--space-2);
  border-radius: var(--radius-lg);

  button {
    @include controls.control;

    display: flex;
    align-items: center;
    gap: var(--space-3);
    inline-size: 100%;
    padding: var(--space-2) var(--space-3);
    background: transparent;
    color: var(--color-text-primary);
    font-size: var(--font-size-label);

    &:hover,
    &:focus-visible {
      background: var(--color-selection);
    }
  }

  .delete-action {
    color: var(--color-danger);

    &:hover,
    &:focus-visible {
      background: var(--color-danger-surface);
    }
  }
}
</style>

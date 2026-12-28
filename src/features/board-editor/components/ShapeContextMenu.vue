<script setup lang="ts">
import { ArrowDown, ArrowUp, ChevronRight, ClipboardList, Combine, Copy, Group, Layers, Link, Plus, Trash2, Ungroup, Unlink } from '@lucide/vue'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import type { RelativeStacking } from '../domain/boardStacking'
import type { Point } from '../domain/shapes'

const props = withDefaults(defineProps<{
  position: Point
  selectionSize: number
  canGroup: boolean
  canUngroup: boolean
  canFuse?: boolean
  canAddToGroup: boolean
  canStack: boolean
  canLinkFrame?: boolean
  canInspect?: boolean
  canUnlinkFrame?: boolean
}>(), { canLinkFrame: false, canUnlinkFrame: false })
const emit = defineEmits<{ inspect: []; connections: []; duplicate: []; remove: []; dismiss: []; cancel: []; group: []; ungroup: []; fuse: []; addToGroup: []; linkFrame: []; unlinkFrame: []; pickStackTarget: [direction: RelativeStacking]; stackAtEnd: [kind: 'front' | 'back'] }>()
const menu = useTemplateRef<HTMLDivElement>('menu')
const position = shallowRef(props.position)
const layerMode = ref<'hover' | 'activated'>()
const layerOpen = computed(() => layerMode.value !== undefined)
let closeLayerTimer: ReturnType<typeof setTimeout> | undefined
const layerButton = useTemplateRef<HTMLButtonElement>('layerButton')
const layerActions = useTemplateRef<HTMLDivElement>('layerActions')
const layerPosition = shallowRef<Point>({ x: 0, y: 0 })
const maxHeight = ref<number>()
const layerActionsId = useId()

function fitMenu() {
  const panel = menu.value
  const viewport = panel?.parentElement
  if (!panel || !viewport) {
    return
  }

  const width = viewport.clientWidth
  const height = viewport.clientHeight
  maxHeight.value = height || undefined

  const x = Math.max(0, Math.min(props.position.x, width - panel.offsetWidth))
  const y = Math.max(0, Math.min(props.position.y, height - panel.offsetHeight))
  position.value = { x, y }

  const submenu = layerActions.value
  const button = layerButton.value
  if (!layerOpen.value || !submenu || !button) {
    return
  }

  const submenuWidth = submenu.offsetWidth
  const buttonOffset = button.getBoundingClientRect().top - panel.getBoundingClientRect().top
  const clampTop = (top: number) => Math.max(0, Math.min(top, height - submenu.offsetHeight)) - y

  if (x + panel.offsetWidth + submenuWidth <= width) {
    layerPosition.value = { x: panel.offsetWidth, y: clampTop(y + buttonOffset) }
  } else if (x >= submenuWidth) {
    layerPosition.value = { x: -submenuWidth, y: clampTop(y + buttonOffset) }
  } else if (panel.offsetWidth + submenuWidth <= width) {
    const nextX = Math.min(x, width - panel.offsetWidth - submenuWidth)
    position.value = { x: nextX, y }
    layerPosition.value = { x: panel.offsetWidth, y: clampTop(y + buttonOffset) }
  } else {
    const buttonBottom = y + buttonOffset + button.offsetHeight
    const above = y + buttonOffset - submenu.offsetHeight
    layerPosition.value = { x: 0, y: clampTop(buttonBottom + submenu.offsetHeight <= height ? buttonBottom : above) }
  }
}

function dismissOutside(event: PointerEvent) {
  if (event.target instanceof Node && !menu.value?.contains(event.target)) {
    emit('dismiss')
  }
}

function cancelLayerClose() {
  clearTimeout(closeLayerTimer)
  closeLayerTimer = undefined
}

function closeLayer() {
  cancelLayerClose()
  layerMode.value = undefined
  if (layerActions.value?.contains(document.activeElement)) {
    layerButton.value?.focus({ preventScroll: true })
  }
}

function openLayerOnHover(event: PointerEvent) {
  if (event.pointerType === 'touch' || event.buttons !== 0) {
    return
  }

  cancelLayerClose()
  layerMode.value ??= 'hover'
}

function scheduleLayerClose() {
  if (layerMode.value !== 'hover') {
    return
  }

  cancelLayerClose()
  closeLayerTimer = setTimeout(closeLayer, 180)
}

function toggleLayer() {
  if (layerMode.value === 'activated') {
    closeLayer()
    return
  }

  cancelLayerClose()
  layerMode.value = 'activated'
  void nextTick(() => layerActions.value?.querySelector('button')?.focus({ preventScroll: true }))
}

function keepLayerOpenOnFocus() {
  cancelLayerClose()
  layerMode.value = 'activated'
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (layerOpen.value) {
      closeLayer()
      layerButton.value?.focus({ preventScroll: true })
      return
    }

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

watch(() => props.position, closeLayer)
watch([() => props.position, layerOpen], async () => {
  await nextTick()
  fitMenu()
}, { flush: 'post' })

onMounted(() => {
  fitMenu()
  menu.value?.querySelector('button')?.focus({ preventScroll: true })
  document.addEventListener('pointerdown', dismissOutside)
})

onUnmounted(() => {
  cancelLayerClose()
  document.removeEventListener('pointerdown', dismissOutside)
})
</script>

<template>
  <div
    ref="menu"
    class="shape-context-menu"
    :style="{ left: `${position.x}px`, top: `${position.y}px`, '--context-max-height': maxHeight ? `${maxHeight}px` : undefined }"
    @keydown="handleKeydown"
    @contextmenu.prevent
  >
    <div
      class="shape-actions"
      role="group"
      aria-label="Shape actions"
      @scroll="fitMenu"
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
        v-if="canFuse"
        type="button"
        @click="emit('fuse')"
      >
        <Combine
          :size="18"
          aria-hidden="true"
        />
        Fuse group
      </button>
      <button
        v-if="canUnlinkFrame"
        type="button"
        @click="emit('unlinkFrame')"
      >
        <Unlink aria-hidden="true" />
        Unlink from frame
      </button>
      <button
        v-if="canLinkFrame"
        type="button"
        @click="emit('linkFrame')"
      >
        <Link aria-hidden="true" />
        Link to frame
      </button>
      <template v-if="canStack">
        <button
          ref="layerButton"
          type="button"
          :aria-expanded="layerOpen"
          :aria-controls="layerActionsId"
          @pointerenter="openLayerOnHover"
          @pointerleave="scheduleLayerClose"
          @click="toggleLayer"
        >
          <Layers
            :size="18"
            aria-hidden="true"
          />
          Layer
          <ChevronRight
            class="layer-chevron"
            :size="16"
            aria-hidden="true"
          />
        </button>
      </template>
      <button
        v-if="canInspect"
        type="button"
        @click="emit('inspect')"
      >
        <ClipboardList
          :size="18"
          aria-hidden="true"
        />
        Inspect element
      </button>
      <button
        v-if="canInspect"
        type="button"
        @click="emit('connections')"
      >
        <Link
          :size="18"
          aria-hidden="true"
        />
        Connections
      </button>
      <button
        type="button"
        aria-keyshortcuts="Control+D Meta+D"
        @click="emit('duplicate')"
      >
        <Copy
          :size="18"
          aria-hidden="true"
        />
        Duplicate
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
    <div
      v-show="layerOpen && canStack"
      :id="layerActionsId"
      ref="layerActions"
      class="layer-actions"
      role="group"
      aria-label="Layer actions"
      :style="{ left: `${layerPosition.x}px`, top: `${layerPosition.y}px` }"
      @pointerenter="cancelLayerClose"
      @pointerleave="scheduleLayerClose"
      @focusin="keepLayerOpenOnFocus"
    >
      <button
        type="button"
        @click="emit('pickStackTarget', 'in-front')"
      >
        <Layers
          :size="18"
          aria-hidden="true"
        />
        Put in front of…
      </button>
      <button
        type="button"
        @click="emit('pickStackTarget', 'behind')"
      >
        <Layers
          :size="18"
          aria-hidden="true"
        />
        Put behind…
      </button>
      <button
        type="button"
        @click="emit('stackAtEnd', 'front')"
      >
        <ArrowUp
          :size="18"
          aria-hidden="true"
        />
        Bring to front
      </button>
      <button
        type="button"
        @click="emit('stackAtEnd', 'back')"
      >
        <ArrowDown
          :size="18"
          aria-hidden="true"
        />
        Send to back
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';

.shape-context-menu {
  position: absolute;
  z-index: var(--layer-menu);
  inline-size: var(--size-menu);
  max-inline-size: 100%;

  .shape-actions,
  .layer-actions {
    @include liquid.surface(var(--shadow-raised));

    max-block-size: var(--context-max-height, none);
    overflow: auto;
    padding: var(--space-2);
    border-radius: var(--radius-lg);
  }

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

  .layer-chevron {
    margin-inline-start: auto;
  }

  button[aria-expanded='true'] {
    background: var(--color-selection);
  }

  .layer-actions {
    position: absolute;
    inline-size: 100%;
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

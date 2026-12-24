<script setup lang="ts">
import { Search, X } from '@lucide/vue'
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import type { RelativeStacking, StackingTarget } from '../domain/boardStacking'

const props = defineProps<{ direction: RelativeStacking; targets: readonly StackingTarget[] }>()
const emit = defineEmits<{ preview: [target?: StackingTarget]; choose: [target: StackingTarget]; close: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const search = useTemplateRef<HTMLInputElement>('search')
const id = useId()
const query = ref('')
const activeKey = ref<string>()
const filtered = computed(() => {
  const match = query.value.trim().toLocaleLowerCase()
  return props.targets.filter(target => target.name.toLocaleLowerCase().includes(match))
})
const activeIndex = computed(() => filtered.value.findIndex(target => target.key === activeKey.value))

function setActive(index: number, scroll = false) {
  const target = filtered.value[index]
  activeKey.value = target?.key
  emit('preview', target)
  if (target && scroll) {
    void nextTick(() => document.getElementById(`${id}-option-${index}`)?.scrollIntoView?.({ block: 'nearest' }))
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.isComposing || !filtered.value.length) {
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    const target = filtered.value[Math.max(0, activeIndex.value)]
    if (target) {
      emit('choose', target)
    }
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const last = filtered.value.length - 1
    const next = event.key === 'ArrowDown'
      ? (activeIndex.value >= last ? 0 : activeIndex.value + 1)
      : (activeIndex.value <= 0 ? last : activeIndex.value - 1)
    setActive(next, true)
  }
}

function dismissBackdrop(event: MouseEvent) {
  if (event.target === dialog.value) {
    emit('close')
  }
}

watch(query, () => setActive(-1))

onMounted(() => {
  dialog.value?.showModal()
  search.value?.focus({ preventScroll: true })
})

defineExpose({ getBounds: () => dialog.value?.getBoundingClientRect() })
</script>

<template>
  <dialog
    ref="dialog"
    class="stacking-target-picker"
    :aria-labelledby="`${id}-title`"
    @cancel.prevent="emit('close')"
    @click="dismissBackdrop"
  >
    <section>
      <header>
        <h2 :id="`${id}-title`">
          {{ direction === 'behind' ? 'Put behind' : 'Put in front of' }}
        </h2>
        <button
          type="button"
          class="picker-close"
          aria-label="Cancel stacking"
          @click="emit('close')"
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div class="picker-search">
        <Search aria-hidden="true" />
        <input
          ref="search"
          v-model="query"
          role="combobox"
          aria-label="Search stacking targets"
          aria-autocomplete="list"
          :aria-controls="`${id}-targets`"
          aria-expanded="true"
          :aria-activedescendant="activeIndex < 0 ? undefined : `${id}-option-${activeIndex}`"
          placeholder="Search elements and groups"
          @keydown="handleKeydown"
        >
      </div>
      <p v-if="!filtered.length">
        No matching targets.
      </p>
      <ul
        :id="`${id}-targets`"
        role="listbox"
        aria-label="Stacking targets"
      >
        <li
          v-for="(target, index) in filtered"
          :id="`${id}-option-${index}`"
          :key="target.key"
          role="option"
          :aria-selected="index === activeIndex"
          @pointerenter="setActive(index)"
          @mousedown.prevent
          @click="emit('choose', target)"
        >
          <span>{{ target.name }}</span>
          <small v-if="target.kind === 'group'">Group</small>
        </li>
      </ul>
    </section>
  </dialog>
</template>

<style scoped lang="scss">
@use '../../../app/styles/components/controls';
@use '../../../app/styles/components/liquid';

.stacking-target-picker {
  @include liquid.surface(var(--shadow-floating));

  position: fixed;
  inset: auto var(--space-4) var(--space-4) auto;
  margin: 0;
  inline-size: min(22rem, calc(100% - 2 * var(--space-4)));
  padding: var(--space-3);
  border-radius: var(--radius-lg);
  color: var(--color-text-primary);

  &::backdrop {
    background: transparent;
  }
}

header, .picker-search, li {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

header, li {
  justify-content: space-between;
}

h2 {
  margin: 0;
  font-size: var(--font-size-heading);
}

.picker-close {
  @include controls.control;

  background: transparent;
  display: grid;
  padding: var(--space-2);
}

svg {
  inline-size: var(--size-icon);
  block-size: var(--size-icon);
  flex: none;
}

.picker-search {
  margin-block: var(--space-2);
}

input {
  @include controls.input;

  min-inline-size: 0;
  inline-size: 100%;
}

ul {
  list-style: none;
  padding: 0;
  margin: 0;
  max-block-size: min(34vh, 18rem);
  overflow: auto;
}

li {
  padding: var(--space-2);
  border-radius: var(--radius-md);
  cursor: pointer;

  &[aria-selected='true'] {
    background: var(--color-selection);
  }
}

li span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

small, p {
  color: var(--color-text-secondary);
}
</style>

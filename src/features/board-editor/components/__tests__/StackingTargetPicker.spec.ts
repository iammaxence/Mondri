import { createApp, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StackingTargetPicker from '../StackingTargetPicker.vue'
import type { StackingTarget } from '../../domain/boardStacking'

const targets: readonly StackingTarget[] = [
  { key: 'a', name: 'Background', kind: 'element', ids: ['a'] },
  { key: 'b', name: 'Diagram', kind: 'group', ids: ['b', 'c'] },
]

const nativeShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) { this.open = true },
  })
})

afterEach(() => {
  if (nativeShowModal) {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', nativeShowModal)
  } else {
    Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  }
})

function mountPicker() {
  const host = document.createElement('div')
  document.body.append(host)
  const onPreview = vi.fn()
  const onChoose = vi.fn()
  const onClose = vi.fn()
  const app = createApp(StackingTargetPicker, { direction: 'behind', targets, onPreview, onChoose, onClose })
  app.mount(host)
  return { host, onPreview, onChoose, onClose, cleanup: () => { app.unmount(); host.remove() } }
}

describe('Stacking target picker', () => {
  it('should preview a target without choosing it when the pointer enters its row', () => {
    // Given
    const picker = mountPicker()

    try {
      // When
      picker.host.querySelectorAll('[role="option"]')[1]!.dispatchEvent(new PointerEvent('pointerenter'))

      // Then
      expect(picker.onPreview).toHaveBeenCalledExactlyOnceWith(targets[1])
      expect(picker.onChoose).not.toHaveBeenCalled()
    } finally {
      picker.cleanup()
    }
  })

  it('should choose the highlighted matching target when Enter is pressed after filtering', async () => {
    // Given
    const picker = mountPicker()
    const search = picker.host.querySelector<HTMLInputElement>('input')!
    search.value = 'diag'
    search.dispatchEvent(new Event('input'))
    await nextTick()

    try {
      // When
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

      // Then
      expect(picker.onPreview).toHaveBeenLastCalledWith(targets[1])
      expect(picker.onChoose).toHaveBeenCalledExactlyOnceWith(targets[1])
    } finally {
      picker.cleanup()
    }
  })

  it('should close without choosing a target when the modal is cancelled', () => {
    // Given
    const picker = mountPicker()

    try {
      // When
      picker.host.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }))

      // Then
      expect(picker.onClose).toHaveBeenCalledOnce()
      expect(picker.onChoose).not.toHaveBeenCalled()
    } finally {
      picker.cleanup()
    }
  })
})

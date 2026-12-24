import { describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import BoardTextInput from '../BoardTextInput.vue'
import { createBoardText, defaultTextStyle } from '../../domain/boardText'

describe('Inline board text', () => {
  it.each([
    { key: 'Enter', ctrlKey: true, finish: 1, cancel: 0 },
    { key: 'Escape', ctrlKey: false, finish: 0, cancel: 1 },
    { key: 'Enter', ctrlKey: false, finish: 0, cancel: 0 },
  ])('should emit $finish saves and $cancel cancellations when $key is pressed with Control set to $ctrlKey', ({ key, ctrlKey, finish, cancel }) => {
    // Given
    const host = document.createElement('div')
    const onFinish = vi.fn()
    const onCancel = vi.fn()
    const point = { x: 0, y: 0 }
    const element = createBoardText('heading', point, defaultTextStyle, 800)
    const app = createApp(BoardTextInput, { modelValue: 'Heading', element, offset: point, format: defaultTextStyle, onFinish, onCancel })
    app.mount(host)

    try {
      // When
      host.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true }))

      // Then
      expect(onFinish).toHaveBeenCalledTimes(finish)
      expect(onCancel).toHaveBeenCalledTimes(cancel)
    } finally {
      app.unmount()
    }
  })
})

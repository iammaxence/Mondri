import { describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import BoardTextSettings from '../BoardTextSettings.vue'
import { defaultTextStyle } from '../../domain/boardText'

describe('Text settings', () => {
  it('should emit the entered pixel size when a custom value is typed', () => {
    // Given
    const host = document.createElement('div')
    const onUpdate = vi.fn()
    const app = createApp(BoardTextSettings, { modelValue: defaultTextStyle, 'onUpdate:modelValue': onUpdate })
    app.mount(host)
    const input = host.querySelector('input')!

    try {
      // When
      input.value = '42'
      input.dispatchEvent(new Event('input', { bubbles: true }))

      // Then
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ fontSize: 42, alignment: 'left' })
    } finally {
      app.unmount()
    }
  })
})

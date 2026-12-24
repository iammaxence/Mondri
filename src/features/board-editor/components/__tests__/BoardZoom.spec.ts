import { createApp } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import BoardZoom from '../BoardZoom.vue'

describe('Zoom controls', () => {
  it('should request 100% zoom when the displayed zoom level is clicked', () => {
    // Given
    const onReset = vi.fn()
    const host = document.createElement('div')
    const app = createApp(BoardZoom, { zoom: 2, onReset })
    app.mount(host)

    try {
      // When
      host.querySelector<HTMLButtonElement>('[aria-label="Reset zoom"]')!.click()

      // Then
      expect(onReset).toHaveBeenCalledOnce()
    } finally {
      app.unmount()
    }
  })
})

import { describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import App from '../App.vue'
import { stubCanvasResizeObserver } from '../../../tests/fixtures/boardCanvas'

vi.mock('konva', async () => (await import('../../../tests/fixtures/boardCanvas')).konvaMock)

describe('Mondri app shell', () => {
  it('should render the app heading and board canvas when the app mounts', () => {
    // Given
    const resizeObserver = stubCanvasResizeObserver()
    const container = document.createElement('div')
    const app = createApp(App)
    app.mount(container)

    try {
      // Then
      expect(container.querySelector('header h1')?.textContent).toBe('Mondri')
      expect(container.querySelector('main [aria-label="Board canvas"] canvas')).not.toBeNull()
    } finally {
      app.unmount()
      resizeObserver.restore()
    }
  })
})

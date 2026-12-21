import { describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { stubCanvasResizeObserver } from '../../../../tests/fixtures/boardCanvas'
import BoardToolbar from '../BoardToolbar.vue'

function mountToolbar() {
  const observer = stubCanvasResizeObserver()
  const viewport = document.createElement('div')
  const app = createApp(BoardToolbar)
  app.mount(viewport)
  const toolbar = viewport.querySelector<HTMLDivElement>('[aria-label="Board toolbar"]')!
  Object.defineProperties(toolbar, {
    offsetWidth: { get: () => toolbar.dataset.orientation === 'vertical' ? 48 : 240 },
    offsetHeight: { get: () => toolbar.dataset.orientation === 'vertical' ? 240 : 48 },
  })
  observer.resize(viewport, 600, 400)
  return {
    toolbar,
    cleanup() {
      app.unmount()
      observer.restore()
    },
  }
}

describe('BoardToolbar', () => {
  it('should show four disabled tool icons in a vertical bar when the toolbar opens', async () => {
    // Given
    const { toolbar, cleanup } = mountToolbar()

    try {
      // Then
      await nextTick()
      expect(toolbar.dataset.orientation).toBe('vertical')
      expect(toolbar.style.left).toBe('12px')
      expect(toolbar.style.top).toBe('80px')
      const tools = [...toolbar.querySelectorAll('button:disabled')]
      expect(tools.map(tool => tool.getAttribute('aria-label'))).toEqual(['Select', 'Shapes', 'Text', 'Pan'])
      expect(tools.every(tool => tool.querySelector('svg'))).toBe(true)
    } finally {
      cleanup()
    }
  })

  it('should switch to horizontal when the orientation button is clicked', async () => {
    // Given
    const { toolbar, cleanup } = mountToolbar()

    try {
      // When
      toolbar.querySelector<HTMLButtonElement>('[aria-label="Make toolbar horizontal"]')!.click()
      await nextTick()

      // Then
      expect(toolbar.dataset.orientation).toBe('horizontal')
    } finally {
      cleanup()
    }
  })

  it('should stay inside the viewport when the grip is dragged past an edge', async () => {
    // Given
    const { toolbar, cleanup } = mountToolbar()
    const grip = toolbar.querySelector<HTMLButtonElement>('[aria-label="Move toolbar"]')!
    grip.setPointerCapture = vi.fn()

    try {
      // When
      grip.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 20, clientY: 100 }))
      grip.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 900, clientY: 700 }))
      grip.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }))
      await nextTick()

      // Then
      expect(toolbar.style.left).toBe('552px')
      expect(toolbar.style.top).toBe('160px')
    } finally {
      cleanup()
    }
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import BoardEditor from '../BoardEditor.vue'
import { stubCanvasResizeObserver } from '../../../../tests/fixtures/boardCanvas'

vi.mock('konva', async () => (await import('../../../../tests/fixtures/boardCanvas')).konvaMock)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('BoardEditor', () => {
  it('should fit the canvas to its container when the container resizes', () => {
    // Given
    const observer = stubCanvasResizeObserver()
    const container = document.createElement('div')
    const app = createApp(BoardEditor)
    app.mount(container)

    try {
      // When
      observer.resize(container.querySelector('[aria-label="Board canvas"]')!, 840, 520)

      // Then
      const canvas = container.querySelector('canvas')
      expect(canvas?.width).toBe(840)
      expect(canvas?.height).toBe(520)
    } finally {
      app.unmount()
    }
  })

  it('should release the canvas and resize observer when the editor unmounts', () => {
    // Given
    const observer = stubCanvasResizeObserver()
    const container = document.createElement('div')
    const app = createApp(BoardEditor)
    app.mount(container)
    const board = container.querySelector('[aria-label="Board canvas"]')

    // When
    app.unmount()

    // Then
    expect(board).not.toBeNull()
    expect(board?.querySelector('canvas')).toBeNull()
    expect(observer.disconnectFor(board!)).toHaveBeenCalledOnce()
  })
})

describe('Shape shortcuts', () => {
  function mountEditor() {
    stubCanvasResizeObserver()
    const container = document.createElement('div')
    document.body.append(container)
    const app = createApp(BoardEditor)
    app.mount(container)
    const canvas = container.querySelector('[aria-label="Board canvas"]')!
    return {
      canvas,
      cleanup() {
        app.unmount()
        container.remove()
      },
    }
  }

  it.each(['r', 'o'])('should enter shape placement when %s is pressed on the board', async (key) => {
    // Given
    const { canvas, cleanup } = mountEditor()

    try {
      // When
      canvas.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await nextTick()

      // Then
      expect(canvas.classList.contains('is-placing')).toBe(true)
      expect(document.activeElement).toBe(canvas)
    } finally {
      cleanup()
    }
  })

  it('should leave the board in Select mode when a shortcut letter is typed into an input', async () => {
    // Given
    const { canvas, cleanup } = mountEditor()
    const input = document.createElement('input')
    canvas.parentElement!.append(input)
    input.focus()

    try {
      // When
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }))
      await nextTick()

      // Then
      expect(canvas.classList.contains('is-placing')).toBe(false)
      expect(document.activeElement).toBe(input)
    } finally {
      cleanup()
    }
  })
})

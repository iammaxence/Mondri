import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import BoardEditor from '../BoardEditor.vue'
import { sendPointer, stubCanvasResizeObserver, stubPointerCapture } from '../../../../../tests/fixtures/boardCanvas'

vi.mock('konva', async () => (await import('../../../../../tests/fixtures/boardCanvas')).konvaMock)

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

function mountEditor(initialOffset = { x: 0, y: 0 }) {
  const observer = stubCanvasResizeObserver()
  const container = document.createElement('div')
  document.body.append(container)
  const onViewportMove = vi.fn()
  const onEdit = vi.fn()
  const app = createApp(BoardEditor, { initialOffset, onViewportMove, onEdit })
  app.mount(container)
  const canvas = container.querySelector<HTMLElement>('[aria-label="Board canvas"]')!
  stubPointerCapture(canvas)

  return {
    canvas,
    container,
    resize: (width: number, height: number) => observer.resize(canvas, width, height),
    onViewportMove,
    onEdit,
    selectTool(label: string) {
      container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click()
    },
    toolPressed(label: string) {
      return container.querySelector(`[aria-label="${label}"]`)?.getAttribute('aria-pressed')
    },
    cleanup() {
      app.unmount()
      container.remove()
    },
  }
}

describe('Board undo and redo', () => {
  it('should restore a complete stroke when using undo followed by redo', () => {
    // Given
    const { canvas, selectTool, onEdit, cleanup } = mountEditor()
    selectTool('Pencil')
    sendPointer(canvas, 'pointerdown', 70, 50)
    sendPointer(canvas, 'pointermove', 90, 60)
    sendPointer(canvas, 'pointerup', 120, 45)
    const [scene, groups] = onEdit.mock.calls[0]!

    try {
      // When
      canvas.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, key: 'z' }))
      canvas.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, metaKey: true, shiftKey: true, key: 'Z' }))

      // Then
      expect(onEdit).toHaveBeenNthCalledWith(2, [], [], [])
      expect(onEdit).toHaveBeenNthCalledWith(3, scene, groups, [])
    } finally {
      cleanup()
    }
  })

  it('should let the browser handle undo when the text input has focus', async () => {
    // Given
    const { canvas, container, selectTool, onEdit, cleanup } = mountEditor()
    selectTool('Pencil')
    sendPointer(canvas, 'pointerdown', 70, 50)
    sendPointer(canvas, 'pointerup', 120, 45)
    selectTool('Text')
    canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 125, clientY: 40 }))
    await nextTick()
    const input = container.querySelector<HTMLTextAreaElement>('[aria-label="Board text"]')!

    try {
      // When
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, key: 'z' })
      input.dispatchEvent(event)

      // Then
      expect(event.defaultPrevented).toBe(false)
      expect(onEdit).toHaveBeenCalledOnce()
    } finally {
      cleanup()
    }
  })
})

describe('Canvas panning', () => {
  it('should activate the grab cursor when the Pan tool is clicked', async () => {
    // Given
    const editor = mountEditor()

    try {
      // When
      editor.selectTool('Pan')
      await nextTick()

      // Then
      expect(editor.toolPressed('Pan')).toBe('true')
      expect(editor.toolPressed('Select')).toBe('false')
      expect(editor.toolPressed('Shapes')).toBe('false')
      expect(editor.canvas.classList.contains('is-panning')).toBe(true)
    } finally {
      editor.cleanup()
    }
  })

  it('should move the view without editing the board when the canvas is dragged with Pan', () => {
    // Given
    const { canvas, selectTool, onViewportMove, onEdit, cleanup } = mountEditor({ x: 40, y: 10 })
    selectTool('Pan')

    try {
      // When
      sendPointer(canvas, 'pointerdown', 70, 50)
      sendPointer(canvas, 'pointermove', 20, 120)
      sendPointer(canvas, 'pointerup', 20, 120)

      // Then
      expect(onViewportMove).toHaveBeenCalledExactlyOnceWith({ x: -10, y: 80 })
      expect(onEdit).not.toHaveBeenCalled()
      expect(canvas.hasPointerCapture(1)).toBe(false)
    } finally {
      cleanup()
    }
  })

  it('should stop moving the view when the captured pointer is cancelled', async () => {
    // Given
    const { canvas, selectTool, onViewportMove, cleanup } = mountEditor()
    selectTool('Pan')
    sendPointer(canvas, 'pointerdown', 70, 50)
    await nextTick()
    expect(canvas.classList.contains('is-dragging')).toBe(true)

    try {
      // When
      sendPointer(canvas, 'pointercancel', 70, 50)
      sendPointer(canvas, 'pointermove', 20, 120)
      await nextTick()

      // Then
      expect(onViewportMove).not.toHaveBeenCalled()
      expect(canvas.classList.contains('is-dragging')).toBe(false)
      expect(canvas.hasPointerCapture(1)).toBe(false)
    } finally {
      cleanup()
    }
  })

  it('should pan along both axes when scrolling over the canvas in Select mode', () => {
    // Given
    const editor = mountEditor()
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: 35, deltaY: -60 })

    try {
      // When
      editor.canvas.querySelector('canvas')!.dispatchEvent(wheel)

      // Then
      expect(wheel.defaultPrevented).toBe(true)
      expect(editor.onViewportMove).toHaveBeenCalledExactlyOnceWith({ x: -35, y: 60 })
      expect(editor.toolPressed('Select')).toBe('true')
    } finally {
      editor.cleanup()
    }
  })
})

describe('Toolbar shortcuts', () => {
  it.each([
    ['Select', 'V', 'aria-pressed'],
    ['Shapes', 'S', 'aria-expanded'],
    ['Frame', 'F', 'aria-expanded'],
    ['Pencil', 'P', 'aria-pressed'],
    ['Text', 'T', 'aria-pressed'],
    ['Connect', 'C', 'aria-pressed'],
    ['Pan', 'H', 'aria-pressed'],
  ])('should activate %s when its advertised shortcut %s is pressed', async (label, key, activeAttribute) => {
    // Given
    const { canvas, container, selectTool, cleanup } = mountEditor()
    if (label === 'Select') {
      selectTool('Pan')
      await nextTick()
    }
    const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!
    const event = new KeyboardEvent('keydown', { key: key.toLowerCase(), bubbles: true, cancelable: true })

    try {
      // When
      canvas.dispatchEvent(event)
      await nextTick()

      // Then
      expect(button.title).toBe(`${label} (${key})`)
      expect(button.getAttribute('aria-keyshortcuts')).toBe(key)
      expect(button.getAttribute(activeAttribute)).toBe('true')
      expect(event.defaultPrevented).toBe(true)
    } finally {
      cleanup()
    }
  })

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

  it.each(['r', 'p'])('should leave the board in Select mode when %s is typed into an input', async (key) => {
    // Given
    const { canvas, cleanup } = mountEditor()
    const input = document.createElement('input')
    canvas.parentElement!.append(input)
    input.focus()

    try {
      // When
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await nextTick()

      // Then
      expect(canvas.classList.contains('is-placing')).toBe(false)
      expect(document.activeElement).toBe(input)
    } finally {
      cleanup()
    }
  })
})

describe('Board minimap', () => {
  it('should move the minimap outline when scrolling pans the board', async () => {
    // Given
    const editor = mountEditor()
    editor.resize(840, 520)
    await nextTick()
    const outline = editor.container.querySelector<HTMLElement>('.minimap-viewport')!
    const original = outline.style.left

    try {
      // When
      editor.canvas.dispatchEvent(new WheelEvent('wheel', { deltaX: 280, cancelable: true }))
      await nextTick()

      // Then
      expect(Number.parseFloat(outline.style.left)).toBeGreaterThan(Number.parseFloat(original))
      expect(editor.onEdit).not.toHaveBeenCalled()
    } finally {
      editor.cleanup()
    }
  })
})

describe('Board pencil', () => {
  it('should open the pencil settings when Pencil is selected', async () => {
    // Given
    const editor = mountEditor()

    try {
      // When
      editor.selectTool('Pencil')
      await nextTick()

      // Then
      expect(editor.toolPressed('Pencil')).toBe('true')
      expect(editor.container.querySelector('[aria-label="Pencil settings"]')).not.toBeNull()
    } finally {
      editor.cleanup()
    }
  })

  it('should save a panned stroke in board coordinates when drawing with custom settings', async () => {
    // Given
    const editor = mountEditor({ x: 40, y: -15 })
    editor.selectTool('Pencil')
    await nextTick()
    const width = editor.container.querySelector<HTMLInputElement>('[aria-label="Stroke width"]')!
    width.value = '12'
    width.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    editor.container.querySelector<HTMLButtonElement>('[aria-label="Cobalt"]')!.click()
    await nextTick()

    try {
      // When
      sendPointer(editor.canvas, 'pointerdown', 70, 50)
      sendPointer(editor.canvas, 'pointermove', 90, 60)
      sendPointer(editor.canvas, 'pointerup', 120, 45)

      // Then
      expect(editor.onEdit).toHaveBeenCalledExactlyOnceWith([{
        id: expect.any(String),
        kind: 'stroke',
        name: 'Stroke 1',
        x: 30,
        y: 65,
        color: '#2047d6',
        strokeWidth: 12,
        points: [{ x: 0, y: 0 }, { x: 20, y: 10 }, { x: 50, y: -5 }],
      }], [], [])
    } finally {
      editor.cleanup()
    }
  })

  it.each(['pointer cancellation', 'switching tools'])('should discard the draft when %s interrupts the stroke', (interruption) => {
    // Given
    const editor = mountEditor()
    editor.selectTool('Pencil')
    sendPointer(editor.canvas, 'pointerdown', 70, 50)
    sendPointer(editor.canvas, 'pointermove', 90, 80)

    try {
      // When
      if (interruption === 'pointer cancellation') {
        sendPointer(editor.canvas, 'pointercancel', 90, 80)
      } else {
        editor.selectTool('Select')
      }
      sendPointer(editor.canvas, 'pointerup', 90, 80)

      // Then
      expect(editor.onEdit).not.toHaveBeenCalled()
      expect(editor.canvas.hasPointerCapture(1)).toBe(false)
    } finally {
      editor.cleanup()
    }
  })
})


describe('Board text', () => {
  it('should activate the text cursor and show text settings when Text is clicked', async () => {
    // Given
    const editor = mountEditor()

    try {
      // When
      editor.selectTool('Text')
      await nextTick()

      // Then
      expect(editor.toolPressed('Text')).toBe('true')
      expect(editor.canvas.classList.contains('is-text')).toBe(true)
      expect(editor.container.querySelector('[aria-label="Text settings"]')).not.toBeNull()
    } finally {
      editor.cleanup()
    }
  })

  it('should save the text and chosen formatting at the board position when clicking outside', async () => {
    // Given
    const editor = mountEditor({ x: 25, y: -10 })
    editor.resize(800, 600)
    editor.selectTool('Text')
    await nextTick()
    const settings = editor.container.querySelector('[aria-label="Text settings"]')!
    const h2 = [...settings.querySelectorAll('button')].find(button => button.textContent?.trim() === 'H2')!
    const right = [...settings.querySelectorAll('button')].find(button => button.textContent?.trim() === 'right')!
    h2.click()
    await nextTick()
    right.click()
    await nextTick()
    editor.canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 125, clientY: 40 }))
    await nextTick()
    const input = editor.container.querySelector<HTMLTextAreaElement>('[aria-label="Board text"]')!
    input.value = 'First line\nSecond line'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()

    try {
      // When
      editor.canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      await nextTick()

      // Then
      expect(editor.onEdit).toHaveBeenCalledExactlyOnceWith([{
        id: expect.any(String), kind: 'text', name: 'Text 1', x: 100, y: 50, width: 280, height: 70,
        text: 'First line\nSecond line', fontSize: 28, alignment: 'right',
      }], [], [])
      expect(editor.toolPressed('Select')).toBe('true')
    } finally {
      editor.cleanup()
    }
  })
})


describe('Canvas zoom', () => {
  it('should zoom around the center without editing the board when Zoom in is clicked', async () => {
    // Given
    const editor = mountEditor()
    editor.resize(800, 600)

    try {
      // When
      editor.container.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click()
      await nextTick()

      // Then
      expect(editor.container.querySelector('[aria-label="Reset zoom"]')?.textContent?.trim()).toBe('125%')
      expect(editor.onViewportMove).toHaveBeenCalledExactlyOnceWith({ x: -100, y: -75 })
      expect(editor.onEdit).not.toHaveBeenCalled()
    } finally {
      editor.cleanup()
    }
  })

  it.each([
    { deltaY: -300 * Math.log(2), label: '200%' },
    { deltaY: 300 * Math.log(2), label: '50%' },
  ])('should zoom to $label when unmodified scrolling occurs over the minimap', async ({ deltaY, label }) => {
    // Given
    const editor = mountEditor()
    editor.resize(800, 600)
    await nextTick()
    const minimap = editor.container.querySelector('[aria-label="Board minimap"]')!

    try {
      // When
      const wheel = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
      minimap.dispatchEvent(wheel)
      await nextTick()

      // Then
      expect(editor.container.querySelector('[aria-label="Reset zoom"]')?.textContent?.trim()).toBe(label)
      expect(wheel.defaultPrevented).toBe(true)
      expect(editor.onEdit).not.toHaveBeenCalled()
    } finally {
      editor.cleanup()
    }
  })

})

import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import { stubCanvasResizeObserver } from '../../../../../tests/fixtures/boardCanvas'
import BoardToolbar from '../BoardToolbar.vue'
import type { TextStyle } from '../../../../shared/boardScene'

function mountToolbar(selectActive = true, textStyle?: TextStyle, selectedFrame?: { background?: string | null }) {
  const observer = stubCanvasResizeObserver()
  const viewport = document.createElement('div')
  const chooseShape = vi.fn()
  const chooseFrame = vi.fn()
  const chooseSelect = vi.fn()
  const frameBackground = vi.fn()
  const importImage = vi.fn()
  const selected = ref<string>()
  const app = createApp({
    render: () => h(BoardToolbar, {
      selectActive, panActive: false, textSettingsTarget: selected.value, textStyle,
      selectedFrame, onChooseShape: chooseShape, onChooseSelect: chooseSelect, onChooseFrame: chooseFrame,
      onFrameBackground: frameBackground,
      onImportImage: importImage,
    }),
  })
  app.mount(viewport)
  const toolbar = viewport.querySelector<HTMLDivElement>('[aria-label="Board toolbar"]')!
  Object.defineProperties(toolbar, {
    offsetWidth: { get: () => toolbar.dataset.orientation === 'vertical' ? 48 : 240 },
    offsetHeight: { get: () => toolbar.dataset.orientation === 'vertical' ? 240 : 48 },
  })
  observer.resize(viewport, 600, 400)
  return {
    toolbar,
    viewport,
    chooseShape,
    chooseFrame,
    frameBackground,
    importImage,
    chooseSelect,
    selected,
    cleanup() {
      app.unmount()
      observer.restore()
    },
  }
}

describe('BoardToolbar', () => {
  it('should emit the image file when it is picked from the toolbar', () => {
    // Given
    const { toolbar, importImage, cleanup } = mountToolbar()
    const input = toolbar.querySelector<HTMLInputElement>('input[type="file"]')!
    const openPicker = vi.spyOn(input, 'click')
    const file = new File(['image'], 'reference.png', { type: 'image/png' })
    Object.defineProperty(input, 'files', { value: [file] })

    try {
      // When
      toolbar.querySelector<HTMLButtonElement>('[aria-label="Import image"]')!.click()
      input.dispatchEvent(new Event('change', { bubbles: true }))

      // Then
      expect(openPicker).toHaveBeenCalledOnce()
      expect(importImage).toHaveBeenCalledExactlyOnceWith(file)
    } finally {
      cleanup()
    }
  })

  it('should show seven tool icons in a vertical bar when the toolbar opens', async () => {
    // Given
    const { toolbar, cleanup } = mountToolbar()

    try {
      // Then
      await nextTick()
      expect(toolbar.dataset.orientation).toBe('vertical')
      expect(toolbar.style.left).toBe('12px')
      expect(toolbar.style.top).toBe('80px')
      const tools = [...toolbar.querySelectorAll('button[aria-pressed]')]
      expect(tools.map(tool => tool.getAttribute('aria-label'))).toEqual(['Select', 'Shapes', 'Frame', 'Pencil', 'Text', 'Connect', 'Pan'])
      expect(tools.every(tool => tool.querySelector('svg'))).toBe(true)
      expect(tools.every(tool => !tool.hasAttribute('disabled'))).toBe(true)
      expect(tools[0]?.getAttribute('aria-pressed')).toBe('true')
    } finally {
      cleanup()
    }
  })

  it('should arm preset placement when a PowerPoint frame is chosen', async () => {
    // Given
    const { viewport, toolbar, chooseFrame, cleanup } = mountToolbar()
    toolbar.querySelector<HTMLButtonElement>('[aria-label="Frame"]')!.click()
    await nextTick()
    const picker = viewport.querySelector('[aria-label="Choose a frame preset"]')!
    const option = picker.querySelector<HTMLButtonElement>('[aria-label="PowerPoint Widescreen (16:9)"]')!

    try {
      // When
      option.click()
      await nextTick()

      // Then
      expect(chooseFrame).toHaveBeenCalledExactlyOnceWith('slide-wide')
      expect(viewport.querySelector('[aria-label="Choose a frame preset"]')).toBeNull()
    } finally {
      cleanup()
    }
  })

  it('should show a frame preset name and dimensions when its icon is hovered', async () => {
    // Given
    const { viewport, toolbar, cleanup } = mountToolbar()
    toolbar.querySelector<HTMLButtonElement>('[aria-label="Frame"]')!.click()
    await nextTick()
    const icon = viewport.querySelector<HTMLButtonElement>('[aria-label="A4 Portrait"]')!

    try {
      // When
      icon.dispatchEvent(new PointerEvent('pointerenter'))
      await nextTick()

      // Then
      const details = viewport.querySelector('[role="tooltip"]')
      expect(details?.textContent).toContain('A4 Portrait')
      expect(details?.textContent).toContain('794 × 1123 px')
      expect(icon.getAttribute('aria-describedby')).toBe(details?.id)
    } finally {
      cleanup()
    }
  })

  it('should request a new background when the selected frame color changes', async () => {
    // Given
    const { viewport, toolbar, frameBackground, cleanup } = mountToolbar(true, undefined, {})
    toolbar.querySelector<HTMLButtonElement>('[aria-label="Frame"]')!.click()
    await nextTick()
    const color = viewport.querySelector<HTMLInputElement>('input[type="color"]')!

    try {
      // When
      color.value = '#c9e8ff'
      color.dispatchEvent(new Event('change', { bubbles: true }))

      // Then
      expect(frameBackground).toHaveBeenCalledExactlyOnceWith('#c9e8ff')
    } finally {
      cleanup()
    }
  })

  it('should request select mode when the Select button is clicked during shape placement', async () => {
    // Given
    const { toolbar, chooseSelect, cleanup } = mountToolbar(false)

    try {
      // When
      toolbar.querySelector<HTMLButtonElement>('[aria-label="Select"]')!.click()
      await nextTick()

      // Then
      expect(chooseSelect).toHaveBeenCalledOnce()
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

describe('Shape picker', () => {
  it('should show Rectangle, Circle, Ellipse, and Diamond when the Shapes button is clicked', async () => {
    // Given
    const { toolbar, viewport, cleanup } = mountToolbar()

    try {
      // When
      toolbar.querySelector<HTMLButtonElement>('[aria-label="Shapes"]')!.click()
      await nextTick()

      // Then
      const options = viewport.querySelectorAll('[aria-label="Choose a shape"] button')
      expect([...options].map(option => option.querySelector('span')?.textContent)).toEqual(['Rectangle', 'Circle', 'Ellipse', 'Diamond'])
      expect([...options].map(option => option.getAttribute('aria-keyshortcuts'))).toEqual(['R', 'O', 'E', 'D'])
    } finally {
      cleanup()
    }
  })

  it('should choose a circle and close the picker when Circle is clicked', async () => {
    // Given
    const { toolbar, viewport, chooseShape, cleanup } = mountToolbar()
    toolbar.querySelector<HTMLButtonElement>('[aria-label="Shapes"]')!.click()
    await nextTick()

    try {
      // When
      viewport.querySelectorAll<HTMLButtonElement>('[aria-label="Choose a shape"] button')[1]!.click()
      await nextTick()

      // Then
      expect(chooseShape).toHaveBeenCalledExactlyOnceWith('circle')
      expect(viewport.querySelector('[aria-label="Choose a shape"]')).toBeNull()
    } finally {
      cleanup()
    }
  })
})

describe('Selected text settings', () => {
  it('should open the formatting panel with the saved size and alignment when text is selected', async () => {
    // Given
    const { viewport, selected, cleanup } = mountToolbar(true, { fontSize: 28, alignment: 'right' })

    try {
      // When
      selected.value = 'heading'
      await nextTick()

      // Then
      const settings = viewport.querySelector('[aria-label="Text settings"]')!
      expect(settings.querySelector('input')?.value).toBe('28')
      const pressed = [...settings.querySelectorAll('[aria-pressed="true"]')].map(button => button.textContent?.trim())
      expect(pressed).toEqual(['H2', 'right'])
    } finally {
      cleanup()
    }
  })
})

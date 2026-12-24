import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import BoardMinimap from '../BoardMinimap.vue'
import type { BoardScene, Point } from '../../../../shared/boardScene'

function mountMinimap(initialOffset: Point = { x: 0, y: 0 }, scene: BoardScene = []) {
  const offset = shallowRef(initialOffset)
  const onNavigate = vi.fn((point: Point) => { offset.value = point })
  const container = document.createElement('div')
  const app = createApp({
    render: () => h(BoardMinimap, { scene, offset: offset.value, viewportSize: { width: 820, height: 520 }, onNavigate }),
  })
  app.mount(container)
  const surface = container.querySelector<HTMLElement>('[aria-label="Board minimap"]')!
  const outline = surface.querySelector<HTMLElement>('.minimap-viewport')!
  surface.getBoundingClientRect = () => new DOMRect(0, 0, 180, 120)
  surface.setPointerCapture = vi.fn()
  surface.hasPointerCapture = () => false
  const toggle = container.querySelector<HTMLButtonElement>('.minimap-toggle')!
  const panel = surface.parentElement!
  return { surface, outline, toggle, panel, onNavigate, cleanup: () => app.unmount() }
}

function pointer(target: HTMLElement, type: string, clientX: number, clientY: number) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, clientY, pointerId: 1 }))
}

describe('BoardMinimap', () => {
  it('should show the map when the minimap first mounts', () => {
    // Given
    const { toggle, panel, cleanup } = mountMinimap()

    try {
      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(toggle.getAttribute('aria-controls')).toBe(panel.id)
      expect(panel.style.display).not.toBe('none')
    } finally {
      cleanup()
    }
  })

  it('should hide the map when its toggle is clicked while open', async () => {
    // Given
    const { toggle, panel, cleanup } = mountMinimap()

    try {
      // When
      toggle.click()
      await nextTick()

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('false')
      expect(toggle.getAttribute('aria-label')).toBe('Open minimap')
      expect(panel.style.display).toBe('none')
    } finally {
      cleanup()
    }
  })

  it('should restore the viewport outline when the map icon is clicked while collapsed', async () => {
    // Given
    const { toggle, panel, outline, cleanup } = mountMinimap({ x: 900, y: -640 })
    const original = outline.getAttribute('style')
    toggle.click()
    await nextTick()

    try {
      // When
      toggle.click()
      await nextTick()

      // Then
      expect(toggle.getAttribute('aria-expanded')).toBe('true')
      expect(panel.style.display).not.toBe('none')
      expect(outline.getAttribute('style')).toBe(original)
    } finally {
      cleanup()
    }
  })

  it('should show both the origin and the viewport when an empty board opens far away', () => {
    // Given
    const { surface, outline, cleanup } = mountMinimap({ x: 20_000, y: 18_000 })

    try {
      // Then
      const origin = surface.querySelector<HTMLElement>('.minimap-origin')!
      expect(Number.parseFloat(origin.style.left)).toBeGreaterThan(Number.parseFloat(outline.style.left))
      expect(Number.parseFloat(origin.style.top)).toBeGreaterThan(Number.parseFloat(outline.style.top))
      expect(Number.parseFloat(outline.style.width)).toBeGreaterThan(0)
    } finally {
      cleanup()
    }
  })

  it('should center the view when a point outside the outline is clicked', () => {
    // Given
    const scene = [{ kind: 'rectangle', id: 'outside', x: -410, y: 0, width: 100, height: 100 }] as const
    const { surface, onNavigate, cleanup } = mountMinimap({ x: 0, y: 0 }, scene)

    try {
      // When
      pointer(surface, 'pointerdown', 8, 60)
      pointer(surface, 'pointerup', 8, 60)

      // Then
      expect(onNavigate).toHaveBeenCalledOnce()
      expect(onNavigate.mock.calls[0]?.[0].x).toBeCloseTo(820)
      expect(onNavigate.mock.calls[0]?.[0].y).toBeCloseTo(0)
    } finally {
      cleanup()
    }
  })

  it('should preserve the minimap scale when dragging the viewport outline', async () => {
    // Given
    const { outline, surface, onNavigate, cleanup } = mountMinimap()
    const initialWidth = outline.style.width

    try {
      // When
      pointer(outline, 'pointerdown', 70, 50)
      pointer(surface, 'pointermove', 90, 60)
      await nextTick()

      // Then
      expect(outline.style.width).toBe(initialWidth)
      expect(Number.parseFloat(outline.style.left)).toBeCloseTo(100 * 28 / 180)
      expect(onNavigate).toHaveBeenLastCalledWith({ x: -100, y: -50 })
    } finally {
      cleanup()
    }
  })

  it('should move the view by half its height when ArrowUp is pressed on the minimap', () => {
    // Given
    const { surface, onNavigate, cleanup } = mountMinimap()

    try {
      // When
      surface.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }))

      // Then
      expect(onNavigate).toHaveBeenCalledExactlyOnceWith({ x: 0, y: 260 })
    } finally {
      cleanup()
    }
  })
})

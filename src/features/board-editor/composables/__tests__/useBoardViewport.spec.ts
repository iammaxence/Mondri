import Konva from 'konva'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBoardViewport } from '../useBoardViewport'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { stubPointerCapture } from '../../../../../tests/fixtures/boardCanvas'

afterEach(() => vi.restoreAllMocks())

describe('Board viewport', () => {
  it('should restore the initial offset when the content layer is attached', () => {
    // Given
    stubKonvaDrawing()
    const offset = { x: 25, y: -70 }
    const viewport = useBoardViewport(offset, vi.fn())
    const layer = new Konva.Layer()

    // When
    viewport.attachViewport(layer)

    // Then
    expect(layer.position()).toEqual(offset)
    layer.destroy()
  })

  it('should skip redundant updates when the same offset is assigned', () => {
    // Given
    const onMove = vi.fn()
    const viewport = useBoardViewport({ x: 12, y: -4 }, onMove)

    // When
    viewport.setOffset({ x: 12, y: -4 })

    // Then
    expect(onMove).not.toHaveBeenCalled()
  })

  it.each([
    { mode: WheelEvent.DOM_DELTA_LINE, x: -40, y: 60 },
    { mode: WheelEvent.DOM_DELTA_PAGE, x: -600, y: 450 },
  ])('should normalize both wheel axes when deltaMode is $mode', ({ mode, x, y }) => {
    // Given
    const viewport = useBoardViewport({ x: 0, y: 0 }, vi.fn())
    const host = document.createElement('div')
    host.style.lineHeight = '20px'
    document.body.append(host)
    Object.defineProperties(host, {
      clientWidth: { value: 300 },
      clientHeight: { value: 150 },
    })
    host.addEventListener('wheel', viewport.scroll)

    try {
      // When
      const event = new WheelEvent('wheel', { deltaMode: mode, deltaX: 2, deltaY: -3, cancelable: true })
      host.dispatchEvent(event)

      // Then
      expect(viewport.offset.value).toEqual({ x, y })
      expect(event.defaultPrevented).toBe(true)
    } finally {
      host.remove()
    }
  })

  it('should keep the point under the pointer fixed when a pinch zooms in', () => {
    // Given
    const viewport = useBoardViewport({ x: 10, y: -20 }, vi.fn())
    const host = document.createElement('div')
    host.addEventListener('wheel', viewport.scroll)

    // When
    const event = new WheelEvent('wheel', {
      deltaY: -300 * Math.log(2), clientX: 120, clientY: 60, ctrlKey: true, cancelable: true,
    })
    host.dispatchEvent(event)

    // Then
    expect(viewport.zoom.value).toBeCloseTo(2)
    expect(viewport.offset.value.x).toBeCloseTo(-100)
    expect(viewport.offset.value.y).toBeCloseTo(-100)
    expect(event.defaultPrevented).toBe(true)
  })

  it('should clamp the zoom when a requested scale exceeds the maximum', () => {
    // Given
    const viewport = useBoardViewport({ x: 0, y: 0 }, vi.fn())

    // When
    viewport.setZoom(20, { x: 0, y: 0 })

    // Then
    expect(viewport.zoom.value).toBe(4)
  })

  it('should release pointer capture and leave Pan mode when panning is interrupted', () => {
    // Given
    const viewport = useBoardViewport({ x: 0, y: 0 }, vi.fn())
    viewport.isPanning.value = true
    const host = document.createElement('div')
    stubPointerCapture(host)
    host.addEventListener('pointerdown', viewport.startDrag)
    host.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7 }))

    // When
    viewport.leavePan()

    // Then
    expect(host.hasPointerCapture(7)).toBe(false)
    expect(viewport.isDragging.value).toBe(false)
    expect(viewport.isPanning.value).toBe(false)
  })
})

import Konva from 'konva'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useBoardPencil } from '../useBoardPencil'
import { stubPointerCapture } from '../../../../../tests/fixtures/boardCanvas'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'

afterEach(() => vi.restoreAllMocks())

function setupPencil() {
  stubKonvaDrawing()
  const layer = new Konva.Layer()
  const host = document.createElement('div')
  const commit = vi.fn()
  const style = ref({ color: '#2047d6', strokeWidth: 3 })
  const pencil = useBoardPencil(style, ref({ x: 30, y: -10 }), ref(1), commit)
  pencil.attachPencil(layer)
  stubPointerCapture(host)
  host.addEventListener('pointerdown', pencil.begin)
  host.addEventListener('pointermove', pencil.move)
  host.addEventListener('pointerup', pencil.finish)
  host.addEventListener('pointercancel', pencil.cancel)
  return { host, layer, commit, style, pencil }
}

describe('Board Pencil', () => {
  it('should record a dot using the style at pointer-down when the pointer is released without moving', () => {
    // Given
    const { host, layer, commit, style } = setupPencil()
    const point = { pointerId: 1, clientX: 45, clientY: 25 }
    host.dispatchEvent(new PointerEvent('pointerdown', point))
    style.value = { color: '#d43b39', strokeWidth: 12 }

    // When
    host.dispatchEvent(new PointerEvent('pointerup', point))

    // Then
    expect(commit).toHaveBeenCalledExactlyOnceWith({
      id: expect.any(String), kind: 'stroke', x: 15, y: 35, color: '#2047d6',
      strokeWidth: 3, points: [{ x: 0, y: 0 }],
    })
    expect(layer.getChildren()).toHaveLength(0)
    layer.destroy()
  })

  it('should retain the release point when it is closer than the normal sampling distance', () => {
    // Given
    const { host, layer, commit } = setupPencil()
    host.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 40, clientY: 20 }))
    host.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 41, clientY: 20 }))
    host.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 41.25, clientY: 20 }))

    // When
    host.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 41.5, clientY: 20 }))

    // Then
    expect(commit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1.5, y: 0 }],
    }))
    layer.destroy()
  })

  it('should discard the preview without committing when the drawing pointer is cancelled', () => {
    // Given
    const { host, layer, commit, pencil } = setupPencil()
    host.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1 }))

    // When
    host.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }))

    // Then
    expect(pencil.drawing()).toBe(false)
    expect(host.hasPointerCapture(1)).toBe(false)
    expect(layer.getChildren()).toHaveLength(0)
    expect(commit).not.toHaveBeenCalled()
    layer.destroy()
  })
})

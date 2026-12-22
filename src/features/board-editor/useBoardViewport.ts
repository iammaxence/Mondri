import type Konva from 'konva'
import { computed, ref, shallowRef } from 'vue'
import type { Point } from './shapes'

type PanDrag = Readonly<{
  pointerId: number
  host: HTMLElement
  lastPoint: Point
}>

export function useBoardViewport(initialOffset: Point, onMove: (offset: Point) => void) {
  const isPanning = ref(false)
  const isDragging = ref(false)
  const offset = shallowRef(initialOffset)
  let layer: Konva.Layer | undefined
  let drag: PanDrag | undefined

  function attachViewport(content: Konva.Layer) {
    layer = content
    layer.position(offset.value)
  }

  function setOffset(next: Point) {
    if (offset.value.x === next.x && offset.value.y === next.y) return

    offset.value = next
    layer?.position(next)
    onMove(next)
  }

  function moveBy({ x, y }: Point) {
    setOffset({ x: offset.value.x + x, y: offset.value.y + y })
  }

  function stopDrag(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return

    const { host, pointerId } = drag
    drag = undefined
    isDragging.value = false
    if (host.hasPointerCapture(pointerId)) host.releasePointerCapture(pointerId)
  }

  function leavePan() {
    stopDrag()
    isPanning.value = false
  }

  function startDrag(event: PointerEvent) {
    if (!isPanning.value || drag || event.button !== 0) return

    const host = event.currentTarget as HTMLElement
    host.setPointerCapture(event.pointerId)
    drag = {
      host,
      pointerId: event.pointerId,
      lastPoint: { x: event.clientX, y: event.clientY },
    }
    isDragging.value = true
  }

  function moveDrag(event: PointerEvent) {
    if (drag?.pointerId !== event.pointerId) return

    const lastPoint = { x: event.clientX, y: event.clientY }
    const delta = { x: lastPoint.x - drag.lastPoint.x, y: lastPoint.y - drag.lastPoint.y }
    drag = { ...drag, lastPoint }
    moveBy(delta)
  }

  function scroll(event: WheelEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return

    const host = event.currentTarget as HTMLElement
    const mode = event.deltaMode
    const lineHeight = mode === WheelEvent.DOM_DELTA_LINE
      ? Number.parseFloat(getComputedStyle(host).lineHeight) || 16
      : 1
    const xUnit = mode === WheelEvent.DOM_DELTA_PAGE ? host.clientWidth : lineHeight
    const yUnit = mode === WheelEvent.DOM_DELTA_PAGE ? host.clientHeight : lineHeight
    if (!event.deltaX && !event.deltaY) return

    event.preventDefault()
    moveBy({ x: -event.deltaX * xUnit, y: -event.deltaY * yUnit })
  }

  return { offset: computed(() => offset.value), setOffset, isPanning, isDragging, attachViewport, leavePan, startDrag, moveDrag, stopDrag, scroll }
}

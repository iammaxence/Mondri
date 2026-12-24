import type Konva from 'konva'
import { computed, ref, shallowRef } from 'vue'
import { maximumZoom, minimumZoom, zoomAround } from '../domain/viewportGeometry'
import type { Point } from '../domain/shapes'

type PanDrag = Readonly<{
  pointerId: number
  host: HTMLElement
  lastPoint: Point
}>

export function useBoardViewport(
  initialOffset: Point,
  onMove: (offset: Point) => void,
  zoomOptions?: { initial: number; onChange: (zoom: number) => void },
) {
  const isPanning = ref(false)
  const isDragging = ref(false)
  const offset = shallowRef(initialOffset)
  const zoom = ref(zoomOptions?.initial ?? 1)
  let layer: Konva.Layer | undefined
  let drag: PanDrag | undefined

  function attachViewport(content: Konva.Layer) {
    layer = content
    layer.position(offset.value)
    layer.scale({ x: zoom.value, y: zoom.value })
  }

  function setOffset(next: Point, notify = true) {
    if (offset.value.x === next.x && offset.value.y === next.y) {
      return
    }

    offset.value = next
    layer?.position(next)
    if (notify) {
      onMove(next)
    }
  }

  function setZoom(requested: number, anchor: Point) {
    const next = Math.min(maximumZoom, Math.max(minimumZoom, requested))
    if (zoom.value === next) {
      return
    }

    const nextOffset = zoomAround(anchor, offset.value, zoom.value, next)
    zoom.value = next
    layer?.scale({ x: next, y: next })
    setOffset(nextOffset)
    zoomOptions?.onChange(next)
  }

  function moveBy({ x, y }: Point) {
    setOffset({ x: offset.value.x + x, y: offset.value.y + y })
  }

  function stopDrag(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) {
      return
    }

    const { host, pointerId } = drag
    drag = undefined
    isDragging.value = false
    if (host.hasPointerCapture(pointerId)) {
      host.releasePointerCapture(pointerId)
    }
  }

  function leavePan() {
    stopDrag()
    isPanning.value = false
  }

  function startDrag(event: PointerEvent) {
    if (!isPanning.value || drag || event.button !== 0) {
      return
    }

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
    if (drag?.pointerId !== event.pointerId) {
      return
    }

    const lastPoint = { x: event.clientX, y: event.clientY }
    const delta = { x: lastPoint.x - drag.lastPoint.x, y: lastPoint.y - drag.lastPoint.y }
    drag = { ...drag, lastPoint }
    moveBy(delta)
  }

  function scroll(event: WheelEvent, zoomAnchor?: Point) {
    if (event.metaKey || event.altKey || event.shiftKey) {
      return
    }

    const host = event.currentTarget as HTMLElement
    const mode = event.deltaMode
    const lineHeight = mode === WheelEvent.DOM_DELTA_LINE
      ? Number.parseFloat(getComputedStyle(host).lineHeight) || 16
      : 1
    const xUnit = mode === WheelEvent.DOM_DELTA_PAGE ? host.clientWidth : lineHeight
    const yUnit = mode === WheelEvent.DOM_DELTA_PAGE ? host.clientHeight : lineHeight
    if (!event.deltaX && !event.deltaY) {
      return
    }

    event.preventDefault()
    if (event.ctrlKey || zoomAnchor) {
      const { left, top } = host.getBoundingClientRect()
      setZoom(zoom.value * Math.exp(-event.deltaY * yUnit / 300), zoomAnchor ?? {
        x: event.clientX - left,
        y: event.clientY - top,
      })
      return
    }

    moveBy({ x: -event.deltaX * xUnit, y: -event.deltaY * yUnit })
  }

  return { zoom: computed(() => zoom.value), setZoom, offset: computed(() => offset.value), setOffset, isPanning, isDragging, attachViewport, leavePan, startDrag, moveDrag, stopDrag, scroll }
}

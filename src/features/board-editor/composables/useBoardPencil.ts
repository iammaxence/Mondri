import Konva from 'konva'
import type { Ref } from 'vue'
import { boardPointAt } from '../domain/viewportGeometry'
import { relativePoint } from '../domain/pencil'
import type { BoardStroke, PencilStyle, Point } from '../../../shared/boardScene'

type Gesture = {
  id: string
  pointerId: number
  host: HTMLElement
  origin: Point
  style: PencilStyle
  points: Point[]
  coordinates: number[]
  preview: Konva.Line
}

export function useBoardPencil(
  style: Readonly<Ref<PencilStyle>>,
  offset: Readonly<Ref<Point>>,
  zoom: Readonly<Ref<number>>,
  commit: (stroke: BoardStroke) => void,
  newId: () => string | undefined = () => crypto.randomUUID(),
) {
  let layer: Konva.Layer | undefined
  let gesture: Gesture | undefined

  function attachPencil(content: Konva.Layer) {
    layer = content
  }

  function boardPoint(event: PointerEvent, host: HTMLElement) {
    const rect = host.getBoundingClientRect()
    return boardPointAt({ x: event.clientX - rect.left, y: event.clientY - rect.top }, offset.value, zoom.value)
  }

  function begin(event: PointerEvent) {
    if (!layer || gesture || event.button !== 0) {
      return
    }

    const id = newId()
    if (!id) {
      return
    }
    const host = event.currentTarget as HTMLElement
    host.setPointerCapture(event.pointerId)
    const origin = boardPoint(event, host)
    const coordinates = [0, 0, 0.001, 0]
    const preview = new Konva.Line({
      ...origin, points: coordinates, stroke: style.value.color, strokeWidth: style.value.strokeWidth,
      lineCap: 'round', lineJoin: 'round', listening: false,
    })
    layer.add(preview)
    gesture = { id, pointerId: event.pointerId, host, origin, style: style.value, points: [{ x: 0, y: 0 }], coordinates, preview }
  }

  function append(current: Gesture, event: PointerEvent, spacing: number) {
    const point = relativePoint(boardPoint(event, current.host), current.origin)
    const previous = current.points.at(-1)!
    const distance = Math.hypot(point.x - previous.x, point.y - previous.y)
    if (!distance || distance < spacing) {
      return
    }

    if (current.points.length === 1) {
      current.coordinates.length = 2
    }
    current.points.push(point)
    current.coordinates.push(point.x, point.y)
  }

  function move(event: PointerEvent) {
    if (gesture?.pointerId !== event.pointerId) {
      return
    }

    const input = event.getCoalescedEvents?.()
    for (const sample of input?.length ? input : [event]) {
      append(gesture, sample, 0.75 / zoom.value)
    }
    gesture.preview.points(gesture.coordinates)
    gesture.preview.getLayer()?.batchDraw()
  }

  function cancel(event?: PointerEvent) {
    if (!gesture || (event && gesture.pointerId !== event.pointerId)) {
      return
    }

    const { preview, host, pointerId } = gesture
    gesture = undefined
    preview.destroy()
    if (host.hasPointerCapture(pointerId)) {
      host.releasePointerCapture(pointerId)
    }
  }

  function finish(event: PointerEvent) {
    if (gesture?.pointerId !== event.pointerId) {
      return
    }

    append(gesture, event, 0)
    const { id, origin, style: strokeStyle, points } = gesture
    cancel()
    commit({ ...origin, ...strokeStyle, points, id, kind: 'stroke' })
  }

  return { attachPencil, begin, move, finish, cancel, drawing: () => gesture !== undefined }
}

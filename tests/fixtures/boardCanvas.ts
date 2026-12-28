import { vi } from 'vitest'

type Size = { width: number; height: number }

class Stage {
  private host: HTMLElement
  private canvas = document.createElement('canvas')

  constructor({ container, width, height }: Size & { container: HTMLElement }) {
    this.host = container
    this.size({ width, height })
  }

  add() {
    this.host.append(this.canvas)
  }

  size({ width, height }: Size) {
    this.canvas.width = width
    this.canvas.height = height
  }

  width() {
    return this.canvas.width
  }

  height() {
    return this.canvas.height
  }

  on() {}

  getIntersection() { return undefined }

  destroy() {
    this.canvas.remove()
  }
}

class Layer {
  position() {}
  scale() {}
  on() {}
  add() {}
  draw() {}
  batchDraw() {}
}

class Line {
  moveToTop() {}
  zIndex() {}
  position() { return { x: 0, y: 0 } }
  points() {}
  id() {}
  scale() {}
  rotation() {}
  stroke() {}
  strokeWidth() {}
  lineCap() {}
  lineJoin() {}
  hitStrokeWidth() {}
  radius() {}
  fill() {}
  on() {}
  draggable() {}
  dragBoundFunc() {}
  destroy() {}
  getLayer() { return undefined }
}

class Text extends Line {
  private fontSize = 16
  private text = ''

  setAttrs(attrs: { fontSize: number; text: string }) {
    this.fontSize = attrs.fontSize
    this.text = attrs.text
  }

  height() { return this.fontSize * 1.25 * this.text.split('\n').length }
  visible() {}
}

export const konvaMock = { default: { Stage, Layer, Line, Text, Circle: Line, Shape: Line } }

export function stubCanvasResizeObserver() {
  const observers = new Map<Element, { resize: () => void; disconnect: () => void }>()

  vi.stubGlobal('ResizeObserver', class {
    constructor(private callback: () => void) {}

    observe(element: Element) {
      observers.set(element, { resize: this.callback, disconnect: this.disconnect })
    }

    disconnect = vi.fn()
  })

  return {
    disconnectFor(host: Element) {
      return observers.get(host)?.disconnect
    },
    resize(host: Element, width: number, height: number) {
      Object.defineProperties(host, {
        clientWidth: { configurable: true, value: width },
        clientHeight: { configurable: true, value: height },
      })
      observers.get(host)?.resize()
    },
    restore: () => vi.unstubAllGlobals(),
  }
}

export function stubPointerCapture(host: HTMLElement) {
  const captured = new Set<number>()
  host.setPointerCapture = pointerId => { captured.add(pointerId) }
  host.hasPointerCapture = pointerId => captured.has(pointerId)
  host.releasePointerCapture = pointerId => { captured.delete(pointerId) }
}

export function sendPointer(canvas: HTMLElement, type: string, clientX: number, clientY: number) {
  canvas.querySelector('canvas')!.dispatchEvent(new PointerEvent(type, {
    bubbles: true,
    pointerId: 1,
    clientX,
    clientY,
  }))
}

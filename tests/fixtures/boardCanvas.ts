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

  destroy() {
    this.canvas.remove()
  }
}

class Layer {
  position() {}
}

export const konvaMock = { default: { Stage, Layer } }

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

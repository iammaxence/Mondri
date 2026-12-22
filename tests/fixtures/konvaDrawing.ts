import Konva from 'konva'
import { vi } from 'vitest'

export function stubKonvaDrawing() {
  let hitColor = 0
  vi.spyOn(Konva.Util, 'getHitColor').mockImplementation(() => '#' + (++hitColor).toString(16).padStart(6, '0'))
  const context = {
    scale: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 8 }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  vi.spyOn(Konva.Layer.prototype, 'draw').mockReturnThis()
  vi.spyOn(Konva.Layer.prototype, 'batchDraw').mockReturnThis()
}

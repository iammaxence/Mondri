import Konva from 'konva'
import { expect, it, vi } from 'vitest'
import type { BoardFused } from '../../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { FusedNode } from '../fusedRenderer'

it('should draw both original fills in stack order when rendering a fused element', () => {
  // Given
  stubKonvaDrawing()
  const first = { id: 'a', kind: 'rectangle', x: 0, y: 0, width: 40, height: 40, background: '#ffffff' } as const
  const element: BoardFused = {
    id: 'fused', kind: 'fused', x: 30, y: 40, width: 120, height: 60, contentWidth: 80, contentHeight: 40,
    parts: [
      { drawing: first, transform: [1, 0, 0, 1, 0, 0] },
      { drawing: { ...first, id: 'b', background: '#2a3050' }, transform: [1, 0, 0, 1, 40, 0] },
    ],
  }
  const node = new FusedNode(element)
  const context = {
    save: vi.fn(), restore: vi.fn(), scale: vi.fn(), transform: vi.fn(),
    _applyLineJoin: vi.fn(), _applyMiterLimit: vi.fn(), _applyOpacity: vi.fn(), _applyGlobalCompositeOperation: vi.fn(),
    beginPath: vi.fn(), rect: vi.fn(), closePath: vi.fn(), fillStrokeShape: vi.fn<(drawing: Konva.Shape) => void>(),
    getCanvas: () => ({ getContext: () => context }),
  }

  try {
    // When
    node.sceneFunc()(context as unknown as Konva.Context, node)

    // Then
    expect(context.scale).toHaveBeenCalledExactlyOnceWith(1.5, 1.5)
    expect(context.transform).toHaveBeenCalledWith(1, 0, 0, 1, 40, 0)
    expect(context.fillStrokeShape.mock.calls.map(([drawing]) => drawing.fill())).toEqual(['#ffffff', '#2a3050'])
  } finally {
    node.destroy()
    vi.restoreAllMocks()
  }
})

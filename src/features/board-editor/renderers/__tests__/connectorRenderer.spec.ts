import Konva from 'konva'
import { expect, it, vi } from 'vitest'
import type { BoardRelationship } from '../../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { attachConnectors } from '../connectorRenderer'

it('should update the same arrow when an endpoint moves', () => {
  // Given
  stubKonvaDrawing()
  const stage = new Konva.Stage({ container: document.createElement('div'), width: 400, height: 240 })
  const layer = new Konva.Layer()
  const from = new Konva.Rect({ x: 10, y: 10, width: 40, height: 40 })
  const to = new Konva.Rect({ x: 120, y: 10, width: 40, height: 40 })
  stage.add(layer)
  layer.add(from, to)
  const renderer = attachConnectors(layer, new Map([['a', from], ['b', to]]), '#244bff')
  const relationships: readonly BoardRelationship[] = [{ id: 'arrow', kind: 'precedes', fromElementId: 'a', toElementId: 'b' }]
  renderer.sync(relationships, 0)
  const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!

  try {
    // When
    to.y(60)
    renderer.sync(relationships, 0)

    // Then
    expect(layer.findOne('.ordered-connector')).toBe(arrow)
    expect(arrow.points()).toEqual([50, 30, 120, 80])
  } finally {
    stage.destroy()
    vi.restoreAllMocks()
  }
})

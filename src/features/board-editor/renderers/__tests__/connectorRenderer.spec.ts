import Konva from 'konva'
import { expect, it, onTestFinished, vi } from 'vitest'
import type { BoardRelationship } from '../../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { attachConnectors } from '../connectorRenderer'
import { readConnectorStyle } from '../connectorStyle'

const forward: BoardRelationship = { id: 'forward', kind: 'precedes', fromElementId: 'a', toElementId: 'b' }
const backward: BoardRelationship = { id: 'backward', kind: 'precedes', fromElementId: 'b', toElementId: 'a' }

function setupRenderer() {
  stubKonvaDrawing()
  const stage = new Konva.Stage({ container: document.createElement('div'), width: 400, height: 240 })
  const layer = new Konva.Layer()
  const from = new Konva.Rect({ x: 10, y: 10, width: 40, height: 40 })
  const to = new Konva.Rect({ x: 120, y: 10, width: 40, height: 40 })
  stage.add(layer)
  layer.add(from, to)
  const renderer = attachConnectors(layer, new Map([['a', from], ['b', to]]), {
    ...readConnectorStyle(), emphasisDuration: 0,
  })
  onTestFinished(() => {
    renderer.destroy()
    stage.destroy()
    vi.restoreAllMocks()
  })
  return { stage, layer, from, to, ...renderer }
}

it('should update the same arrow when an endpoint moves', () => {
  // Given
  const { layer, to, sync } = setupRenderer()
  sync([forward], 0)
  const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!

  // When
  to.y(60)
  sync([forward], 0)

  // Then
  expect(layer.findOne('.ordered-connector')).toBe(arrow)
  expect(arrow.bezier()).toBe(true)
  expect(arrow.points()).toEqual([50, 30, 85, 30, 85, 80, 120, 80])
})

it('should round the bends while keeping the chosen attachment directions when the ports are on different sides', () => {
  // Given
  const { layer, sync } = setupRenderer()

  // When
  sync([{ ...forward, fromSide: 'right', toSide: 'top' }], 0)

  // Then
  const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!
  const points = arrow.points()
  expect(arrow.bezier()).toBe(true)
  expect(points.slice(0, 2)).toEqual([50, 30])
  expect(points[3]).toBe(30)
  expect(points.slice(-2)).toEqual([140, 10])
  expect(points.at(-4)).toBe(140)
  expect(points.at(-3)).toBeLessThan(10)
})

it('should follow the chosen edges when attached elements rotate or resize', () => {
  // Given
  const { layer, from, to, sync } = setupRenderer()
  const connections = [{ ...forward, fromSide: 'top', toSide: 'left' }] as const
  layer.setAttrs({ x: 80, y: 120, scaleX: 2, scaleY: 2 })
  sync(connections, 0)
  const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!

  // When
  from.rotation(90)
  to.setAttrs({ y: 60, height: 80 })
  sync(connections, 0)

  // Then
  expect(arrow.points()[0]).toBeCloseTo(10)
  expect(arrow.points()[1]).toBeCloseTo(30)
  expect(arrow.points().slice(-2)).toEqual([120, 100])
})

it('should use separate paths when the same endpoints connect in both directions', () => {
  // Given
  const { layer, sync } = setupRenderer()

  // When
  sync([forward, backward], 0)

  // Then
  expect(layer.find<Konva.Arrow>('.ordered-connector').map(arrow => arrow.points())).toEqual([
    [50, 39, 120, 39],
    [120, 21, 50, 21],
  ])
})

it('should move the existing connector group when the frame count changes', () => {
  // Given
  const { layer, sync } = setupRenderer()
  sync([forward], 0)
  const group = layer.findOne<Konva.Group>('Group')!

  // When
  sync([forward], 2)

  // Then
  expect(layer.find('Group')).toEqual([group])
  expect(group.zIndex()).toBe(2)
  expect(group.listening()).toBe(true)
})

it('should emphasize the connector without starting a pulse when it is hovered', () => {
  // Given
  const { stage, layer, sync } = setupRenderer()
  sync([forward], 0)
  const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!

  // When
  arrow.fire('pointerenter')

  // Then
  expect(arrow.strokeWidth()).toBe(1.5)
  expect(arrow.hitStrokeWidth()).toBeGreaterThan(arrow.strokeWidth())
  expect(arrow.opacity()).toBe(1)
  expect(stage.findOne('.arrival-pulse-layer')).toBeUndefined()
})

it('should run the pulse only on the outgoing connection when its source is selected', () => {
  // Given
  const { stage, layer, sync, setSelection } = setupRenderer()
  sync([forward, backward], 0)

  // When
  setSelection(undefined, new Set(['a']))

  // Then
  expect(layer.findOne<Konva.Arrow>('#forward')?.opacity()).toBe(1)
  expect(layer.findOne<Konva.Arrow>('#backward')?.opacity()).toBeLessThan(1)
  expect(stage.findOne<Konva.Layer>('.arrival-pulse-layer')?.listening()).toBe(false)
})

it('should keep selection static when reduced motion is enabled', () => {
  // Given
  const { stage, layer, sync, setSelection, setStyle } = setupRenderer()
  setStyle(readConnectorStyle(undefined, true))
  sync([forward], 0)

  // When
  setSelection(forward.id, new Set())

  // Then
  expect(layer.findOne<Konva.Arrow>('#forward')?.opacity()).toBe(1)
  expect(stage.findOne('.arrival-pulse-layer')).toBeUndefined()
})

it('should replace the moving particle with a ripple at the destination anchor on arrival', () => {
  // Given
  const { stage, sync, setSelection, setStyle } = setupRenderer()
  setStyle({ ...readConnectorStyle(), emphasisDuration: 0, accent: '#d43b39' })
  sync([forward], 0)
  setSelection(forward.id, new Set())
  const overlay = stage.findOne<Konva.Layer>('.arrival-pulse-layer')!
  const animation = [...Konva.Animation.animations].find(item => item.getLayers().includes(overlay))!
  const drawing = overlay.getChildren()[0] as Konva.Shape
  const context = {
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), setAttr: vi.fn(), arc: vi.fn(), stroke: vi.fn(), fill: vi.fn(),
  }
  const halfway = 70 / 150 * 1000 / 2

  // When
  animation.func({ ...animation.frame, timeDiff: halfway })
  drawing.sceneFunc()(context as unknown as Konva.Context, drawing)
  animation.func({ ...animation.frame, timeDiff: halfway })
  drawing.sceneFunc()(context as unknown as Konva.Context, drawing)
  setSelection(undefined, new Set())

  // Then
  expect(context.arc).toHaveBeenNthCalledWith(1, 85, 30, 3.5, 0, 2 * Math.PI)
  expect(context.arc).toHaveBeenNthCalledWith(2, 120, 30, 4, 0, 2 * Math.PI)
  expect(context.setAttr).toHaveBeenCalledWith('fillStyle', '#d43b39')
  expect(context.setAttr).toHaveBeenCalledWith('strokeStyle', '#d43b39')
  expect(context.fill).toHaveBeenCalledOnce()
  expect(context.stroke).toHaveBeenCalledOnce()
  expect(animation.isRunning()).toBe(false)
})

it('should remove only the corresponding arrow and label when a connection is removed', () => {
  // Given
  const { layer, sync } = setupRenderer()
  sync([{ ...forward, label: 'Calls' }, { ...backward, label: 'Replies' }], 0)
  const survivingArrow = layer.findOne('.ordered-connector')

  // When
  sync([{ ...forward, label: 'Calls' }], 0)

  // Then
  expect(layer.find('.ordered-connector')).toEqual([survivingArrow])
  expect(layer.find<Konva.Text>('Text').map(label => label.text())).toEqual(['Calls'])
})

it('should discard the group and start fresh when all connections are cleared', () => {
  // Given
  const { layer, sync } = setupRenderer()
  sync([forward], 0)
  const arrow = layer.findOne<Konva.Arrow>('.ordered-connector')!

  // When
  sync([], 0)
  const groupAfterClearing = layer.findOne('Group')
  sync([forward], 0)

  // Then
  expect(groupAfterClearing).toBeUndefined()
  expect(layer.find('.ordered-connector')).toHaveLength(1)
  expect(layer.findOne('.ordered-connector')).not.toBe(arrow)
})

it('should skip the arrow when an endpoint is missing', () => {
  // Given
  const { layer, sync } = setupRenderer()

  // When
  sync([forward, { ...backward, toElementId: 'missing' }], 0)

  // Then
  expect(layer.find('.ordered-connector')).toHaveLength(1)
})

it('should center the label above the path when a connection has a label', () => {
  // Given
  const { layer, sync } = setupRenderer()
  layer.scale({ x: 2, y: 2 })

  // When
  sync([{ ...forward, label: 'Calls' }], 0)

  // Then
  const label = layer.findOne<Konva.Text>('Text')!
  expect(label.visible()).toBe(true)
  expect(label.text()).toBe('Calls')
  expect(label.position()).toEqual({ x: 85, y: 21 })
  expect(label.offsetX()).toBe(label.width() / 2)
  expect(label.fontSize()).toBe(6.5)
})

it('should hide the existing label when its text is cleared', () => {
  // Given
  const { layer, sync } = setupRenderer()
  sync([{ ...forward, label: 'Calls' }], 0)
  const label = layer.findOne<Konva.Text>('Text')!

  // When
  sync([forward], 0)

  // Then
  expect(layer.findOne('Text')).toBe(label)
  expect(label.visible()).toBe(false)
})

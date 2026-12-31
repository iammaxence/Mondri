import Konva from 'konva'
import { expect, it, onTestFinished, vi } from 'vitest'
import type { BoardRelationship } from '../../../../shared/boardScene'
import { stubKonvaDrawing } from '../../../../../tests/fixtures/konvaDrawing'
import { attachConnectors } from '../connectorRenderer'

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
  const { sync } = attachConnectors(layer, new Map([['a', from], ['b', to]]), '#244bff')
  onTestFinished(() => {
    stage.destroy()
    vi.restoreAllMocks()
  })
  return { layer, from, to, sync }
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
  expect(arrow.points()).toEqual([50, 30, 120, 80])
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
  expect(group.listening()).toBe(false)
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

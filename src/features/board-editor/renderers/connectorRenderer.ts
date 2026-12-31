import Konva from 'konva'
import type { BoardRelationship, ConnectionSide, ShapeBounds } from '../../../shared/boardScene'
import { anchoredConnectorPoints, connectorPoints } from '../domain/boardRelationships'
import { readConnectionAnchor } from './connectionAnchors'

type ConnectorDrawing = { arrow: Konva.Arrow; label: Konva.Text }

function automaticSide(bounds: ShapeBounds, x: number, y: number): ConnectionSide {
  return y === bounds.y ? 'top'
    : y === bounds.y + bounds.height ? 'bottom'
    : x === bounds.x ? 'left' : 'right'
}

function indexTargets(relationships: readonly BoardRelationship[]) {
  const targetsBySource = new Map<string, Set<string>>()
  for (const { fromElementId, toElementId } of relationships) {
    const targets = targetsBySource.get(fromElementId) ?? new Set<string>()
    targets.add(toElementId)
    targetsBySource.set(fromElementId, targets)
  }
  return targetsBySource
}

function updateLabel(label: Konva.Text, text: string | undefined, points: readonly number[], unit: number) {
  label.visible(Boolean(text))
  if (!text) {
    return
  }

  const middle = Math.floor(points.length / 4) * 2
  const x = (points[middle - 2]! + points[middle]!) / 2
  const y = (points[middle - 1]! + points[middle + 1]!) / 2
  label.setAttrs({ text, x, y: y - 18 * unit, fontSize: 13 * unit })
  label.offsetX(label.width() / 2)
}

export function attachConnectors(layer: Konva.Layer, nodes: ReadonlyMap<string, Konva.Shape>, color: string) {
  const rendered = new Map<string, ConnectorDrawing>()
  let group: Konva.Group | undefined

  function positionGroup(frameCount: number) {
    if (!group) {
      group = new Konva.Group({ listening: false })
      layer.add(group)
    }
    if (group.zIndex() !== frameCount) {
      group.zIndex(frameCount)
    }
    return group
  }

  function removeStaleDrawings(relationships: readonly BoardRelationship[]) {
    const activeIds = new Set(relationships.map(edge => edge.id))
    for (const [id, { arrow, label }] of rendered) {
      if (!activeIds.has(id)) {
        arrow.destroy()
        label.destroy()
        rendered.delete(id)
      }
    }
  }

  function getDrawing(id: string, parent: Konva.Group) {
    const existing = rendered.get(id)
    if (existing) {
      return existing
    }

    const drawing = {
      arrow: new Konva.Arrow({ stroke: color, fill: color, lineJoin: 'round', name: 'ordered-connector' }),
      label: new Konva.Text({ fill: color }),
    }
    rendered.set(id, drawing)
    parent.add(drawing.arrow, drawing.label)
    return drawing
  }

  function syncConnector(
    edge: BoardRelationship, parent: Konva.Group, targetsBySource: ReadonlyMap<string, ReadonlySet<string>>, unit: number,
  ) {
    const { fromElementId, toElementId } = edge
    const source = nodes.get(fromElementId)
    const target = nodes.get(toElementId)
    if (!source || !target) {
      return
    }

    const options = { relativeTo: layer, skipShadow: true }
    const hasReturn = targetsBySource.get(toElementId)?.has(fromElementId)
    const pairedDetour = hasReturn ? (fromElementId < toElementId ? 'above' : 'below') : undefined
    const from = source.getClientRect(options)
    const to = target.getClientRect(options)
    const gap = 18 * unit
    const automatic = connectorPoints(from, to, gap, pairedDetour)
    const points = edge.fromSide || edge.toSide
      ? anchoredConnectorPoints(
        readConnectionAnchor(source, layer, edge.fromSide ?? automaticSide(from, automatic[0]!, automatic[1]!)),
        readConnectionAnchor(target, layer, edge.toSide ?? automaticSide(to, automatic.at(-2)!, automatic.at(-1)!)),
        from, to, gap,
      )
      : automatic
    const { arrow, label } = getDrawing(edge.id, parent)
    arrow.setAttrs({ points, strokeWidth: 2 * unit, pointerLength: 9 * unit, pointerWidth: 8 * unit })
    updateLabel(label, edge.label, points, unit)
  }

  function sync(relationships: readonly BoardRelationship[], frameCount: number) {
    if (!relationships.length) {
      group?.destroy()
      group = undefined
      rendered.clear()
      return
    }

    const parent = positionGroup(frameCount)
    removeStaleDrawings(relationships)

    const unit = 1 / layer.scaleX()
    const targetsBySource = indexTargets(relationships)
    for (const edge of relationships) {
      syncConnector(edge, parent, targetsBySource, unit)
    }
  }

  return { sync }
}

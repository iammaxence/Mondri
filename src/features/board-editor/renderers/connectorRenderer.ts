import Konva from 'konva'
import type { BoardRelationship, ConnectionSide, ShapeBounds } from '../../../shared/boardScene'
import { anchoredConnectorPoints, connectorPoints } from '../domain/boardRelationships'
import { curveConnectorRoute } from '../domain/connectorCurves'
import { createArrivalPulse } from './arrivalPulseRenderer'
import { readConnectionAnchor } from './connectionAnchors'
import { measureConnectorPath } from './connectorPath'
import type { MeasuredConnectorPath } from './connectorPath'
import { readConnectorStyle } from './connectorStyle'
import type { ConnectorStyle } from './connectorStyle'

type ConnectorDrawing = {
  id: string
  fromId: string
  arrow: Konva.Arrow
  label: Konva.Text
  path?: MeasuredConnectorPath
  opacityTarget: number
  fade?: Konva.Tween
}

function automaticSide(bounds: ShapeBounds, x: number, y: number): ConnectionSide {
  return y === bounds.y ? 'top'
    : y === bounds.y + bounds.height ? 'bottom'
    : x === bounds.x ? 'left' : 'right'
}

function indexTargets(relationships: readonly BoardRelationship[]) {
  const targetsBySource = new Map<string, Map<string, number>>()
  const laneById = new Map<string, number>()
  for (const { id, fromElementId, toElementId } of relationships) {
    const targets = targetsBySource.get(fromElementId) ?? new Map<string, number>()
    const count = targets.get(toElementId) ?? 0
    laneById.set(id, count)
    targets.set(toElementId, count + 1)
    targetsBySource.set(fromElementId, targets)
  }
  return { targetsBySource, laneById }
}

function updateLabel(drawing: ConnectorDrawing, text: string | undefined, unit: number, style: ConnectorStyle) {
  const { label, arrow } = drawing
  label.visible(Boolean(text))
  if (!text) {
    return
  }

  const path = drawing.path ??= measureConnectorPath(arrow)
  const { x, y } = path.pointAt(path.length / 2)
  label.setAttrs({ text, x, y: y - style.labelOffset * unit, fontSize: style.labelSize * unit })
  label.offsetX(label.width() / 2)
}

export function attachConnectors(layer: Konva.Layer, nodes: ReadonlyMap<string, Konva.Shape>, initialStyle = readConnectorStyle()) {
  const rendered = new Map<string, ConnectorDrawing>()
  const pulse = createArrivalPulse(layer, initialStyle)
  let style = initialStyle
  let group: Konva.Group | undefined
  let interactive = true
  let hoveredId: string | undefined
  let selectedId: string | undefined
  let selectedElements: ReadonlySet<string> = new Set()

  function positionGroup(frameCount: number) {
    if (!group) {
      group = new Konva.Group({ listening: interactive })
      layer.add(group)
    }
    if (group.zIndex() !== frameCount) {
      group.zIndex(frameCount)
    }
    return group
  }

  function removeStaleDrawings(relationships: readonly BoardRelationship[]) {
    const activeIds = new Set(relationships.filter(edge => nodes.has(edge.fromElementId) && nodes.has(edge.toElementId)).map(edge => edge.id))
    for (const [id, drawing] of rendered) {
      if (!activeIds.has(id)) {
        if (hoveredId === id) {
          hoveredId = undefined
        }
        pulse.remove(id)
        drawing.fade?.destroy()
        drawing.arrow.destroy()
        drawing.label.destroy()
        rendered.delete(id)
      }
    }
  }

  function getDrawing(edge: BoardRelationship, parent: Konva.Group): ConnectorDrawing {
    const existing = rendered.get(edge.id)
    if (existing) {
      existing.fromId = edge.fromElementId
      return existing
    }

    const drawing: ConnectorDrawing = {
      id: edge.id,
      fromId: edge.fromElementId,
      opacityTarget: style.restOpacity,
      arrow: new Konva.Arrow({
        id: edge.id, stroke: style.color, fill: style.color, opacity: style.restOpacity,
        lineJoin: 'round', name: 'ordered-connector',
      }),
      label: new Konva.Text({ fill: style.color, listening: false }),
    }
    drawing.arrow.on('pointerenter', () => setHovered(edge.id))
    drawing.arrow.on('pointerleave', () => {
      if (hoveredId === edge.id) {
        setHovered(undefined)
      }
    })
    rendered.set(edge.id, drawing)
    parent.add(drawing.arrow, drawing.label)
    return drawing
  }

  function fadeTo(drawing: ConnectorDrawing, opacity: number) {
    if (drawing.opacityTarget === opacity && (style.emphasisDuration || drawing.arrow.opacity() === opacity)) {
      return
    }

    drawing.opacityTarget = opacity
    drawing.fade?.destroy()
    drawing.fade = undefined
    if (!style.emphasisDuration || !layer.getStage() || drawing.arrow.opacity() === opacity) {
      drawing.arrow.opacity(opacity)
      return
    }
    const tween = new Konva.Tween({
      node: drawing.arrow, opacity, duration: style.emphasisDuration / 1000,
      easing: (time: number, start: number, change: number, duration: number) => start + change * style.easing(time / duration),
      onFinish() {
        tween.destroy()
        drawing.fade = undefined
      },
    })
    drawing.fade = tween
    tween.play()
  }

  function updateAppearance(drawing: ConnectorDrawing) {
    const active = drawing.id === selectedId || selectedElements.has(drawing.fromId)
    fadeTo(drawing, active || drawing.id === hoveredId ? 1 : style.restOpacity)
    if (active && !style.reducedMotion && drawing.arrow.points().length) {
      drawing.path ??= measureConnectorPath(drawing.arrow)
      pulse.update(drawing.id, drawing.path)
    } else {
      pulse.remove(drawing.id)
    }
  }

  function setHovered(id: string | undefined) {
    const previous = hoveredId ? rendered.get(hoveredId) : undefined
    hoveredId = id
    const current = id ? rendered.get(id) : undefined
    if (previous) {
      updateAppearance(previous)
    }
    if (current && previous !== current) {
      updateAppearance(current)
    }
  }

  function syncConnector(
    edge: BoardRelationship, parent: Konva.Group, index: ReturnType<typeof indexTargets>, unit: number,
  ) {
    const { fromElementId, toElementId } = edge
    const source = nodes.get(fromElementId)
    const target = nodes.get(toElementId)
    if (!source || !target) {
      return
    }

    const options = { relativeTo: layer, skipShadow: true }
    const hasReturn = index.targetsBySource.get(toElementId)?.has(fromElementId)
    const pairedDetour = hasReturn ? (fromElementId < toElementId ? 'above' : 'below') : undefined
    const from = source.getClientRect(options)
    const to = target.getClientRect(options)
    const gap = style.routingGap * unit
    const automatic = connectorPoints(from, to, gap, pairedDetour)
    const automaticFrom = automaticSide(from, automatic[0]!, automatic[1]!)
    const lane = index.laneById.get(edge.id) ?? 0
    const offset = Math.ceil(lane / 2) * (lane % 2 ? 1 : -1) * gap
    const route = edge.fromSide || edge.toSide || lane
      ? anchoredConnectorPoints(
        readConnectionAnchor(source, layer, edge.fromSide ?? automaticFrom),
        readConnectionAnchor(target, layer, edge.toSide ?? automaticSide(to, automatic.at(-2)!, automatic.at(-1)!)),
        from, to, gap, offset,
      )
      : automatic
    const axis = automaticFrom === 'left' || automaticFrom === 'right' ? 'x' : 'y'
    const { points, bezier } = curveConnectorRoute(route, style.bendRadius * unit, route === automatic ? axis : undefined)
    const drawing = getDrawing(edge, parent)
    const previous = drawing.arrow.points()
    if (drawing.arrow.bezier() !== bezier || previous.length !== points.length || points.some((point, index) => point !== previous[index])) {
      drawing.arrow.setAttrs({ points, bezier })
      drawing.path = undefined
    }
    drawing.arrow.setAttrs({
      strokeWidth: style.strokeWidth * unit, hitStrokeWidth: style.hitWidth * unit,
      pointerLength: style.arrowLength * unit, pointerWidth: style.arrowWidth * unit,
    })
    updateLabel(drawing, edge.label, unit, style)
    updateAppearance(drawing)
  }

  function sync(relationships: readonly BoardRelationship[], frameCount: number) {
    removeStaleDrawings(relationships)
    if (!relationships.length) {
      group?.destroy()
      group = undefined
      return
    }

    const parent = positionGroup(frameCount)

    const unit = 1 / layer.scaleX()
    const index = indexTargets(relationships)
    for (const edge of relationships) {
      syncConnector(edge, parent, index, unit)
    }
  }

  function setSelection(id: string | undefined, elements: ReadonlySet<string>) {
    selectedId = id
    selectedElements = elements
    rendered.forEach(updateAppearance)
  }

  function setInteractive(enabled: boolean) {
    interactive = enabled
    group?.listening(enabled)
    if (!enabled) {
      setHovered(undefined)
    }
  }

  function setStyle(next: ConnectorStyle) {
    style = next
    pulse.setStyle(next)
    rendered.forEach(drawing => {
      drawing.arrow.setAttrs({ stroke: next.color, fill: next.color })
      drawing.label.fill(next.color)
      updateAppearance(drawing)
    })
  }

  function destroy() {
    removeStaleDrawings([])
    pulse.destroy()
    group?.destroy()
  }

  return {
    sync, setSelection, setInteractive, setStyle, destroy,
    idAt: (node: Konva.Node) => rendered.get(node.id())?.arrow === node ? node.id() : undefined,
  }
}

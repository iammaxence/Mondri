import Konva from 'konva'
import type { BoardRelationship } from '../../../shared/boardScene'
import { connectorPoints } from '../domain/boardRelationships'

export function attachConnectors(layer: Konva.Layer, nodes: ReadonlyMap<string, Konva.Shape>, color: string) {
  const rendered = new Map<string, { arrow: Konva.Arrow; label: Konva.Text }>()
  let group: Konva.Group | undefined

  return {
    sync(relationships: readonly BoardRelationship[], frameCount: number) {
      if (!relationships.length) {
        group?.destroy()
        group = undefined
        rendered.clear()
        return
      }
      if (!group) {
        group = new Konva.Group({ listening: false })
        layer.add(group)
      }
      if (group.zIndex() !== frameCount) {
        group.zIndex(frameCount)
      }
      const activeIds = new Set(relationships.map(edge => edge.id))
      for (const [id, { arrow, label }] of rendered) {
        if (!activeIds.has(id)) {
          arrow.destroy()
          label.destroy()
          rendered.delete(id)
        }
      }
      const unit = 1 / layer.scaleX()
      for (const edge of relationships) {
        const source = nodes.get(edge.fromElementId)
        const target = nodes.get(edge.toElementId)
        if (!source || !target) {
          continue
        }

        const options = { relativeTo: layer, skipShadow: true }
        const points = connectorPoints(source.getClientRect(options), target.getClientRect(options), 18 * unit)
        let drawing = rendered.get(edge.id)
        if (!drawing) {
          drawing = {
            arrow: new Konva.Arrow({ stroke: color, fill: color, lineJoin: 'round', name: 'ordered-connector' }),
            label: new Konva.Text({ fill: color }),
          }
          rendered.set(edge.id, drawing)
          group.add(drawing.arrow, drawing.label)
        }
        drawing.arrow.setAttrs({
          points, strokeWidth: 2 * unit, pointerLength: 9 * unit, pointerWidth: 8 * unit,
        })
        drawing.label.visible(Boolean(edge.label))
        if (edge.label) {
          const middle = Math.floor(points.length / 4) * 2
          const x = (points[middle - 2]! + points[middle]!) / 2
          const y = (points[middle - 1]! + points[middle + 1]!) / 2
          drawing.label.setAttrs({ text: edge.label, x, y: y - 18 * unit, fontSize: 13 * unit })
          drawing.label.offsetX(drawing.label.width() / 2)
        }
      }
    },
  }
}

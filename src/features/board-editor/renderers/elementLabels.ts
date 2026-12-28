import Konva from 'konva'
import type { BoardScene } from '../../../shared/boardScene'
import { textFontFamily } from '../domain/boardText'

export function createElementLabels(
  layer: Konva.Layer,
  nodes: ReadonlyMap<string, Konva.Shape>,
  scene: () => BoardScene,
  colors: Readonly<{ text: string; frame: string; outline: string }>,
) {
  return new Konva.Shape({
    name: 'element-labels',
    listening: false,
    sceneFunc(context) {
      const unit = 1 / layer.scaleX()
      context.save()
      context.setAttr('font', `${14 * unit}px ${textFontFamily}`)
      context.setAttr('textAlign', 'left')
      context.setAttr('textBaseline', 'alphabetic')
      context.setAttr('strokeStyle', colors.outline)
      context.setAttr('lineWidth', 3 * unit)
      context.setAttr('lineJoin', 'round')

      for (const element of scene()) {
        const node = nodes.get(element.id)
        if (!element.name || !node?.visible()) {
          continue
        }

        const bounds = node.getClientRect({ relativeTo: layer, skipShadow: true, skipStroke: element.kind !== 'stroke' })
        const y = bounds.y - 6 * unit
        context.setAttr('fillStyle', element.kind === 'frame' ? colors.frame : colors.text)
        context.strokeText(element.name, bounds.x, y)
        context.fillText(element.name, bounds.x, y)
      }

      context.restore()
    },
  })
}

import Konva from 'konva'
import type { BoardScene } from '../../../shared/boardScene'
import { textFontFamily } from '../domain/boardText'

export function createElementLabels(
  layer: Konva.Layer,
  nodes: ReadonlyMap<string, Konva.Shape>,
  scene: () => BoardScene,
  colors: Readonly<{ text: string; frame: string; outline: string }>,
) {
  function drawLabels(context: Konva.Context, hit: boolean) {
    const unit = 1 / layer.scaleX()
    const fontSize = 14 * unit
    const outlineWidth = 3 * unit
    context.save()
    context.setAttr('font', `${fontSize}px ${textFontFamily}`)
    context.setAttr('textAlign', 'left')
    context.setAttr('textBaseline', 'alphabetic')
    if (!hit) {
      context.setAttr('strokeStyle', colors.outline)
      context.setAttr('lineWidth', outlineWidth)
      context.setAttr('lineJoin', 'round')
    }

    for (const element of scene()) {
      const node = nodes.get(element.id)
      if (!element.name || element.showName === false || !node?.visible() || (hit && !node.isListening())) {
        continue
      }

      const { x, y: top } = node.getClientRect({ relativeTo: layer, skipShadow: true, skipStroke: element.kind !== 'stroke' })
      const y = top - 6 * unit
      if (hit) {
        // Konva resolves hit canvas colors to nodes, so label input targets its element.
        const { width } = context.measureText(element.name)
        const padding = outlineWidth / 2
        context.setAttr('fillStyle', node.colorKey)
        context.fillRect(x - padding, y - fontSize - padding, width + outlineWidth, fontSize + 4 * unit + outlineWidth)
      } else {
        context.setAttr('fillStyle', element.kind === 'frame' ? colors.frame : colors.text)
        context.strokeText(element.name, x, y)
        context.fillText(element.name, x, y)
      }
    }

    context.restore()
  }

  return new Konva.Shape({
    name: 'element-labels',
    sceneFunc: context => drawLabels(context, false),
    hitFunc: context => drawLabels(context, true),
  })
}

import Konva from 'konva'
import type { SceneCanvas } from 'konva/lib/Canvas'
import type { BoardFused } from '../../../shared/boardScene'
import { createShapeNode, createStrokeNode, createTextNode } from './shapeRenderer'
import { createImageNode } from './imageRenderer'

export class FusedNode extends Konva.Shape {
  private readonly drawings: readonly Konva.Shape[]

  constructor(element: BoardFused, images?: ReadonlyMap<string, CanvasImageSource>) {
    super({
      id: element.id, x: element.x, y: element.y, width: element.width, height: element.height,
      rotation: element.rotation ?? 0, fill: '#000000',
    })
    this.drawings = element.parts.map(({ drawing }) =>
      drawing.kind === 'stroke' ? createStrokeNode(drawing)
        : drawing.kind === 'text' ? createTextNode(drawing)
        : drawing.kind === 'image' ? createImageNode(drawing, () => this.getLayer()?.batchDraw(), images?.get(drawing.assetId))
          : createShapeNode(drawing))

    this.sceneFunc((context, shape) => {
      const canvas = context.getCanvas() as SceneCanvas
      context.save()
      context.scale(shape.width() / element.contentWidth, shape.height() / element.contentHeight)
      element.parts.forEach(({ transform }, index) => {
        context.save()
        context.transform(...transform)
        this.drawings[index]!.drawScene(canvas)
        context.restore()
      })
      context.restore()
    })
    this.hitFunc((context, shape) => {
      context.beginPath()
      context.rect(0, 0, shape.width(), shape.height())
      context.fillShape(shape)
    })
  }

  override destroy() {
    this.drawings.forEach(node => node.destroy())
    return super.destroy()
  }
}
